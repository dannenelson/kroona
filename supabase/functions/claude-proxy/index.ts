// supabase/functions/claude-proxy/index.ts
//
// Proxy mellan Kroona-appen och Anthropics API (Fas 0.5 steg A, brief 76).
// Syftet är att ANTHROPIC_API_KEY bara finns här, som secret i Supabase,
// aldrig i appen. Ingen datalagring, ingen kännedom om rådgivande/
// matchningsläge (det avgörs av klienten via 'system').
//
// Sedan brief 98 söker dialogen själv i katalogen. Modellen har två verktyg:
// - search_products: körs HÄR, mot listmotorn (list_products) med användarens
//   JWT, alltså samma synlighet som appen. Resultatet går tillbaka till
//   modellen som tool_result, och modellen anropas igen. Högst MAX_SEARCHES
//   sökningar och MAX_MODEL_CALLS anrop till modellen per svar.
// - show_products: produktkorten som appen visar. Slugs som inte finns eller
//   inte syns för användaren tas bort här, högst MAX_SHOWN.
// Appen får ett svar i samma form som Anthropics (content med text och
// show_products), med texten från alla steg ihopslagen.
//
// Vad som skyddar:
// - Nyckeln ligger server-side och lämnar aldrig funktionen.
// - Servern bestämmer modellen (MODEL nedan) och taket för max_tokens.
// - Bara verktygen search_products och show_products släpps igenom;
//   storleksgränser på meddelanden och system-prompt (400 vid brott).
// - Användar-JWT krävs (brief 88): anonym eller inloggad. Användaren läses ur
//   token med auth.getUser; bara den publika nyckeln ger 401.
// - Sökningen körs med användarens JWT och listmotorn läser bara synliga
//   produkter: modellen ser aldrig dolda produkter eller organisationer.
// - Tak per användare och dygn (DAILY_LIMIT, brief 88), räknat i databasen
//   (private.ai_usage via consume_ai_call, som bara service role får anropa).
//   Ett användarmeddelande räknas en gång, hur många steg svaret än tar.
//   Över taket: 429 med { error: 'daily_limit' }.
// - Tak per svar: MAX_SEARCHES sökningar, MAX_MODEL_CALLS anrop till modellen.
//   Blir modellen inte klar: 502 med { error: 'tool_limit' }.
// - Innehållet i meddelandena loggas aldrig, bara status, antal steg och fel.
//
// Vad som INTE skyddar ännu:
// - Vem som helst kan skapa ett anonymt konto och få ett eget tak. CAPTCHA för
//   anonyma konton kommer före publik release (fas05-datamodell, Del 2).
// - Klienten skickar systemprompten och verktygsbeskrivningarna (bara namnen
//   kontrolleras). Det ger ingen åtkomst utöver de två verktygen ovan.
//
// Deploy (se brief 76):
//   npx supabase secrets set ANTHROPIC_API_KEY=... --project-ref <ref>
//   npx supabase functions deploy claude-proxy --project-ref <ref>

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
/**
 * Anrop per användare och dygn (UTC). Kan skrivas över med secret AI_DAILY_LIMIT
 * (t.ex. tillfälligt lågt för test) utan att koden ändras.
 */
const DAILY_LIMIT = Number(Deno.env.get("AI_DAILY_LIMIT")) || 100;
const ANTHROPIC_VERSION = "2023-06-01";
/** Modellen bestäms här, aldrig av klienten. Verifierad med testanrop 2026-11-30. */
const MODEL = "claude-sonnet-5-5";
const MAX_TOKENS = 1024;
const SEARCH_TOOL = "search_products";
const SHOW_TOOL = "show_products";
const ALLOWED_TOOLS = [SEARCH_TOOL, SHOW_TOOL];
/** Sökningar per svar (brief 98). */
const MAX_SEARCHES = 3;
/** Anrop till modellen per svar: sökningarna plus svaret och en sista runda. */
const MAX_MODEL_CALLS = MAX_SEARCHES + 2;
/** Träffar per sökning. */
const MAX_HITS = 12;
/** Produktkort per svar. */
const MAX_SHOWN = 6;
const MAX_MESSAGES = 40;
const MAX_MESSAGES_CHARS = 60_000;
const MAX_SYSTEM_CHARS = 20_000;

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface ProxyRequestBody {
  messages?: unknown;
  system?: unknown;
  max_tokens?: unknown;
  tools?: unknown;
  // `model` från klienten ignoreras.
}

type Message = { role: "user" | "assistant"; content: unknown };
type Block = { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> };

