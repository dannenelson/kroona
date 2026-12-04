/// <reference types="node" />
// Kontroll av dialogens sökning (brief 98): frågor mot claude-proxy som den
// återanvända testgästen (scripts/lib/test-guest.ts), med samma systemprompt
// och verktyg som appen. Skriver ✅ eller ❌ per kontroll och svarstiderna.
//
// Kör: npm run dialog:verify
import './lib/node-hooks';
import { Client } from 'pg';
import { dbConfig, env } from './lib/env';
import { testGuest, resetTestGuest } from './lib/test-guest';
import { buildHittaSystemPrompt, DIALOG_TOOLS } from '../lib/kroonaSystemPrompt';

let failures = 0;
function report(ok: boolean, label: string, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` (${detail})` : ''}`);
}

export type Reply = { status: number; text: string; productIds: string[]; ms: number; model?: string };

export async function ask(token: string, question: string, scope?: string, tools: unknown[] = DIALOG_TOOLS): Promise<Reply> {
  const started = Date.now();
  const res = await fetch(`${env.url}/functions/v1/claude-proxy`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, apikey: env.anonKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      max_tokens: 1024,
      system: buildHittaSystemPrompt(scope),
      messages: [{ role: 'user', content: question }],
      tools,
    }),
  });
  const ms = Date.now() - started;
  const data = (await res.json().catch(() => null)) as {
    content?: { type: string; text?: string; name?: string; input?: { productIds?: string[] } }[];
    model?: string;
  } | null;
  const content = data?.content ?? [];
  return {
    status: res.status,
    ms,
    model: data?.model,
    text: content.filter((b) => b.type === 'text').map((b) => b.text).join('\n'),
    productIds: content.find((b) => b.type === 'tool_use' && b.name === 'show_products')?.input?.productIds ?? [],
  };
}

export const QUESTIONS = [
  // Det finns ingen grå ullmatta: närmaste alternativ eller ett ärligt "finns inte" är båda rätt.
  { q: 'Jag letar efter en grå ullmatta under 3 000 kr till vardagsrummet.', expect: 'any' },
  { q: 'Visa vaser i glas.', expect: 'some' },
  // Dummyns blazer är röd, och kategori + färg räcker inte för matchningsläget
  // (oförändrad regel): svaret får vara en motfråga, men visar bara synligt.
  { q: 'Jag vill ha en svart blazer.', expect: 'any' },
  { q: 'Visa blazrar i ullblandning under 1 500 kr.', expect: 'blazer' },
  { q: 'Jag letar efter en röd motorcykel.', expect: 'none' },
] as const satisfies readonly { q: string; expect: 'some' | 'none' | 'any' | 'blazer' }[];

async function main() {
  const pg = new Client(dbConfig);
  await pg.connect();
  const guest = await testGuest();
  await resetTestGuest(pg, guest.id);
  const usage = async () =>
    Number((await pg.query<{ n: number }>(`select coalesce(sum(count), 0)::int as n from private.ai_usage where user_id = $1`, [guest.id])).rows[0].n);
  try {
    const before = await usage();
    const shown: string[] = [];
    for (const { q, expect } of QUESTIONS) {
      const reply = await ask(guest.token, q);
      shown.push(...reply.productIds);
      const visible = reply.productIds.length
        ? ((await guest.client.from('products').select('slug').in('slug', reply.productIds)).data ?? []).length
        : 0;
      report(
        reply.status === 200 &&
          visible === reply.productIds.length &&
          reply.text.trim().length > 0 &&
          (expect === 'none'
            ? reply.productIds.length === 0
            : expect === 'some'
              ? reply.productIds.length > 0
              : expect === 'blazer'
                ? reply.productIds.includes('lindex-double-breasted-blazer-i-ullblandning')
                : true),
        `"${q}"`,
        `${reply.model ?? '?'}, ${(reply.ms / 1000).toFixed(1)} s, ${reply.productIds.length} produkter: ${reply.productIds.join(', ') || '–'}`,
      );
    }
    const after = await usage();
    report(after - before === QUESTIONS.length, 'varje fråga räknas en gång mot taket', `${after - before} av ${QUESTIONS.length}`);

    // Dolda produkter (bara dolda säljare) visas aldrig.
    const hidden = (
      await pg.query<{ slug: string }>(
        `select p.slug from public.products p where not exists (select 1 from public.offers o join public.organizations org
           on org.id = o.seller_organization_id where o.product_id = p.id and org.status = 'active')`,
      )
    ).rows.map((r) => r.slug);
    report(!shown.some((s) => hidden.includes(s)), 'inga dolda produkter i svaren', `${hidden.length} dolda`);

    // En produkt som inte låg bland de 120 första (dialogens tidigare katalog).
    const ranks = (
      await pg.query<{ slug: string; catalog_rank: number }>(
        `select slug, catalog_rank::int from private.product_list where slug = any($1) order by catalog_rank desc`,
        [shown],
      )
    ).rows;
    report(ranks.some((r) => r.catalog_rank > 120), 'en produkt utanför de 120 första kan rekommenderas', ranks[0] ? `${ranks[0].slug} (plats ${ranks[0].catalog_rank})` : '–');

    // Bara de två verktygen släpps igenom.
    const rejected = await ask(guest.token, 'Hej', undefined, [{ name: 'run_sql', input_schema: { type: 'object' } }]);
    report(rejected.status === 400, 'proxyn avvisar andra verktyg', `${rejected.status}`);
  } finally {
    await resetTestGuest(pg, guest.id);
    await pg.end();
  }
  console.log(failures === 0 ? '\nAlla kontroller gick igenom.' : `\n${failures} kontroll(er) fallerade.`);
  process.exit(failures === 0 ? 0 : 1);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
