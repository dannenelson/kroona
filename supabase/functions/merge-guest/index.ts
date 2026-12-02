// supabase/functions/merge-guest/index.ts
//
// Ihopslagning (brief 89; fas05-datamodell, Del 2, beslut 4): en gäst (anonymt
// konto) loggar in på ett konto som redan finns. Gästens sparade produkter och
// följningar läggs till utan dubbletter, gästens listor byter ägare (namnkrock
// får " 2"), och gästkontot tas bort.
//
// Säkerhet:
// - Den inloggade användaren läses ur Authorization (JWT), gästen ur body
//   ({ guest_access_token }). Båda verifieras med auth.getUser.
// - Funktionen tar aldrig emot ett användar-id som parameter.
// - Gästen måste vara anonym och skild från den inloggade, som inte får vara anonym.
// - Själva flytten görs av public.merge_guest (service role, en transaktion).
//
// Deploy: npx supabase functions deploy merge-guest --remote=<ref> --yes

import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Only POST is supported" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("SUPABASE_URL eller SUPABASE_SERVICE_ROLE_KEY saknas");
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  let guestToken: unknown;
  try {
    guestToken = (await req.json())?.guest_access_token;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }
  const targetToken = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (typeof guestToken !== "string" || !guestToken || !targetToken) {
    return jsonResponse({ error: "Both tokens are required" }, 400);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const [target, guest] = await Promise.all([admin.auth.getUser(targetToken), admin.auth.getUser(guestToken)]);
  const targetUser = target.data.user;
  const guestUser = guest.data.user;
  if (!targetUser || !guestUser) return jsonResponse({ error: "Invalid token" }, 401);
  if (targetUser.is_anonymous) return jsonResponse({ error: "Target must be a permanent account" }, 400);
  if (!guestUser.is_anonymous) return jsonResponse({ error: "Guest must be an anonymous account" }, 400);
  if (guestUser.id === targetUser.id) return jsonResponse({ error: "Guest and target are the same account" }, 400);

  const { error: mergeError } = await admin.rpc("merge_guest", { p_guest: guestUser.id, p_target: targetUser.id });
  if (mergeError) {
    console.error("merge_guest failed", mergeError.code ?? "unknown");
    return jsonResponse({ error: "Merge failed" }, 500);
  }
  const { error: deleteError } = await admin.auth.admin.deleteUser(guestUser.id);
  if (deleteError) {
    // Datan är redan flyttad; ett kvarblivet tomt gästkonto är ofarligt.
    console.error("deleteUser failed", deleteError.status ?? "unknown");
  }
  return jsonResponse({ merged: true }, 200);
});
