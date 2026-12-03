/// <reference types="node" />
// En återanvänd anonym testgäst för db:verify och dialog:verify (brief 98).
// Supabase tillåter 30 anonyma inloggningar i timmen; i stället för en ny gäst
// varje körning sparas gästens refresh-token lokalt (scripts/.verify-guest.json,
// gitignorerad, skrivs aldrig ut) och förnyas. En ny anonym inloggning görs bara
// första gången eller om token har gått ut.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Client } from 'pg';
import { env } from './env';

const FILE = path.join(__dirname, '..', '.verify-guest.json');
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export type TestGuest = { client: SupabaseClient; id: string; token: string; isAnonymous: boolean; created: boolean };

let cached: TestGuest | null = null;

export async function testGuest(): Promise<TestGuest> {
  if (cached) return cached;
  const client = createClient(env.url, env.anonKey, noSession);
  let created = false;
  let session = null;
  if (existsSync(FILE)) {
    const { refresh_token } = JSON.parse(readFileSync(FILE, 'utf8')) as { refresh_token: string };
    const refreshed = await client.auth.refreshSession({ refresh_token });
    if (!refreshed.error && refreshed.data.session?.user.is_anonymous) session = refreshed.data.session;
  }
  if (!session) {
    const signed = await client.auth.signInAnonymously();
    if (signed.error || !signed.data.session) throw new Error(`Testgästen: ${signed.error?.message}`);
    session = signed.data.session;
    created = true;
  }
  writeFileSync(FILE, JSON.stringify({ refresh_token: session.refresh_token }), { mode: 0o600 });
  cached = {
    client,
    id: session.user.id,
    token: session.access_token,
    isAnonymous: !!session.user.is_anonymous,
    created,
  };
  return cached;
}

/** Tar bort det kontrollerna lägger till hos testgästen (sparat, följda varumärken, AI-taket). */
export async function resetTestGuest(pg: Client, guestId: string) {
  await pg.query(`delete from public.saved_products where user_id = $1`, [guestId]);
  await pg.query(`delete from public.follows where user_id = $1 and target_type <> 'collection'`, [guestId]);
  await pg.query(`delete from public.collections where owner_user_id = $1`, [guestId]);
  await pg.query(`delete from private.ai_usage where user_id = $1`, [guestId]);
}
