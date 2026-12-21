// supabase/functions/go/index.ts
//
// Klicket (brief 103, steg E1). Varje tryck på "Köp hos …" går hit. Funktionen
// sparar ett klick i public.clicks och skickar användaren vidare till butiken
// med click_id i länken (se link.ts). Klickloggen är källan till sanning för
// klick (fas05-datamodell 1c). I Fas 1 blir adressen kroona.com/go/<id>.
//
// - POST { offer_id, origin } från appen → { url, click_id }. Användaren läses
//   ur JWT:n om den finns (anonym eller inloggad), aldrig ur kroppen.
// - GET /go/<offer_id>?from=<origin> → 302 till samma adress (webben, test från
//   datorn). Ingen JWT; origin blir 'web' om from saknas eller är okänd.
// - 404 om erbjudandet inte finns, inte är aktivt, saknar länk eller om
//   säljaren inte är aktiv. Dolda säljare (Testbutiken) godtas bara för en
//   Kroona-admin (POST) eller via GET.
//
// Inget IP, ingen user agent och inga cookies sparas. Ingen CORS: appen anropar
// inte via en webbläsare. verify_jwt = false i config.toml, eftersom GET saknar
// JWT; POST läser JWT:n själv med auth.getUser.
//
// Spärren (brief 138), i public.go_register (migrationen go_rate):
// - Nyckel per besökare: user_id för POST med användare, annars en HMAC-SHA256
//   av klientens IP (första adressen i x-forwarded-for) och dagens datum (UTC)
//   med secreten GO_RATE_SECRET. Saknas secreten: ingen IP-nyckel, en varning,
//   och bara taket per erbjudande gäller.
// - Samma nyckel och erbjudande inom fönstret: samma click_id och adress.
// - Tak enligt GO_LIMITS. Över taket sparas inget, men användaren kommer ändå
//   fram: GET 302 till erbjudandets vanliga adress, POST { url, click_id: null }.
// - HEAD och förhandsvisningar/robotar (user agent, BOT_UA): 302 utan klick.
//
// Deploy: npx supabase functions deploy go --project-ref <ref>

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";
import { buildTarget, newClickId, type Channel } from "./link.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const RATE_SECRET = Deno.env.get("GO_RATE_SECRET") ?? "";

/** Spärrens tal (brief 138). Ändra här och deploya om go. */
const GO_LIMITS = {
  /** Fönstret för dubbletter och tak, i minuter. */
  windowMinutes: 10,
  /** Nya klick per nyckel och fönster, över alla erbjudanden. */
  maxPerKey: 30,
  /** Nya klick per erbjudande och fönster via GET (och POST utan nyckel), oavsett nyckel. */
  maxPerOffer: 120,
} as const;

/** Förhandsvisningar och sökrobotar: skapar inga klick. */
const BOT_UA =
  /bot|crawler|spider|facebookexternalhit|Slackbot|Twitterbot|WhatsApp|TelegramBot|Discordbot|LinkedInBot|SkypeUriPreview|Applebot|Googlebot|bingbot/i;

