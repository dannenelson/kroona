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
// Återkallelse av Apple-token görs i steg F (telefonbygge).
//
// Deploy: npx supabase functions deploy delete-account --remote=<ref> --yes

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

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = token ? await admin.auth.getUser(token) : { data: { user: null }, error: true };
  const user = data.user;
  if (error || !user) return jsonResponse({ error: "A signed-in user (anonymous or permanent) is required" }, 401);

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
  return jsonResponse({ deleted: true }, 200);
});
