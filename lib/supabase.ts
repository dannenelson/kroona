// Supabase-klienten (brief 87). Publik nyckel (publishable key, sb_publishable_…)
// och projektets URL från .env; secret key finns aldrig i appen.
// Inloggning byggs i steg C, men klienten är redan uppsatt för den: sessionen
// sparas i AsyncStorage och token förnyas automatiskt medan appen är aktiv.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  throw new Error('Saknar EXPO_PUBLIC_SUPABASE_URL eller EXPO_PUBLIC_SUPABASE_ANON_KEY — kolla .env');
}

export const supabase = createClient(url, key, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Förnya token bara när appen är i förgrunden (Supabase rekommendation för React Native).
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