const ORIGINS = ["product_detail", "dialog", "web"] as const;
type Origin = (typeof ORIGINS)[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type OfferLookup = {
  id: string;
  product_id: string;
  variant_id: string | null;
  url: string | null;
  status: string;
  source_id: string | null;
  seller: { id: string; status: string; commercial_mode: Channel } | null;
  source: { network: string | null } | null;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

const notFound = () => json({ error: "not_found" }, 404);

const redirect = (location: string) =>
  new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store" } });

let warnedNoSecret = false;
let hmacKey: Promise<CryptoKey> | null = null;

/** Klientens IP enligt Supabase Edge Functions: första adressen i x-forwarded-for. */
function clientIp(req: Request): string | null {
  const first = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || null;
}

/**
 * 'ip:' + HMAC-SHA256(GO_RATE_SECRET, "<YYYY-MM-DD>|<ip>") i hex, eller null om
 * secreten eller IP:t saknas. IP:t sparas aldrig.
 */
async function ipKey(req: Request): Promise<string | null> {
  if (!RATE_SECRET) {
    if (!warnedNoSecret) console.warn("go: GO_RATE_SECRET saknas, ingen IP-nyckel (bara taket per erbjudande)");
    warnedNoSecret = true;
    return null;
  }
  const ip = clientIp(req);
  if (!ip) return null;
  hmacKey ??= crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(RATE_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const day = new Date().toISOString().slice(0, 10);
  const sig = await crypto.subtle.sign("HMAC", await hmacKey, new TextEncoder().encode(`${day}|${ip}`));
  return `ip:${Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function userFromToken(db: SupabaseClient, req: Request): Promise<{ id: string | null; isAdmin: boolean }> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return { id: null, isAdmin: false };
  const { data, error } = await db.auth.getUser(token);
  // Den publika nyckeln (eller en ogiltig token) är ingen användare: klicket loggas utan user_id.
  const id = error ? null : (data.user?.id ?? null);
  if (!id) return { id: null, isAdmin: false };
  const { data: profile } = await db.from("profiles").select("is_kroona_admin").eq("id", id).maybeSingle();
  return { id, isAdmin: profile?.is_kroona_admin === true };
}

type Offer = OfferLookup & { url: string; seller: NonNullable<OfferLookup["seller"]> };

/** Erbjudandet om det får klickas, annars null (404). */
async function findOffer(
  db: SupabaseClient,
  offerId: string,
  user: { isAdmin: boolean },
  viaGet: boolean,
): Promise<Offer | null> {
  const { data, error } = await db
    .from("offers")
    .select("id, product_id, variant_id, url, status, source_id, seller:organizations(id, status, commercial_mode), source:sources(network)")
    .eq("id", offerId)
    .maybeSingle();
  if (error) throw new Error(`offers: ${error.message}`);
  const offer = data as unknown as OfferLookup | null;
  if (!offer || offer.status !== "active" || !offer.url || !offer.seller) return null;
  const sellerOk =
    offer.seller.status === "active" || (offer.seller.status === "hidden" && (user.isAdmin || viaGet));
  return sellerOk ? (offer as Offer) : null;
}

/**
 * Sparar klicket via spärren. click_id är null när ett tak slog till; url är
 * då erbjudandets vanliga adress, så att användaren ändå kommer fram.
 */
async function click(
  db: SupabaseClient,
  offer: Offer,
  origin: Origin,
  userId: string | null,
  visitorKey: string | null,
  perOffer: boolean,
): Promise<{ url: string; click_id: string | null }> {
  const channel = offer.seller.commercial_mode;
  const network = channel === "network" ? (offer.source?.network ?? null) : null;

  // Ett nytt click_id; vid den osannolika krocken (unik nyckel) görs ett nytt försök.
  for (let attempt = 0; attempt < 3; attempt++) {
    const clickId = newClickId();
    const target = buildTarget(offer.url, clickId, channel, network);
    const { data, error } = await db.rpc("go_register", {
      p_visitor_key: visitorKey,
      p_per_offer: perOffer,
      p_window_minutes: GO_LIMITS.windowMinutes,
      p_max_per_key: GO_LIMITS.maxPerKey,
      p_max_per_offer: GO_LIMITS.maxPerOffer,
      p_click_id: clickId,
      p_offer_id: offer.id,
      p_product_id: offer.product_id,
      p_variant_id: offer.variant_id,
      p_seller_organization_id: offer.seller.id,
      p_source_id: offer.source_id,
      p_channel: channel,
      p_network: network,
      p_user_id: userId,
      p_origin: origin,
      p_target_url: target.url,
    });
    if (error) {
      if (error.code === "23505") continue;
      throw new Error(`go_register: ${error.message}`);
    }
    const row = (data as { status: string; click_id: string | null; url: string | null }[] | null)?.[0];
    if (row?.status === "new") {
      if (target.warning) console.warn(`go: ${target.warning} (offer ${offer.id})`);
      return { url: target.url, click_id: clickId };
    }
    if (row?.status === "repeat" && row.click_id && row.url) return { url: row.url, click_id: row.click_id };
    if (row?.status === "limited") {
      console.warn(`go: tak nått, klicket räknas inte (offer ${offer.id})`);
      return { url: offer.url, click_id: null };
    }
    throw new Error(`go_register: oväntat svar ${JSON.stringify(data)}`);
  }
  throw new Error("clicks: kunde inte skapa ett unikt click_id");
}

Deno.serve(async (req) => {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("SUPABASE_URL eller SUPABASE_SERVICE_ROLE_KEY saknas");
    return json({ error: "server_misconfigured" }, 500);
  }
  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    if (req.method === "GET" || req.method === "HEAD") {
      const url = new URL(req.url);
      // /functions/v1/go/<offer_id> (eller /go/<offer_id>): sista ledet är id:t.
      const offerId = url.pathname.split("/").filter(Boolean).pop() ?? "";
      if (!UUID.test(offerId)) return notFound();
      const offer = await findOffer(db, offerId, { isAdmin: false }, true);
      if (!offer) return notFound();
      // HEAD, förhandsvisningar och robotar: vidare till butiken, utan klick.
      if (req.method === "HEAD" || BOT_UA.test(req.headers.get("user-agent") ?? "")) return redirect(offer.url);
      const from = url.searchParams.get("from");
      const origin: Origin = ORIGINS.includes(from as Origin) ? (from as Origin) : "web";
      const result = await click(db, offer, origin, null, await ipKey(req), true);
      return redirect(result.url);
    }

    if (req.method === "POST") {
      let body: { offer_id?: unknown; origin?: unknown };
      try {
        body = await req.json();
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      const offerId = typeof body.offer_id === "string" ? body.offer_id : "";
      if (!UUID.test(offerId)) return notFound();
      if (!ORIGINS.includes(body.origin as Origin)) return json({ error: "invalid_origin" }, 400);
      const user = await userFromToken(db, req);
      const offer = await findOffer(db, offerId, user, false);
      if (!offer) return notFound();
      const visitorKey = user.id ? `u:${user.id}` : await ipKey(req);
      // Utan nyckel (secreten saknas) gäller taket per erbjudande även för POST.
      const result = await click(db, offer, body.origin as Origin, user.id, visitorKey, visitorKey === null);
      return json(result);
    }

    return json({ error: "method_not_allowed" }, 405);
  } catch (e) {
    console.error(`go: ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: "server_error" }, 500);
  }
});
