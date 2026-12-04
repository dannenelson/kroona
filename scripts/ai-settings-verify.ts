/// <reference types="node" />
// Kontroll av AI-inställningarna (brief 100): testfrågorna med Haiku och med
// Sonnet (raden ändras tillfälligt), att ett byte slår igenom utan deploy
// (inom proxyns cache på en minut), att ett ogiltigt modell-id ger reserven
// (Haiku) utan fel, och att anon och vanliga användare inte når inställningarna.
// Raden återställs alltid till det den var.
//
// Kör: npm run ai:verify
import './lib/node-hooks';
import { Client } from 'pg';
import { createClient } from '@supabase/supabase-js';
import { dbConfig, env } from './lib/env';
import { resetTestGuest, testGuest } from './lib/test-guest';
import { ask, QUESTIONS, type Reply } from './dialog-verify';

let failures = 0;
function report(ok: boolean, label: string, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` (${detail})` : ''}`);
}

const HAIKU = 'claude-haiku-5-5';
const SONNET = 'claude-sonnet-5-5';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Frågar tills proxyn svarar med modellen (cachen är en minut), högst ~90 s. */
async function waitForModel(token: string, model: string): Promise<number> {
  const started = Date.now();
  for (;;) {
    const reply = await ask(token, 'Hej!');
    if (reply.model === model) return Date.now() - started;
    if (Date.now() - started > 90_000) throw new Error(`proxyn svarar fortfarande med ${reply.model}`);
    await wait(10_000);
  }
}

async function runAll(token: string, label: string): Promise<Reply[]> {
  const replies: Reply[] = [];
  for (const { q } of QUESTIONS) replies.push(await ask(token, q));
  console.log(`\n${label}`);
  for (const [i, r] of replies.entries()) {
    console.log(`  ${(r.ms / 1000).toFixed(1)} s  ${r.model}  ${r.productIds.length} kort  "${QUESTIONS[i].q}"`);
    console.log(`     ${r.text.replace(/\s+/g, ' ').slice(0, 240)}`);
  }
  return replies;
}

function passes(replies: Reply[]): boolean {
  return replies.every((r, i) => {
    const expect = QUESTIONS[i].expect;
    const shown = r.productIds;
    return (
      r.status === 200 &&
      (shown.length === 0 || r.text.trim().length > 0) &&
      (expect === 'none'
        ? shown.length === 0
        : expect === 'some'
          ? shown.length > 0
          : expect === 'blazer'
            ? shown.includes('lindex-double-breasted-blazer-i-ullblandning')
            : true)
    );
  });
}

async function main() {
  const pg = new Client(dbConfig);
  await pg.connect();
  const original = (await pg.query<{ model: string }>(`select model from private.ai_settings`)).rows[0]?.model ?? HAIKU;
  const setModel = (m: string) => pg.query(`update private.ai_settings set model = $1`, [m]);
  const guest = await testGuest();
  await resetTestGuest(pg, guest.id);
  try {
    // --- Haiku ------------------------------------------------------------------
    await setModel(HAIKU);
    await waitForModel(guest.token, HAIKU);
    const haiku = await runAll(guest.token, 'Haiku 5.5');
    report(passes(haiku) && haiku.every((r) => r.model?.startsWith(HAIKU)), 'testfrågorna går igenom med Haiku');

    // --- Byte till Sonnet utan deploy --------------------------------------------
    await setModel(SONNET);
    const switchMs = await waitForModel(guest.token, SONNET);
    report(switchMs <= 90_000, 'ett byte av modell i tabellen slår igenom utan deploy', `${Math.round(switchMs / 1000)} s`);
    const sonnet = await runAll(guest.token, 'Sonnet 5.5');
    report(passes(sonnet) && sonnet.every((r) => r.model?.startsWith(SONNET)), 'testfrågorna går igenom med Sonnet');

    // --- Ogiltigt modell-id: reserven (Haiku), inget fel -----------------------------
    await setModel('claude-finns-inte');
    const fallbackMs = await waitForModel(guest.token, HAIKU);
    const fallback = await ask(guest.token, 'Visa vaser i glas.');
    report(
      fallback.status === 200 && fallback.model?.startsWith(HAIKU) === true,
      'ett ogiltigt modell-id ger reserven (Haiku), inte ett fel',
      `${fallback.status}, ${fallback.model}, efter ${Math.round(fallbackMs / 1000)} s`,
    );

    const sum = (rs: Reply[]) => rs.reduce((n, r) => n + r.ms, 0) / 1000;
    console.log(`\nTotalt: Haiku ${sum(haiku).toFixed(1)} s, Sonnet ${sum(sonnet).toFixed(1)} s`);
  } finally {
    await setModel(original);
    await resetTestGuest(pg, guest.id);
  }
  const restored = (await pg.query<{ model: string }>(`select model from private.ai_settings`)).rows[0].model;
  report(restored === original, 'raden är återställd', restored);

  // --- Behörighet ----------------------------------------------------------------
  const anon = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonRpc = await anon.rpc('ai_settings');
  const anonTable = await anon.schema('private').from('ai_settings').select('model');
  const guestRpc = await guest.client.rpc('ai_settings');
  const guestUpdate = await guest.client.schema('private').from('ai_settings').update({ model: SONNET }).eq('id', true);
  report(
    !!anonRpc.error && !!anonTable.error && !!guestRpc.error && !!guestUpdate.error,
    'anon och vanliga användare kan inte läsa eller ändra inställningarna',
    [anonRpc.error?.code, anonTable.error?.code, guestRpc.error?.code, guestUpdate.error?.code].join(', '),
  );
  await pg.end();
  console.log(failures === 0 ? '\nAlla kontroller gick igenom.' : `\n${failures} kontroll(er) fallerade.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
