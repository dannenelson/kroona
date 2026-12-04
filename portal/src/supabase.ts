import { createClient } from '@supabase/supabase-js';

// Bara den publika nyckeln (vite.config.ts). Allt portalen läser och skriver
// går via admin-funktionerna i databasen, som kontrollerar Kroona-admin.
export const supabase = createClient(import.meta.env.KROONA_SUPABASE_URL, import.meta.env.KROONA_SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kroona-portal-auth' },
});
