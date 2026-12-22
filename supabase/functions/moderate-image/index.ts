// supabase/functions/moderate-image/index.ts
//
// Dölj och Visa igen för profilbilder och omslagsbilder (brief 145b). Filen
// flyttas mellan den publika bucketen avatars och den privata bucketen
// moderation under samma sökväg (<user_id>/<fil>.jpg), så att den publika
// adressen ger 404 när bilden är dold. Databasen säger vilken fil det gäller:
//
//   hide   admin_hide_profile_part (döljer i profilen, notis, rapporterna
//          actioned) ger sökvägen; sedan flyttas filen avatars → moderation.
//   show   admin_hidden_path ger sökvägen; filen flyttas moderation → avatars
//          först, sedan sätter admin_show_profile_part adressen igen.
//
// Ordningen gör att ett avbrott aldrig lämnar en synlig adress till en dold
// bild, och att Visa igen går att köra om. Båda stegen tål att filen redan
// ligger på rätt ställe.
//
// Behörighet: en inloggad Kroona-admin (portalen; databasfunktionerna anropas
// med hens session, så att "hanterad av" blir rätt) eller projektets hemliga
// nyckel (db:verify). Storage hanteras alltid med service role.
//
// Body: { action: 'hide' | 'show', user: <uuid>, part: 'avatar' | 'cover' }
//
// Deploy: npx supabase functions deploy moderate-image

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const PUBLIC_BUCKET = "avatars";
const PRIVATE_BUCKET = "moderation";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// CORS: bara portalen och dess lokala utvecklingsserver (som import-feed).
const ALLOWED_ORIGINS = new Set(["https://portal.kroona.com", "http://localhost:5173", "http://127.0.0.1:5173"]);

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
  if (ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

/** Projektets hemliga nycklar (nya sb_secret_ och äldre service role), som i import-feed. */
function serviceKeys(): string[] {
  const keys = [SERVICE_ROLE_KEY];
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      keys.push(...(Array.isArray(parsed) ? parsed : Object.values(parsed)).filter((k): k is string => typeof k === "string"));
    } catch {
      keys.push(raw);
    }
  }
  const extra = Deno.env.get("SUPABASE_SECRET_KEY");
  if (extra) keys.push(extra);
  return keys.filter(Boolean);
}

/** Klienten för databasfunktionerna: adminens session, eller service role. Null = ingen behörighet. */
async function caller(req: Request, service: SupabaseClient): Promise<SupabaseClient | null> {
  const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const apikey = req.headers.get("apikey") ?? "";
  const keys = serviceKeys();
  if ((bearer && keys.includes(bearer)) || (apikey && keys.includes(apikey) && (!bearer || bearer === apikey))) return service;
  if (!bearer) return null;
  const { data } = await service.auth.getUser(bearer);
  if (!data.user) return null;
  const { data: profile } = await service.from("profiles").select("is_kroona_admin").eq("id", data.user.id).maybeSingle();
  if (!(profile as { is_kroona_admin?: boolean } | null)?.is_kroona_admin) return null;
  return createClient(SUPABASE_URL, ANON_KEY || apikey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${bearer}` } },
  });
}

/** Finns filen i bucketen? */
async function exists(service: SupabaseClient, bucket: string, path: string): Promise<boolean> {
  const slash = path.lastIndexOf("/");
  const { data } = await service.storage.from(bucket).list(path.slice(0, slash), { search: path.slice(slash + 1) });
  return (data ?? []).some((f) => f.name === path.slice(slash + 1));
}

/** Flyttar filen mellan buckets (kopia, sedan bort). Ligger den redan i målet är det klart. */
async function move(service: SupabaseClient, from: string, to: string, path: string): Promise<void> {
  if (!(await exists(service, from, path))) {
    if (await exists(service, to, path)) return;
    throw new Error(`Filen finns inte: ${path}`);
  }
  const { data: file, error: downloadError } = await service.storage.from(from).download(path);
  if (downloadError || !file) throw new Error(`Kunde inte läsa filen: ${downloadError?.message}`);
  const { error: uploadError } = await service.storage.from(to).upload(path, file, { contentType: "image/jpeg", upsert: true });
  if (uploadError) throw new Error(`Kunde inte spara filen: ${uploadError.message}`);
  const { error: removeError } = await service.storage.from(from).remove([path]);
  if (removeError) throw new Error(`Kunde inte ta bort filen: ${removeError.message}`);
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Only POST is supported" }, 405);

  const service = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const db = await caller(req, service);
  if (!db) return json({ error: "Bara Kroona-admin" }, 403);

  const body = (await req.json().catch(() => null)) as { action?: string; user?: string; part?: string } | null;
  const action = body?.action;
  const user = body?.user ?? "";
  const part = body?.part;
  if ((action !== "hide" && action !== "show") || !UUID.test(user) || (part !== "avatar" && part !== "cover")) {
    return json({ error: "action (hide|show), user (uuid) och part (avatar|cover) krävs" }, 400);
  }

  try {
    if (action === "hide") {
      const { data: path, error } = await db.rpc("admin_hide_profile_part", { p_user: user, p_part: part });
      if (error) throw new Error(error.message);
      // En bild som inte ligger i avatars (t.ex. de påhittade personernas) har ingen fil att flytta.
      if (typeof path === "string" && path.startsWith(`${user}/`)) await move(service, PUBLIC_BUCKET, PRIVATE_BUCKET, path);
      return json({ ok: true, path: path ?? null });
    }
    const { data: path, error } = await db.rpc("admin_hidden_path", { p_user: user, p_part: part });
    if (error) throw new Error(error.message);
    if (typeof path === "string" && path.startsWith(`${user}/`)) await move(service, PRIVATE_BUCKET, PUBLIC_BUCKET, path);
    const { data: shown, error: showError } = await db.rpc("admin_show_profile_part", { p_user: user, p_part: part });
    if (showError) throw new Error(showError.message);
    return json({ ok: true, status: shown, path: path ?? null });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("moderate-image", action, part, message);
    return json({ error: message }, 500);
  }
});
