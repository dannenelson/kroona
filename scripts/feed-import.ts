/// <reference types="node" />
// Inläsning av en produktfil (brief 94): anropar Edge Function import-feed
// steg för steg (start → scan → select → load → finish → images) tills
// körningen är klar och skriver ut resultatet ur import_runs.
//
// Kör: npm run feed:import -- <källa> [fil]
//   homeroom-awin                    hämtar filen via hemligheten i projektet
//   testbutiken supabase/fixtures/feeds/testbutiken-v1.csv
//                                    laddar först upp filen till feeds/testbutiken/latest.csv
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { env } from './lib/env';

const db = createClient(env.url, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function step(source: string, runId?: string): Promise<{ run_id: string; phase: string; cursor: number; done: boolean }> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${env.url}/functions/v1/import-feed`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.secretKey}`, apikey: env.secretKey, 'content-type': 'application/json' },
      body: JSON.stringify({ source, run_id: runId }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return body;
    // Tillfälliga fel (t.ex. tidsgräns) försöks igen; steget fortsätter där det slutade.
    if (attempt >= 3 || res.status === 401 || res.status === 404) {
      throw new Error(`import-feed svarade ${res.status}: ${body.error ?? 'okänt fel'}`);
    }
    console.log(`  försöker igen (${res.status}: ${body.error ?? ''})`);
  }
}

async function main() {
  const [source, file] = process.argv.slice(2);
  if (!source) throw new Error('Ange källa: npm run feed:import -- <källa> [fil]');
  if (file) {
    const { data: src } = await db.from('sources').select('storage_path').eq('slug', source).single();
    const target = (src as { storage_path: string | null } | null)?.storage_path;
    if (!target) throw new Error(`Källan ${source} läser inte från Storage`);
    const { error } = await db.storage.from('feeds').upload(target, readFileSync(file), { upsert: true, contentType: 'text/csv' });
    if (error) throw new Error(`Uppladdning: ${error.message}`);
    console.log(`Fil ${file} → feeds/${target}`);
  }
  const t0 = Date.now();
  let state = await step(source);
  console.log(`Körning ${state.run_id}`);
  let last = '';
  while (!state.done) {
    state = await step(source, state.run_id);
    const label = `${state.phase}${state.cursor ? ` (rad ${state.cursor})` : ''}`;
    if (label !== last) console.log(`  ${label}`);
    last = label;
  }
  const { data: run } = await db.from('import_runs').select('*').eq('id', state.run_id).single();
  console.log(`Klar på ${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(JSON.stringify(run, null, 2));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
