// supabase/functions/claude-proxy/index.ts
//
// Proxy mellan Kroona-appen och Anthropics API (Fas 0.5 steg A, brief 76).
// Syftet är att ANTHROPIC_API_KEY bara finns här, som secret i Supabase,
// aldrig i appen. Ingen datalagring, ingen databas, ingen kännedom om
// rådgivande/matchningsläge (det avgörs av klienten via 'system').
//
// Vad som skyddar:
// - Nyckeln ligger server-side och lämnar aldrig funktionen.
// - Servern bestämmer modellen (MODEL nedan) och taket för max_tokens.
// - Bara verktyget show_products släpps igenom; storleksgränser på
//   meddelanden och system-prompt (400 vid brott).
// - Användar-JWT krävs (brief 88): anonym eller inloggad. Användaren läses ur
//   token med auth.getUser; bara den publika nyckeln ger 401.
// - Tak per användare och dygn (DAILY_LIMIT, brief 88), räknat i databasen
//   (private.ai_usage via consume_ai_call, som bara service role får anropa).
//   Över taket: 429 med { error: 'daily_limit' }.
// - Innehållet i meddelandena loggas aldrig, bara status och fel.
//
// Vad som INTE skyddar ännu:
// - Vem som helst kan skapa ett anonymt konto och få ett eget tak. CAPTCHA för
//   anonyma konton kommer före publik release (fas05-datamodell, Del 2).
//
// Deploy (se brief 76):
//   npx supabase secrets set ANTHROPIC_API_KEY=... --project-ref <ref>
//   npx supabase functions deploy claude-proxy --project-ref <ref>

import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
/**
 * Anrop per användare och dygn (UTC). Kan skrivas över med secret AI_DAILY_LIMIT
 * (t.ex. tillfälligt lågt för test) utan att koden ändras.
 */
const DAILY_LIMIT = Number(Deno.env.get("AI_DAILY_LIMIT")) || 100;
const ANTHROPIC_VERSION = "2023-06-01";
/** Modellen bestäms här, aldrig av klienten. Verifierad med testanrop 2026-11-30. */
const MODEL = "claude-sonnet-5-5";
const MAX_TOKENS = 1024;
const ALLOWED_TOOL = "show_products";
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
      (t) => typeof t === "object" && t !== null && (t as { name?: unknown }).name === ALLOWED_TOOL,
    );
    if (!onlyAllowed) return `Only the tool '${ALLOWED_TOOL}' is allowed`;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Only POST is supported" }, 405);
  }

  if (!ANTHROPIC_API_KEY || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    // Loggas server-side i Supabase, läcker inte till klienten.
    console.error("ANTHROPIC_API_KEY, SUPABASE_URL eller SUPABASE_SERVICE_ROLE_KEY saknas");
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

  try {
    const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": ANTHROPIC_VERSION,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: maxTokens,
        ...(body.system !== undefined ? { system: body.system } : {}),
        messages: body.messages,
        ...(body.tools !== undefined ? { tools: body.tools } : {}),
      }),
    });

    const data = await anthropicRes.json().catch(() => null);

    if (!anthropicRes.ok) {
      // Bara status och feltyp loggas, aldrig innehållet i begäran.
      const errorType = (data as { error?: { type?: string } } | null)?.error?.type ?? "unknown";
      console.error("Anthropic API error", anthropicRes.status, errorType);
      return jsonResponse({ error: "Upstream error from Claude API" }, anthropicRes.status);
    }

    return jsonResponse(data, 200);
  } catch (err) {
    console.error("Proxy fetch failed", err instanceof Error ? err.message : "unknown");
    return jsonResponse({ error: "Failed to reach Claude API" }, 502);
  }
});
