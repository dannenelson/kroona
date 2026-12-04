/// <reference types="node" />
// Kontroll av inläsningen (brief 94). Skriver ✅ eller ❌ per kontroll och
// avslutas med felkod om något fallerar.
//
// Kör: npm run feed:verify
// Förutsätter: HomeRoom inläst två gånger (npm run feed:import -- homeroom-awin)
// och Testbutiken med v1, v2 och sedan v3 (fixtures i supabase/fixtures/feeds/;
// v3 = v2 plus raderna för modeller och matchningskön, brief 99), sedan
// Testmärket med v1 och v2 (varumärkesägarens fil, brief 101), och sist
// Testbutiken v4 (portalprovet, brief 102: en ny rad, en borttagen och en ändrad
// beskrivning; kontrollerna för v1–v3 gäller fortfarande) och sist v5 (brief 103:
// bara länkarna bytta till testbutik.kroona.com).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { dbConfig, env } from './lib/env';

let failures = 0;
function report(ok: boolean, label: string, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` (${detail})` : ''}`);
}

/** Fixture i Awin-format: rubrikrad och pipe-avgränsade rader. */
function fixture(name: string): Record<string, string>[] {
  const [head, ...rows] = readFileSync(path.join(__dirname, '..', 'supabase', 'fixtures', 'feeds', name), 'utf8')
    .split('\n')
    .filter((l) => l.trim());
  const cols = head.split('|');
  return rows.map((r) => Object.fromEntries(r.split('|').map((v, i) => [cols[i], v.replace(/^"|"$/g, '')])));
}

async function main() {
  const pg = new Client(dbConfig);
  await pg.connect();
  const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as T[];
  const one = async (sql: string, params: unknown[] = []) => Number(Object.values((await q(sql, params))[0] ?? { n: 0 })[0]);

  try {
    // --- HomeRoom --------------------------------------------------------------
    console.log('HomeRoom (homeroom-awin)');
    const hr = (await q<{ id: string }>(`select id from public.sources where slug = 'homeroom-awin'`))[0]?.id;
    const products = `(select product_id from public.product_sources where source_id = '${hr}')`;
    // Urvalet gäller det som finns i filen nu: produkter som försvunnit ur
    // HomeRooms fil har bara utgångna erbjudanden och räknas inte (filen ändras
    // från dag till dag).
    const current = `(select o.product_id from public.offers o where o.source_id = '${hr}' and o.status = 'active')`;
    const perCategory = await q<{ slug: string; n: number }>(
      `select c.slug, count(*)::int as n from public.products p join public.categories c on c.id = p.category_id
       where p.id in ${current} group by c.slug order by n desc`,
    );
    const total = perCategory.reduce((s, r) => s + r.n, 0);
    const dropped = await one(
      `select count(*) from public.products p where p.id in ${products} and p.id not in ${current}`,
    );
    report(
      total > 0 && perCategory.every((r) => r.n <= 25),
      'högst 25 produkter per Kroona-kategori (i filen nu)',
      `${total} produkter i ${perCategory.length} kategorier, flest ${perCategory[0]?.n ?? 0}; ${dropped} har försvunnit ur filen`,
    );
    report(
      (await one(`select count(*) from public.products p where p.id in ${products} and not exists (select 1 from public.variants v where v.product_id = p.id)`)) === 0,
      'varje produkt har minst en variant',
    );
    report(
      (await one(
        `select count(*) from public.products p where p.id in ${products}
         and not exists (select 1 from public.offers o where o.product_id = p.id and o.status in ('active', 'expired'))`,
      )) === 0,
      'varje produkt har ett erbjudande (aktivt, eller utgånget om den försvunnit ur filen)',
    );
    const storage = `${env.url}/storage/v1/object/public/catalog/`;
    report(
      (await one(
        `select count(*) from public.products p where p.id in ${products}
         and not exists (select 1 from public.product_images i where i.product_id = p.id and i.url like $1)`,
        [`${storage}%`],
      )) === 0,
      'varje produkt har minst en bild i Storage',
    );
    report(
      (await one(`select count(*) from public.product_images where url not like $1`, [`${storage}%`])) === 0,
      'ingen bildadress pekar på butikens server',
    );
    report(
      (await one(
        `select count(*) from public.product_images i join storage.objects o
           on o.bucket_id = 'catalog' and $1 || o.name = i.url
         where i.product_id in ${products}`,
        [storage],
      )) === (await one(`select count(*) from public.product_images where product_id in ${products}`)),
      'bilderna finns som filer i Storage',
    );
    const runs = await q<{ new_products: number; status: string }>(
      `select new_products, status from public.import_runs where source_id = $1 order by started_at desc limit 2`,
      [hr],
    );
    report(runs.length === 2 && runs[0].status === 'succeeded' && runs[0].new_products === 0, 'en andra körning gav 0 nya produkter', `senaste: ${runs[0]?.new_products ?? '–'} nya`);
    // Dubbletter: ett erbjudande per säljar-id, och varje grupp pekar på en produkt
    // (product_sources har grupp-id som nyckel) som inte finns två gånger.
    report(
      (await one(`select count(*) from (select seller_item_id from public.offers where source_id = $1 group by 1 having count(*) > 1) d`, [hr])) === 0 &&
        (await one(`select count(*) from public.product_sources where source_id = $1`, [hr])) ===
          (await one(`select count(distinct source_group_id) from public.product_sources where source_id = $1`, [hr])),
      'inga dubbletter (erbjudanden eller grupper)',
    );
    report(
      (await one(`select count(*) from public.offers where source_id = $1 and (url is null or url not like 'https://www.awin1.com/%')`, [hr])) === 0,
      'köp-länken är Awins spårningslänk',
    );
    report(
      (await one(
        `select count(*) from public.product_images where product_id in ${products} and position = 0
         and (thumb_url is null or thumb_url not like $1 || '%-thumb.jpg')`,
        [storage],
      )) === 0,
      'varje produkt har en tumnagel i Storage (brief 97)',
    );

    // --- Testbutiken v1 → v2 ------------------------------------------------------
    console.log('\nTestbutiken (v1 → v2)');
    const tb = (await q<{ id: string; organization_id: string }>(`select id, organization_id from public.sources where slug = 'testbutiken'`))[0];
    const v1 = fixture('testbutiken-v1.csv');
    const v2 = fixture('testbutiken-v2.csv');
    const tbRuns = await q<{ id: string }>(`select id from public.import_runs where source_id = $1 order by started_at`, [tb.id]);
    report(tbRuns.length >= 3, 'körningar för v1, v2 och v3', `${tbRuns.length}`);

    // Regel 2: samma GTIN som en HomeRoom-variant → ett andra erbjudande på samma produkt.
    const shared = v1.find((r) => r.kroona_test === 'regel2');
    const rule2 = await q<{ orgs: number }>(
      `select count(distinct o.seller_organization_id)::int as orgs from public.offers o
       join public.variants v on v.id = o.variant_id where v.ean = $1 and o.status = 'active'`,
      [shared?.product_GTIN ?? ''],
    );
    report(rule2[0]?.orgs === 2, 'regel 2: samma EAN gav ett andra erbjudande på samma produkt', `${rule2[0]?.orgs ?? 0} säljare`);

    // Regel 4: tre storlekar med samma grupp-id → en produkt med tre varianter.
    const group = v1.find((r) => r.kroona_test === 'regel4')?.parent_product_id ?? '';
    const variants = await one(
      `select count(*) from public.variants v join public.product_sources ps on ps.product_id = v.product_id
       where ps.source_id = $1 and ps.source_group_id = $2`,
      [tb.id, group],
    );
    report(variants === 3, 'regel 4: en produkt med tre varianter', `${variants}`);

    // Regel 5: eget varumärke → ny produkt, bara kopplad till Testbutiken.
    const own = v1.find((r) => r.kroona_test === 'regel5');
    const ownProduct = await q<{ brand: string; sources: number }>(
      `select b.name as brand, (select count(*)::int from public.product_sources x where x.product_id = p.id) as sources
       from public.product_sources ps join public.products p on p.id = ps.product_id join public.brands b on b.id = p.brand_id
       where ps.source_id = $1 and ps.source_group_id = $2`,
      [tb.id, own?.parent_product_id ?? ''],
    );
    report(
      ownProduct.length === 1 && ownProduct[0].brand === own?.brand_name && ownProduct[0].sources === 1,
      'regel 5: eget varumärke gav en ny produkt',
    );

    // Felraderna.
    const reasons = (await q<{ reason: string }>(`select distinct reason from public.import_errors where run_id = $1`, [tbRuns[0].id])).map((r) => r.reason);
    report(reasons.includes('pris saknas') && reasons.includes('okänd kategori'), 'felraderna finns i import_errors', reasons.join(', '));

    // Ändrat pris och borttagen produkt.
    const changed = v2.find((r) => r.kroona_test === 'pris');
    const price = await one(`select price_minor from public.offers where source_id = $1 and seller_item_id = $2`, [tb.id, changed?.merchant_product_id ?? '']);
    report(price === Math.round(Number(changed?.search_price) * 100), 'priset uppdaterades', `${price / 100} kr`);
    const removed = v1.filter((r) => r.kroona_test === 'borttagen').map((r) => r.merchant_product_id);
    const status = (await q<{ status: string }>(`select status from public.offers where source_id = $1 and seller_item_id = any($2)`, [tb.id, removed])).map((r) => r.status);
    report(status.length > 0 && status.every((s) => s === 'expired'), 'den borttagna produktens erbjudande är utgånget', status.join(', '));

    // --- Modeller och matchningskön (brief 99) ------------------------------------
    console.log('\nModeller och matchningskön (brief 99)');
    const v3 = fixture('testbutiken-v3.csv');
    const groupOf = (test: string) => v3.filter((r) => r.kroona_test === test).map((r) => r.parent_product_id);
    // Regel 4b: samma källa, samma namn, två färger → samma modell, inget förslag.
    const pall = await q<{ model_id: string | null; suggestions: number }>(
      `select p.model_id, (select count(*)::int from public.match_suggestions m where m.product_id = p.id or m.candidate_id = p.id) as suggestions
       from public.product_sources ps join public.products p on p.id = ps.product_id
       where ps.source_id = $1 and ps.source_group_id = any($2)`,
      [tb.id, groupOf('regel4b')],
    );
    report(
      pall.length === 2 && !!pall[0].model_id && pall[0].model_id === pall[1].model_id && pall.every((p) => p.suggestions === 0),
      'regel 4b: två färger blir en modell utan förslag',
    );
    // Regel 6: ett förslag av rätt typ per rad, med en HomeRoom-produkt som kandidat.
    for (const [test, kind] of [['regel6-produkt', 'same_product'], ['regel6-modell', 'same_model']] as const) {
      const sug = await q<{ kind: string; candidate_source: string | null }>(
        `select m.kind, (select s.slug from public.product_sources ps join public.sources s on s.id = ps.source_id
                          where ps.product_id = m.candidate_id limit 1) as candidate_source
         from public.match_suggestions m where m.source_id = $1 and m.source_group_id = any($2)`,
        [tb.id, groupOf(test)],
      );
      report(
        sug.length === 1 && sug[0].kind === kind && sug[0].candidate_source === 'homeroom-awin',
        `regel 6: förslag ${kind} mot HomeRoom`,
        sug.map((x) => `${x.kind} (${x.candidate_source})`).join(', ') || 'inget',
      );
    }
    const hrModels = await one(
      `select count(distinct p.model_id) from public.products p join public.product_sources ps on ps.product_id = p.id
       where ps.source_id = $1 and p.model_id is not null`,
      [hr],
    );
    const hrSuggestions = await one(
      `select count(*) from public.match_suggestions m join public.product_sources ps on ps.product_id = m.product_id where ps.source_id = $1`,
      [hr],
    );
    report(hrModels >= 60 && hrSuggestions === 0, 'HomeRooms färgsyskon har modeller och inga förslag (samma källa)', `${hrModels} modeller`);

    // --- Fältkällor och rangordning (brief 101) -----------------------------------
    console.log('\nFältkällor och rangordning (brief 101)');
    const tm = (await q<{ id: string }>(`select id from public.sources where slug = 'testmarket'`))[0]?.id;
    const tmRuns = await one(`select count(*) from public.import_runs where source_id = $1 and status = 'succeeded'`, [tm]);
    const owner = fixture('testmarket-v1.csv')[0];
    const retailer = v3.find((r) => r.kroona_test === 'falt-aterforsaljare');
    const plaid = (
      await q<{ id: string; name: string; description: string; material: string; score: string | null }>(
        `select p.id, p.name, p.description, p.material, p.sustainability_score::text as score
         from public.products p join public.variants v on v.product_id = p.id where v.ean = $1`,
        [owner?.product_GTIN ?? ''],
      )
    )[0];
    const rows = await q<{ field: string; kind: string; source: string }>(
      `select f.field, f.kind, s.slug as source from public.product_field_sources f join public.sources s on s.id = f.source_id
       where f.product_id = $1`,
      [plaid?.id ?? '00000000-0000-0000-0000-000000000000'],
    );
    const has = (field: string, kind: string) => rows.some((r) => r.field === field && r.kind === kind);
    report(tmRuns >= 2 && !!plaid, 'Testmärket inläst två gånger (v1 och v2) på samma produkt som Testbutiken (samma EAN)', `${tmRuns} körningar`);
    report(
      plaid?.name === 'Plaid Ullmix' && plaid.score === '4.2' && has('name', 'owner') && has('name', 'retailer'),
      'varumärkesägarens namn och hållbarhetsindex vinner över återförsäljarens',
      `${plaid?.name}, ${plaid?.score}`,
    );
    report(
      plaid?.material === retailer?.['Fashion:material'] && !has('material', 'owner'),
      'en återförsäljare fyller ett tomt fält (material)',
      plaid?.material,
    );
    report(
      plaid?.description === retailer?.description && !has('description', 'owner') && has('description', 'retailer'),
      'när ägaren slutar leverera beskrivningen tar återförsäljaren över',
    );
    report(
      !rows.some((r) => r.field === 'sustainability_score' && r.kind === 'retailer') &&
        (await one(`select count(*) from public.product_field_sources where field = 'sustainability_score' and kind = 'retailer'`)) === 0,
      'en återförsäljare kan aldrig sätta hållbarhetsindex',
    );
    // Två återförsäljare: den som levererade först (HomeRoom) vinner på den delade produkten.
    const sharedRow = v1.find((r) => r.kroona_test === 'regel2');
    const sharedProduct = (
      await q<{ description: string; homeroom: string; testbutiken: string }>(
        `select p.description,
           (select f.value #>> '{}' from public.product_field_sources f join public.sources s on s.id = f.source_id
             where f.product_id = p.id and f.field = 'description' and s.slug = 'homeroom-awin') as homeroom,
           (select f.value #>> '{}' from public.product_field_sources f join public.sources s on s.id = f.source_id
             where f.product_id = p.id and f.field = 'description' and s.slug = 'testbutiken') as testbutiken
         from public.products p join public.variants v on v.product_id = p.id where v.ean = $1`,
        [sharedRow?.product_GTIN ?? ''],
      )
    )[0];
    report(
      !!sharedProduct?.homeroom && !!sharedProduct.testbutiken && sharedProduct.description === sharedProduct.homeroom,
      'två återförsäljare: den som levererade först vinner, den andra skriver inte över',
    );

    // --- Testbutiken v5 (brief 103) ---------------------------------------------------
    console.log('\nTestbutiken v5 (nya länkar)');
    const v5 = fixture('testbutiken-v5.csv');
    report(
      v5.every((r) => !r.aw_deep_link || r.aw_deep_link === `https://testbutik.kroona.com/p/${r.merchant_product_id}`) &&
        v5.every((r) => !r.merchant_deep_link || r.merchant_deep_link === r.aw_deep_link),
      'v5-filen har testbutik.kroona.com/p/<id> i båda länkfälten',
    );
    const tbOffers = await q<{ seller_item_id: string; url: string }>(
      `select seller_item_id, url from public.offers where source_id = $1 and status = 'active'`, [tb.id],
    );
    report(
      tbOffers.length > 0 && tbOffers.every((o) => o.url === `https://testbutik.kroona.com/p/${o.seller_item_id}`),
      'Testbutikens aktiva erbjudanden har de nya länkarna',
      `${tbOffers.length} erbjudanden`,
    );
    const v5Run = (await q<{ id: string }>(
      `select id from public.import_runs where source_id = $1 and phase = 'done' order by started_at desc limit 1`, [tb.id],
    ))[0]?.id;
    const linkEvents = await q<{ old: string; new: string }>(
      `select old_value #>> '{}' as old, new_value #>> '{}' as new from public.import_run_events
       where run_id = $1 and kind = 'offer_changed' and field = 'url'`, [v5Run],
    );
    report(
      linkEvents.length === tbOffers.length &&
        linkEvents.every((e) => e.old.startsWith('https://testbutiken.example/') && e.new.startsWith('https://testbutik.kroona.com/')),
      'senaste körningen gav offer_changed för länken på varje erbjudande',
      `${linkEvents.length} händelser`,
    );
  } finally {
    await pg.end();
  }
  console.log(failures === 0 ? '\nAlla kontroller gick igenom.' : `\n${failures} kontroll(er) fallerade.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
