/// <reference types="node" />
// Kontroll av portalens databas- och funktionsdel (brief 102). Skriver ✅ eller
// ❌ per kontroll och avslutas med felkod om något fallerar.
//
// Kör: npm run portal:verify
// Förutsätter: Testbutiken inläst med v4 (supabase/fixtures/feeds/testbutiken-v4.csv),
// helst startad från portalen. Händelserna prövas på Testbutikens senaste körning
// med en ny produkt, alltså v4 (v5 i brief 103 byter bara länkar).
// Provet av mappningen startar en egen körning som bara går igenom scan och
// sedan tas bort, så att inga produkter ändras.
import { createClient } from '@supabase/supabase-js';
import { Client } from 'pg';
import { dbConfig, env } from './lib/env';
import { testGuest } from './lib/test-guest';
import { seedCategoryMappings } from './lib/seed-mappings';
import { conversionAccessChecks, conversionChecks } from './lib/portal-conversion-checks';

let failures = 0;
function report(ok: boolean, label: string, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` (${detail})` : ''}`);
}

const service = createClient(env.url, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function step(source: string, runId?: string) {
  const res = await fetch(`${env.url}/functions/v1/import-feed`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.secretKey}`, apikey: env.secretKey, 'content-type': 'application/json' },
    body: JSON.stringify({ source, run_id: runId }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`import-feed ${res.status}: ${body.error ?? ''}`);
  return body as { run_id: string; phase: string; done: boolean };
}