/** Kontrollerar begäran; returnerar ett felmeddelande (400) eller null. */
function validate(body: ProxyRequestBody): string | null {
  const { messages, system, tools } = body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return "'messages' must be a non-empty array";
  }
  if (messages.length > MAX_MESSAGES) {
    return `Too many messages (max ${MAX_MESSAGES})`;
  }
  const valid = messages.every(
    (m) =>
      typeof m === "object" &&
      m !== null &&
      ((m as Message).role === "user" || (m as Message).role === "assistant") &&
      (m as Message).content !== undefined,
  );
  if (!valid) return "Each message needs role 'user' or 'assistant' and content";
  if (JSON.stringify(messages).length > MAX_MESSAGES_CHARS) {
    return `Messages too long (max ${MAX_MESSAGES_CHARS} characters)`;
  }
  if (system !== undefined) {
    if (typeof system !== "string") return "'system' must be a string";
    if (system.length > MAX_SYSTEM_CHARS) return `System prompt too long (max ${MAX_SYSTEM_CHARS} characters)`;
  }
  if (tools !== undefined) {
    if (!Array.isArray(tools)) return "'tools' must be an array";
    const onlyAllowed = tools.every(
      (t) =>
        typeof t === "object" && t !== null && ALLOWED_TOOLS.includes(String((t as { name?: unknown }).name)),
    );
    if (!onlyAllowed) return `Only the tools ${ALLOWED_TOOLS.join(" and ")} are allowed`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// search_products → list_products
// ---------------------------------------------------------------------------

const SORTS: Record<string, string> = {
  relevance: "relevance",
  price_asc: "priceAsc",
  price_desc: "priceDesc",
  newest: "newest",
};

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);

/** Verktygets input → listmotorns parametrar (samma filter som appens listor). */
function searchParams(input: Record<string, unknown>): Record<string, unknown> {
  const state: Record<string, unknown> = {};
  const style = str(input.style);
  if (style) state.styles = [style];
  const priceMin = num(input.price_min);
  const priceMax = num(input.price_max);
  if (priceMin !== undefined) state.priceMin = priceMin;
  if (priceMax !== undefined) state.priceMax = priceMax;
  const condition = str(input.condition);
  if (condition === "new" || condition === "used") state.condition = condition;
  const gender = str(input.gender);
  if (gender) state.genders = [gender];
  const color = str(input.color);
  if (color) state.colors = [color];
  const material = str(input.material);
  if (material) state.materials = [material];
  if (input.on_sale === true) state.onSale = true;
  if (input.in_stock === true) state.inStock = true;
  const query = str(input.query);
  const limit = Math.min(Math.max(Math.floor(num(input.limit) ?? MAX_HITS), 1), MAX_HITS);
  return {
    ...(query ? { q: query } : {}),
    ...(str(input.category) ? { category: str(input.category) } : {}),
    state,
    sort: SORTS[str(input.sort) ?? ""] ?? (query ? "relevance" : "recommended"),
    limit,
    offset: 0,
    detail: true,
  };
}

type Hit = {
  id: string;
  brand: string;
  name: string;
  price: number;
  originalPrice?: number;
  category?: string;
  style?: string;
  colors?: string[];
  material?: string;
  condition?: string;
  sustainabilityScore?: number;
};

/** Sökresultatet till modellen: kort, en rad per produkt. */
function formatHits(total: number, items: Hit[]): string {
  if (items.length === 0) return "Inga träffar. Prova bredare ord eller färre filter.";
  const lines = items.map((h) =>
    [
      h.id,
      h.brand,
      h.name,
      `${h.price} kr${h.originalPrice ? ` (ord. ${h.originalPrice} kr)` : ""}`,
      h.category ?? "",
      h.style ?? "",
      (h.colors ?? []).join(", "),
      h.material ?? "",
      h.condition ?? "",
      `hållbarhet ${h.sustainabilityScore ?? "ej redovisat"}`,
    ].join(" | ")
  );
  return `${total} träffar, visar ${items.length}.\nslug | varumärke | namn | pris | kategori | stil | färger | material | skick | hållbarhet\n${lines.join("\n")}`;
}

async function runSearch(db: SupabaseClient, input: Record<string, unknown>): Promise<string> {
  const { data, error } = await db.rpc("list_products", { params: searchParams(input) });
  if (error) {
    console.error("search_products failed", error.code ?? "unknown");
    return "Sökningen misslyckades. Svara utan nya produkter.";
  }
  const page = data as { total: number; items: Hit[] };
  return formatHits(page.total, page.items);
}

/** Bara slugs som finns och syns för användaren, i modellens ordning, högst MAX_SHOWN. */
async function visibleSlugs(db: SupabaseClient, ids: unknown): Promise<string[]> {
  const wanted = Array.isArray(ids) ? [...new Set(ids.filter((x): x is string => typeof x === "string"))] : [];
  if (wanted.length === 0) return [];
  const { data, error } = await db.from("products").select("slug").in("slug", wanted.slice(0, 24));
  if (error) {
    console.error("show_products check failed", error.code ?? "unknown");
    return [];
  }
  const found = new Set((data as { slug: string }[]).map((r) => r.slug));
  return wanted.filter((s) => found.has(s)).slice(0, MAX_SHOWN);
}

// ---------------------------------------------------------------------------

