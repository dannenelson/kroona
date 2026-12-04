import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Portalen (brief 102). Färger, typsnitt, ikoner och logotyp läses direkt ur
// appens theme/ och assets/ (repots rot), så inga värden kopieras.
// Supabase-adress och publik nyckel: VITE_* i portal/.env, annars appens
// EXPO_PUBLIC_SUPABASE_* i repots .env (samma projekt). Aldrig den hemliga nyckeln.
const root = path.resolve(__dirname, '..');

export default defineConfig(({ mode }) => {
  const own = loadEnv(mode, __dirname, 'VITE_');
  const app = loadEnv(mode, root, 'EXPO_PUBLIC_SUPABASE_');
  const url = own.VITE_SUPABASE_URL || app.EXPO_PUBLIC_SUPABASE_URL;
  const key = own.VITE_SUPABASE_PUBLISHABLE_KEY || app.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Saknar Supabase-adress eller publik nyckel (se portal/.env.example)');
  return {
    plugins: [react()],
    define: {
      'import.meta.env.KROONA_SUPABASE_URL': JSON.stringify(url),
      'import.meta.env.KROONA_SUPABASE_KEY': JSON.stringify(key),
    },
    server: { port: 5173, strictPort: true, fs: { allow: [root] } },
    build: { outDir: 'dist', assetsInlineLimit: 0 },
  };
});