async function main() {
  const pg = new Client(dbConfig);
  await pg.connect();
  const q = async <T>(sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as T[];
  const one = async (sql: string, params: unknown[] = []) => Number(Object.values((await pg.query(sql, params)).rows[0] ?? { n: 0 })[0]);
  try {
    const tb = (await q<{ id: string }>(`select id from public.sources where slug = 'testbutiken'`))[0].id;
    const lastRun = (await q<{ id: string }>(
      `select r.id from public.import_runs r where r.source_id = $1 and r.phase = 'done'
         and exists (select 1 from public.import_run_events e where e.run_id = r.id and e.kind = 'new_product')
       order by r.started_at desc limit 1`, [tb],
    ))[0]?.id;

    // --- Behörighet ---------------------------------------------------------------
    console.log('Behörighet');
    const anon = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const guest = await testGuest();
    const calls: [string, Record<string, unknown>][] = [
      ['admin_sources', {}],
      ['admin_runs', { p_source: null, p_limit: 5 }],
      ['admin_run', { p_run: lastRun }],
      ['admin_run_events', { p_run: lastRun, p_kind: 'new_product' }],
      ['admin_run_errors', { p_run: lastRun }],
      ['admin_unmapped', { p_source: 'testbutiken' }],
      ['admin_mappings', { p_source: 'testbutiken' }],
      ['admin_category_tree', {}],
      ['admin_mapping_set', { p_source: 'testbutiken', p_prefix: 'Kontroll', p_category: null }],
      ['admin_mapping_delete', { p_id: '00000000-0000-0000-0000-000000000000' }],
    ];
    const leaks: string[] = [];
    for (const [fn, args] of calls) {
      const a = await anon.rpc(fn, args);
      const g = await guest.client.rpc(fn, args);
      if (!a.error || !g.error || a.data != null || g.data != null) leaks.push(fn);
      if (g.error && g.error.code !== '42501') leaks.push(`${fn} (gäst ${g.error.code})`);
    }
    report(leaks.length === 0, 'anon och vanliga användare får inget ur admin-funktionerna', leaks.join(', ') || `${calls.length} funktioner`);
    const who = await guest.client.rpc('admin_whoami');
    report(who.data?.is_admin === false, 'admin_whoami säger nej till en vanlig användare');
    const tables = await Promise.all(
      ['import_run_events', 'import_runs', 'sources', 'category_mappings'].map(async (t) => (await guest.client.from(t).select('*').limit(1)).data ?? []),
    );
    report(tables.every((d) => d.length === 0), 'vanliga användare läser inga av inläsningens tabeller direkt');
    await conversionAccessChecks(report, anon, guest.client);

    // --- Inga hemligheter ---------------------------------------------------------
    console.log('\nInga hemligheter');
    const secrets = (await q<{ s: string }>(`select url_secret as s from public.sources where url_secret is not null`)).map((r) => r.s);
    const outputs = await q<{ v: unknown }>(
      `select public.admin_sources() as v union all select public.admin_runs(null, 200)
       union all select public.admin_run($1) union all select public.admin_run_errors($1)
       union all select public.admin_mappings('homeroom-awin') union all select public.admin_mappings('testbutiken')
       union all select public.admin_unmapped('homeroom-awin')
       union all select public.admin_run_events($1, 'new_product') union all select public.admin_run_events($1, 'changed')
       union all select public.admin_run_events($1, 'expired')`,
      [lastRun],
    );
    const text = JSON.stringify(outputs);
    const found = ['url_secret', ...secrets].filter((s) => text.includes(s));
    report(secrets.length > 0 && found.length === 0, 'ingen admin-funktion returnerar url_secret eller hemlighetens namn', found.join(', '));

    // --- Händelser -------------------------------------------------------------------
    console.log('\nKörningens händelser');
    const kinds = await q<{ kind: string; n: number }>(
      `select kind, count(*)::int as n from public.import_run_events where run_id = $1 group by kind order by kind`, [lastRun],
    );
    const n = (k: string) => kinds.find((x) => x.kind === k)?.n ?? 0;
    report(
      n('new_product') > 0 && n('changed') > 0 && n('expired') > 0,
      'Testbutikens senaste körning skrev nya, ändrade och utgångna',
      kinds.map((k) => `${k.kind} ${k.n}`).join(', ') || 'inga',
    );
    const run = (await q<{ v: { new_products: number; expired_offers: number; changed_values: number } }>(`select public.admin_run($1) as v`, [lastRun]))[0].v;
    report(
      run.new_products === n('new_product') && run.expired_offers === n('expired') && run.changed_values === n('changed'),
      'räknarna stämmer med händelserna (under gränsen 500)',
      `${run.new_products}/${run.expired_offers}/${run.changed_values}`,
    );
    const bricka = await one(
      `select count(*) from public.import_run_events e join public.products p on p.id = e.product_id
       where e.run_id = $1 and e.kind = 'new_product' and p.name ilike 'Bricka Test%'`, [lastRun],
    );
    const ljus = await one(
      `select count(*) from public.import_run_events e join public.offers o on o.id = e.offer_id
       where e.run_id = $1 and e.kind = 'expired' and o.seller_item_id = 'TB-2001'`, [lastRun],
    );
    const matta = await one(
      `select count(*) from public.import_run_events e join public.products p on p.id = e.product_id
       where e.run_id = $1 and e.kind = 'changed' and e.field = 'description' and p.name ilike 'Matta Test%'`, [lastRun],
    );
    report(bricka === 1 && ljus === 1 && matta === 1, 'v4: Bricka är ny, Ljuslyktan utgången och Mattans beskrivning ändrad');

    // --- Ändrade erbjudanden (uppföljning) -----------------------------------------
    // Två körningar med import_apply för Testbutikens Pall Test (Svart), i en
    // transaktion som rullas tillbaka: först med ändrat pris, sedan samma rad igen.
    console.log('\nÄndrade erbjudanden');
    const offer = (await q<{
      id: string; seller_item_id: string; group_id: string; price_minor: number; original_price_minor: number | null;
      shipping: string | null; url: string; name: string; brand: string; category_id: string; color: string | null;
    }>(
      `select o.id, o.seller_item_id, ps.source_group_id as group_id, o.price_minor, o.original_price_minor, o.shipping, o.url,
              p.name, b.name as brand, p.category_id, v.color
       from public.offers o join public.products p on p.id = o.product_id join public.brands b on b.id = p.brand_id
       join public.variants v on v.id = o.variant_id
       join public.product_sources ps on ps.product_id = p.id and ps.source_id = o.source_id
       where o.source_id = $1 and o.seller_item_id = 'TB-7001' and o.status = 'active'`, [tb],
    ))[0];
    const offerRow = (price: number) => ({
      seller_item_id: offer.seller_item_id, group_id: offer.group_id, gtin: '', mpn: '', name: offer.name, brand: offer.brand,
      brand_slug: 'testbutikens-egna', slug_base: 'kontroll-erbjudande', description: '', material: '', category_id: offer.category_id,
      price_minor: price, original_price_minor: offer.original_price_minor ?? '', currency: 'SEK', shipping: offer.shipping ?? '',
      url: offer.url, merchant_url: '', color: offer.color ?? '', size: '', images: [], sustainability_score: '',
    });
    const applyRun = async (price: number) => {
      const run = (await q<{ id: string }>(`insert into public.import_runs (source_id) values ($1) returning id`, [tb]))[0].id;
      await pg.query(`select public.import_apply($1, $2::jsonb)`, [run, JSON.stringify([offerRow(price)])]);
      const r = (await q<{ updated_offers: number; seen_offers: number }>(`select updated_offers, seen_offers from public.import_runs where id = $1`, [run]))[0];
      const ev = await q<{ field: string; old_value: number; new_value: number }>(
        `select field, old_value, new_value from public.import_run_events where run_id = $1 and kind = 'offer_changed'`, [run],
      );
      return { ...r, ev };
    };
    if (!offer) {
      report(false, 'ändrade erbjudanden: Testbutikens Pall Test (TB-7001) finns');
    } else {
      await pg.query('begin');
      try {
        const changedRun = await applyRun(offer.price_minor + 1000);
        report(
          changedRun.updated_offers === 1 && changedRun.seen_offers === 0 && changedRun.ev.length === 1 &&
            changedRun.ev[0].field === 'price_minor' && Number(changedRun.ev[0].old_value) === offer.price_minor &&
            Number(changedRun.ev[0].new_value) === offer.price_minor + 1000,
          'ett ändrat pris ger 1 offer_changed och updated_offers = 1',
          `${changedRun.updated_offers} ändrade, ${changedRun.ev.map((e) => `${e.field} ${e.old_value}→${e.new_value}`).join(', ')}`,
        );
        const sameRun = await applyRun(offer.price_minor + 1000);
        report(
          sameRun.updated_offers === 0 && sameRun.seen_offers === 1 && sameRun.ev.length === 0,
          'en körning utan ändringar ger 0 ändrade erbjudanden (seen_offers = 1)',
          `${sameRun.updated_offers} ändrade, ${sameRun.seen_offers} sedda igen`,
        )
      } finally {
        await pg.query('rollback');
      }
    }
    const adminRun = (await q<{ v: { seen_offers?: number; events?: { offer_changed?: number } } }>(`select public.admin_run($1) as v`, [lastRun]))[0].v;
    report(adminRun.seen_offers !== undefined && adminRun.events?.offer_changed !== undefined, 'admin_run returnerar seen_offers och offer_changed');

    // --- Mappningen används i nästa körning --------------------------------------
    console.log('\nKategorimappningen');
    const leaf = (await q<{ slug: string }>(`select slug from public.categories where slug = 'kuddar-plader'`))[0].slug;
    const id = (await q<{ id: string }>(`select public.admin_mapping_set('testbutiken', 'Leksaker', $1) as id`, [leaf]))[0].id;
    let scanRun: string | null = null;
    try {
      // Ingen annan körning får pågå (409); vänta inte, fallera tydligt.
      let s = await step('testbutiken');
      scanRun = s.run_id;
      while (s.phase === 'scan') s = await step('testbutiken', scanRun);
      const staged = await q<{ slug: string }>(
        `select c.slug from public.import_staging st join public.categories c on c.id = st.category_id
         where st.run_id = $1 and st.seller_item_id = 'TB-6001'`, [scanRun],
      );
      const unknown = await one(`select count(*) from public.import_errors where run_id = $1 and seller_item_id = 'TB-6001'`, [scanRun]);
      report(staged[0]?.slug === leaf && unknown === 0, 'en mappning satt med admin_mapping_set används i nästa körning', staged[0]?.slug ?? 'inte mellanlagrad');
    } finally {
      // Körningen avbryts efter scan och tas bort (staging, fel och händelser följer med).
      if (scanRun) await pg.query(`delete from public.import_runs where id = $1`, [scanRun]);
      await pg.query(`select public.admin_mapping_delete($1)`, [id]);
    }
    const who2 = (await q<{ by: string | null }>(`select updated_by::text as by from public.category_mappings where id = $1`, [id]))[0];
    report(!who2, 'admin_mapping_delete tar bort regeln');

    // --- db:seed skriver inte över -------------------------------------------------
    const sourceIds = new Map((await q<{ slug: string; id: string }>(`select slug, id from public.sources`)).map((r) => [r.slug, r.id]));
    const textil = (await q<{ id: string; slug: string | null }>(
      `select m.id, c.slug from public.category_mappings m left join public.categories c on c.id = m.category_id
       where m.source_id = $1 and m.prefix = 'Textil'`, [tb],
    ))[0];
    const mattor = (await q<{ slug: string | null }>(
      `select c.slug from public.category_mappings m left join public.categories c on c.id = m.category_id
       where m.source_id = $1 and m.prefix = 'Mattor'`, [tb],
    ))[0];
    try {
      // En borttagen regel (Textil) och en ändrad (Mattor → hoppa över).
      await pg.query(`select public.admin_mapping_delete($1)`, [textil.id]);
      await pg.query(`select public.admin_mapping_set('testbutiken', 'Mattor', null)`);
      const seeded = await seedCategoryMappings(service, sourceIds);
      const textilBack = await one(`select count(*) from public.category_mappings where source_id = $1 and prefix = 'Textil'`, [tb]);
      const mattorNow = await one(`select count(*) from public.category_mappings where source_id = $1 and prefix = 'Mattor' and category_id is null`, [tb]);
      report(!seeded.includes('testbutiken') && textilBack === 0, 'en regel som tagits bort i portalen kommer inte tillbaka efter seedens mappningssteg');
      report(mattorNow === 1, 'db:seed skriver inte över en ändrad mappning');
    } finally {
      await pg.query(`select public.admin_mapping_set('testbutiken', 'Textil', $1)`, [textil.slug]);
      await pg.query(`select public.admin_mapping_set('testbutiken', 'Mattor', $1)`, [mattor.slug]);
    }

    // --- Köp och provision (brief 106) ----------------------------------------------
    await conversionChecks(report, pg);

    // --- CORS -------------------------------------------------------------------------
    console.log('\nCORS i import-feed');
    const pre = async (origin: string) =>
      (await fetch(`${env.url}/functions/v1/import-feed`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } }))
        .headers.get('access-control-allow-origin');
    const portal = await pre('https://portal.kroona.com');
    const local = await pre('http://localhost:5173');
    const other = await pre('https://example.com');
    report(portal === 'https://portal.kroona.com' && local === 'http://localhost:5173' && !other, 'bara portalen och localhost:5173 får svar', `${other ?? 'inget'} för andra`);
  } finally {
    await pg.end();
  }
  console.log(failures ? `\n${failures} kontroll(er) fallerade.` : '\nAlla kontroller gick igenom.');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