async function callModel(payload: Record<string, unknown>) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": ANTHROPIC_API_KEY!,
      "anthropic-version": ANTHROPIC_VERSION,
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: MODEL, ...payload }),
  });
  const data = await res.json().catch(() => null);
  return { res, data: data as { content?: Block[]; stop_reason?: string; error?: { type?: string } } | null };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Only POST is supported" }, 405);
  }

  if (!ANTHROPIC_API_KEY || !SUPABASE_URL || !SERVICE_ROLE_KEY || !ANON_KEY) {
    // Loggas server-side i Supabase, läcker inte till klienten.
    console.error("ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY eller SUPABASE_ANON_KEY saknas");
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  // Användaren ur JWT:n (anonym eller inloggad). Den publika nyckeln är ingen användare.
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = token ? await admin.auth.getUser(token) : { data: null, error: true };
  const userId = auth?.user?.id;
  if (authError || !userId) {
    return jsonResponse({ error: "A signed-in user (anonymous or permanent) is required" }, 401);
  }

  let body: ProxyRequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }
  if (typeof body !== "object" || body === null) {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const invalid = validate(body);
  if (invalid) {
    console.warn("Rejected request:", invalid);
    return jsonResponse({ error: invalid }, 400);
  }

  // Taket räknas först när begäran är giltig, så att felaktiga anrop inte kostar.
  // En gång per användarmeddelande, oavsett hur många steg svaret tar.
  const { data: used, error: usageError } = await admin.rpc("consume_ai_call", { p_user: userId });
  if (usageError) {
    console.error("consume_ai_call failed", usageError.code ?? "unknown");
    return jsonResponse({ error: "Could not check usage" }, 500);
  }
  if (Number(used) > DAILY_LIMIT) {
    return jsonResponse({ error: "daily_limit" }, 429);
  }

  // Klientens max_tokens klipps till taket; saknas det används taket.
  const requested = Number(body.max_tokens);
  const maxTokens = Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), MAX_TOKENS) : MAX_TOKENS;

  // Databasen som användaren: sökningen och kontrollen av korten ser bara det synliga.
  const userDb = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const messages: unknown[] = [...(body.messages as unknown[])];
  const texts: string[] = [];
  let shown: unknown = undefined;
  let searches = 0;

  try {
    for (let call = 1; call <= MAX_MODEL_CALLS; call++) {
      const { res, data } = await callModel({
        max_tokens: maxTokens,
        ...(body.system !== undefined ? { system: body.system } : {}),
        messages,
        ...(body.tools !== undefined ? { tools: body.tools } : {}),
      });
      if (!res.ok || !data) {
        // Bara status och feltyp loggas, aldrig innehållet i begäran.
        console.error("Anthropic API error", res.status, data?.error?.type ?? "unknown");
        return jsonResponse({ error: "Upstream error from Claude API" }, res.ok ? 502 : res.status);
      }
      const content = Array.isArray(data.content) ? data.content : [];
      for (const b of content) if (b.type === "text" && b.text?.trim()) texts.push(b.text.trim());
      const show = content.find((b) => b.type === "tool_use" && b.name === SHOW_TOOL);
      if (show) shown = show.input?.productIds;
      const searchCalls = content.filter((b) => b.type === "tool_use" && b.name === SEARCH_TOOL);

      // Korten utan text: modellen väntar på verktygssvaret innan den skriver.
      // Ge det och låt den skriva den korta förklaringen (en runda till).
      if (searchCalls.length === 0 && show && texts.length === 0 && call < MAX_MODEL_CALLS) {
        messages.push(
          { role: "assistant", content },
          {
            role: "user",
            content: [{
              type: "tool_result",
              tool_use_id: show.id,
              content: "Produkterna visas nu för användaren. Skriv en kort text om varför de passar, utan att räkna upp dem igen.",
            }],
          },
        );
        continue;
      }

      if (searchCalls.length === 0) {
        const productIds = shown === undefined ? undefined : await visibleSlugs(userDb, shown);
        console.log("claude-proxy ok", { calls: call, searches });
        return jsonResponse(
          {
            content: [
              ...(texts.length ? [{ type: "text", text: texts.join("\n\n") }] : []),
              ...(productIds && productIds.length
                ? [{ type: "tool_use", id: show?.id ?? "show", name: SHOW_TOOL, input: { productIds } }]
                : []),
            ],
            stop_reason: data.stop_reason ?? "end_turn",
          },
          200,
        );
      }

      // Kör sökningarna (inom taket) och svara på varje verktygsanrop i turen.
      const results = [];
      for (const b of content) {
        if (b.type !== "tool_use") continue;
        if (b.name === SEARCH_TOOL) {
          searches++;
          const result =
            searches <= MAX_SEARCHES
              ? await runSearch(userDb, b.input ?? {})
              : "Gränsen för sökningar i det här svaret är nådd. Svara nu med det du redan har hittat.";
          results.push({ type: "tool_result", tool_use_id: b.id, content: result });
        } else {
          results.push({ type: "tool_result", tool_use_id: b.id, content: "Visas för användaren." });
        }
      }
      messages.push({ role: "assistant", content }, { role: "user", content: results });
    }
    console.warn("claude-proxy tool_limit", { searches });
    return jsonResponse({ error: "tool_limit" }, 502);
  } catch (err) {
    console.error("Proxy fetch failed", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "Failed to reach Claude API" }, 502);
  }
});
