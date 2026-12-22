// supabase/functions/delete-account/index.ts
//
// Radera konto (brief 90; fas05-datamodell, Del 2, beslut 7). Gäller både
// riktiga konton och gäster. Användaren läses ur JWT:n (auth.getUser); ett id
// tas aldrig emot. Användaren tas bort på riktigt med auth.admin.deleteUser,
// och profil, listor, sparat, följningar, medlemskap och AI-taket följer med
// via on delete cascade. Andras följningar av personen och dess samlingar tas
// bort av triggrar (migrationen follow_cleanup). Profilbilden i bucketen avatars
// (brief 133) och dolda bilder i bucketen moderation (brief 145b) tas bort här.
//
// Apple (brief 147, App Store 5.1.1(v)): kontots Apple-identitet och sparade
// refresh-token läses innan något raderas (raden i private.apple_tokens
// försvinner med användaren). Efter raderingen återkallas token hos Apple, två
// försök. Ett fel hos Apple stoppar aldrig raderingen. Svaret får apple:
// revoked, not_revoked (Apple gick inte att nå, eller token saknas, till
// exempel för konton från före brief 147) eller none (inget Apple-konto).
// Appen visar då en text om att ta bort Kroona hos Apple för hand.
//
// Deploy: npx supabase functions deploy delete-account --remote=<ref> --yes

import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { appleSubOf, readAppleConfig, revokeToken } from "../_shared/apple.ts";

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

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = token ? await admin.auth.getUser(token) : { data: { user: null }, error: true };
  const user = data.user;
  if (error || !user) return jsonResponse({ error: "A signed-in user (anonymous or permanent) is required" }, 401);

  // 1. Apple: läses innan något raderas.
  const hasApple = appleSubOf(user) !== null;
  let appleToken: string | null = null;
  if (hasApple) {
    const { data: stored, error: readError } = await admin.rpc("get_apple_token", { p_user: user.id });
    if (readError) console.error("apple token read failed", readError.code ?? "unknown");
    else if (typeof stored === "string" && stored) appleToken = stored;
  }

  // 2. Radera användaren som förut. Misslyckas det återkallas inget.
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error("deleteUser failed", deleteError.status ?? "unknown");
    return jsonResponse({ error: "Could not delete account" }, 500);
  }
  // Profilbilden (brief 133) och dolda bilder i moderation (brief 145b) följer
  // inte med i databasens cascade.
  for (const bucket of ["avatars", "moderation"]) {
    const files = admin.storage.from(bucket);
    const { data: list } = await files.list(user.id);
    if (list?.length) {
      const { error: filesError } = await files.remove(list.map((f) => `${user.id}/${f.name}`));
      if (filesError) console.error(`${bucket} cleanup failed`, filesError.message);
    }
  }

  // 3. Återkalla hos Apple med token från 1.
  let apple: "revoked" | "not_revoked" | "none" = "none";
  if (hasApple) {
    apple = "not_revoked";
    const config = readAppleConfig((name) => Deno.env.get(name));
    if (!config) console.error("apple revoke: not_configured");
    else if (!appleToken) console.error("apple revoke: no_token");
    else {
      for (let attempt = 1; attempt <= 2 && apple !== "revoked"; attempt++) {
        const result = await revokeToken(config, appleToken);
        if (result.ok) apple = "revoked";
        else console.error("apple revoke failed", attempt, result.error);
      }
    }
  }
  return jsonResponse({ deleted: true, apple }, 200);
});
