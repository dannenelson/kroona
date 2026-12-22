// supabase/functions/apple-token/index.ts
//
// Sparar Apples refresh-token efter en inloggning med Apple (brief 147, App
// Store 5.1.1(v); fas05-datamodell, Del 2, beslut 7), så att delete-account
// kan återkalla kopplingen när kontot raderas.
//
// - POST { authorization_code }. Användaren läses ur JWT:n (auth.getUser),
//   aldrig ur anropet. Gäster nekas (403), liksom konton utan Apple-identitet.
// - Koden växlas hos Apple (_shared/apple.ts). Token sparas bara om sub i
//   Apples id_token är samma som kontots Apple-identitet och aud är appens id.
// - Fel svarar med en kort felkod ({ error }), till exempel invalid_grant (koden
//   är ogiltig, använd eller gammal; så svarar Apple på en påhittad kod med rätt
//   nyckel) eller invalid_client (Key ID, Team ID eller nyckeln är fel). Koden,
//   token och resten av Apples svar loggas och skickas aldrig.
// - I Expo Go hör koden till Expos app-id; Apple svarar då med ett fel, och
//   appen ger upp tyst.
//
// Secrets: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (se docs/briefs/147-rapport.md).
// Deploy: npx supabase functions deploy apple-token --remote=<ref> --yes

import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { APPLE_CLIENT_ID, appleSubOf, exchangeCode, readAppleConfig } from "../_shared/apple.ts";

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
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("apple-token: SUPABASE_URL eller SUPABASE_SERVICE_ROLE_KEY saknas");
    return jsonResponse({ error: "server_misconfigured" }, 500);
  }

  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = jwt ? await admin.auth.getUser(jwt) : { data: { user: null }, error: true };
  const user = data.user;
  if (error || !user) return jsonResponse({ error: "unauthorized" }, 401);
  if (user.is_anonymous) return jsonResponse({ error: "guest" }, 403);

  let code: unknown;
  try {
    code = (await req.json())?.authorization_code;
  } catch {
    return jsonResponse({ error: "invalid_body" }, 400);
  }
  if (typeof code !== "string" || !code) return jsonResponse({ error: "invalid_body" }, 400);

  const appleSub = appleSubOf(user);
  if (!appleSub) return jsonResponse({ error: "no_apple_identity" }, 400);

  const config = readAppleConfig((name) => Deno.env.get(name));
  if (!config) {
    console.error("apple-token: not_configured");
    return jsonResponse({ error: "not_configured" }, 500);
  }

  const result = await exchangeCode(config, code);
  if (!result.ok) {
    console.error("apple-token: exchange failed", result.error);
    return jsonResponse({ error: result.error }, 502);
  }
  const audOk = result.aud === APPLE_CLIENT_ID || (Array.isArray(result.aud) && result.aud.includes(APPLE_CLIENT_ID));
  if (result.sub !== appleSub || !audOk) {
    console.error("apple-token: identity_mismatch");
    return jsonResponse({ error: "identity_mismatch" }, 409);
  }

  const { error: saveError } = await admin.rpc("save_apple_token", { p_user: user.id, p_token: result.refreshToken });
  if (saveError) {
    console.error("apple-token: save failed", saveError.code ?? "unknown");
    return jsonResponse({ error: "save_failed" }, 500);
  }
  return jsonResponse({ saved: true }, 200);
});
