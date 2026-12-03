// lib/supabase för Node (brief 95): samma frågor som appen, som anon, utan
// AsyncStorage. scripts/verify-list.ts styr lib/db/queries hit.
import { createClient } from '@supabase/supabase-js';
import { env } from '../lib/env';

export const supabase = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
