// supabase/functions/conversion/index.ts
//
// Konverterings-API:t för direktbutiker (brief 104, steg E2). Butiken rapporterar
// köp och returer hit med sin egen nyckel. Reglerna ligger i databasen
// (public.conversion_report och public.conversion_return, migrationen
// 20261204145131_conversions.sql); funktionen läser nyckeln, anropar dem med
// service role och översätter svaret till HTTP.
//
// - POST /conversion         { click_id, order_id, value_minor, shipping_minor, currency }
//                            → 201 { status, commission_minor } eller 4xx { error: <orsak> }
// - POST /conversion/return  { order_id, return_id, amount_minor }
//                            → 200 { status, commission_minor, returned_minor } eller 4xx
// - Authorization: Bearer <nyckel>. Organisationen avgörs av nyckeln, aldrig av kroppen.
//   Nyckeln skickas bara vidare till databasen, som jämför SHA-256. Den loggas aldrig.
// - Belopp i ören, exkl. moms. Bara SEK i 0.5.
//
// CORS: en riktig butik rapporterar server-side och skickar ingen Origin; sådana
// anrop godtas alltid. Bara webbläsaranrop från Testbutiken och localhost får
// Access-Control-Allow-Origin. Annan Origin får svaret utan den rubriken (och
// webbläsaren stoppar då läsningen). Behörigheten är nyckeln, inte Origin.
//
// verify_jwt = false i config.toml: nyckeln är behörigheten.
// Deploy: npx supabase functions deploy conversion --use-api

import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const ALLOWED_ORIGINS = new Set([
  "https://testbutik.kroona.com",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
]);

const MAX_BODY_BYTES = 8_000;

// Orsak → HTTP-status.
const STATUS: Record<string, number> = {
  invalid_json: 400,
  invalid_payload: 400,
  bad_key: 401,
  wrong_organization: 403,
  unknown_click: 404,
  unknown_order: 404,
  duplicate_order: 409,
  duplicate_return: 409,
  click_expired: 410,
  not_returnable: 422,
  return_exceeds_value: 422,
};

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(req: Request, body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders(req) },
  });
}

type DbResult = { ok: boolean; reason?: string; status?: string; commission_minor?: number; returned_minor?: number };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("SUPABASE_URL eller SUPABASE_SERVICE_ROLE_KEY saknas");
    return json(req, { error: "server_misconfigured" }, 500);
  }

  // /functions/v1/conversion eller /functions/v1/conversion/return
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  const isReturn = path.endsWith("/conversion/return");
  if (!isReturn && !path.endsWith("/conversion")) return json(req, { error: "not_found" }, 404);

  const key = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";

  const raw = await req.text();
  let payload: unknown;
  if (raw.length > MAX_BODY_BYTES) {
    payload = { truncated: true };
  } else {
    try {
      payload = JSON.parse(raw);
    } catch {
      // Ogiltig JSON går ändå till databasen (som null), så att avvisningen sparas.
      payload = null;
    }
  }

  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data, error } = await db.rpc(isReturn ? "conversion_return" : "conversion_report", {
      p_key: key,
      p_payload: payload,
    });
    if (error) throw new Error(error.message);
    const result = data as DbResult;
    if (!result.ok) {
      const reason = result.reason ?? "invalid_payload";
      return json(req, { error: reason }, STATUS[reason] ?? 400);
    }
    if (isReturn) {
      return json(req, {
        status: result.status,
        commission_minor: result.commission_minor,
        returned_minor: result.returned_minor,
      }, 200);
    }
    return json(req, { status: result.status, commission_minor: result.commission_minor }, 201);
  } catch (e) {
    console.error(`conversion: ${e instanceof Error ? e.message : String(e)}`);
    return json(req, { error: "server_error" }, 500);
  }
});
