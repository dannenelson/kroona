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
// Deploy: npx supabase functions deploy go --project-ref <ref>

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";
import { buildTarget, newClickId, type Channel } from "./link.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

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

async function click(
  db: SupabaseClient,
  offerId: string,
  origin: Origin,
  user: { id: string | null; isAdmin: boolean },
  viaGet: boolean,
): Promise<{ url: string; click_id: string } | null> {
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
  if (!sellerOk) return null;

  const channel = offer.seller.commercial_mode;
  const network = channel === "network" ? (offer.source?.network ?? null) : null;

  // Ett nytt click_id; vid den osannolika krocken (unik nyckel) görs ett nytt försök.
  for (let attempt = 0; attempt < 3; attempt++) {
    const clickId = newClickId();
    const target = buildTarget(offer.url, clickId, channel, network);
    if (target.warning) console.warn(`go: ${target.warning} (offer ${offer.id})`);
    const { error: insertError } = await db.from("clicks").insert({
      click_id: clickId,
      offer_id: offer.id,
      product_id: offer.product_id,
      variant_id: offer.variant_id,
      seller_organization_id: offer.seller.id,
      source_id: offer.source_id,
      channel,
      network,
      user_id: user.id,
      origin,
      target_url: target.url,
    });
    if (!insertError) return { url: target.url, click_id: clickId };
    if (insertError.code !== "23505") throw new Error(`clicks: ${insertError.message}`);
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
    if (req.method === "GET") {
      const url = new URL(req.url);
      // /functions/v1/go/<offer_id> (eller /go/<offer_id>): sista ledet är id:t.
      const offerId = url.pathname.split("/").filter(Boolean).pop() ?? "";
      if (!UUID.test(offerId)) return notFound();
      const from = url.searchParams.get("from");
      const origin: Origin = ORIGINS.includes(from as Origin) ? (from as Origin) : "web";
      const result = await click(db, offerId, origin, { id: null, isAdmin: false }, true);
      if (!result) return notFound();
      return new Response(null, { status: 302, headers: { Location: result.url, "Cache-Control": "no-store" } });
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
      const result = await click(db, offerId, body.origin as Origin, user, false);
      if (!result) return notFound();
      return json(result);
    }

    return json({ error: "method_not_allowed" }, 405);
  } catch (e) {
    console.error(`go: ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: "server_error" }, 500);
  }
});
