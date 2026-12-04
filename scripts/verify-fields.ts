/// <reference types="node" />
// Kontroller av fältkällor, lås och modeller (brief 101), körs av db:verify.
// Lås, upplåsning och inläsning prövas på Testmärkets plaid (testdata) i en
// transaktion som rullas tillbaka, med import_apply direkt som en inläsning.
// Behörigheten prövas som anon och som den återanvända testgästen.
import { createClient } from '@supabase/supabase-js';
import type { Client } from 'pg';
import { env } from './lib/env';
import { testGuest } from './lib/test-guest';

type Report = (ok: boolean, label: string, detail?: string) => void;

const PLAID_EAN = '7350000000017';

/** En rad som import-feed skickar till import_apply (normalize). */
function row(fields: Record<string, unknown>) {
  return {
    seller_item_id: 'X',
    group_id: 'X',
    gtin: '',
    mpn: '',
    name: '',
    brand: '',
    brand_slug: 'kontroll',
    slug_base: 'kontroll-falt',
    description: '',
    material: '',
    category_id: '',
    price_minor: 44900,
    original_price_minor: '',
    currency: 'SEK',
    shipping: '',
    url: 'https://kontroll.example',
    merchant_url: '',
    color: '',
    size: '',
    images: [],
    sustainability_score: '',
    ...fields,
  };
}

export async function checkFieldSources(pg: Client, report: Report) {
  const one = async (sql: string, params: unknown[] = []) => Number(Object.values((await pg.query(sql, params)).rows[0] ?? { n: 0 })[0]);
  const plaid = (
    await pg.query<{ id: string; category_id: string }>(
      `select p.id, p.category_id from public.products p join public.variants v on v.product_id = p.id where v.ean = $1`,
      [PLAID_EAN],
    )
  ).rows[0];
  const source = async (slug: string) => (await pg.query<{ id: string }>(`select id from public.sources where slug = $1`, [slug])).rows[0]?.id;
  const testmarket = await source('testmarket');
  const testbutiken = await source('testbutiken');
  if (!plaid || !testmarket || !testbutiken) {
    report(false, 'fältkällor: testdatan finns (Testbutiken v3 och Testmärket v1/v2)');
    return;
  }

  // --- Behörighet -------------------------------------------------------------
  const anon = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const guest = await testGuest();
  const anonLock = await anon.rpc('field_lock', { p_product: plaid.id, p_field: 'name', p_value: 'x', p_reason: 'x' });
  const guestLock = await guest.client.rpc('field_lock', { p_product: plaid.id, p_field: 'name', p_value: 'x', p_reason: 'x' });
  const guestUnlink = await guest.client.rpc('model_unlink', { p_product: plaid.id });
  const guestRead = await guest.client.from('product_field_sources').select('id').limit(1);
  const anonRead = await anon.from('product_field_sources').select('id').limit(1);
  report(
    !!anonLock.error && guestLock.error?.code === '42501' && guestUnlink.error?.code === '42501' &&
      (guestRead.data ?? []).length === 0 && (anonRead.data ?? []).length === 0,
    'anon och vanliga användare kan inte låsa, ta bort ur modell eller läsa fältkällorna',
    `${anonLock.error?.code}, ${guestLock.error?.code}`,
  );

  const apply = async (sourceId: string, fields: Record<string, unknown>) => {
    const run = (await pg.query<{ id: string }>(`insert into public.import_runs (source_id) values ($1) returning id`, [sourceId])).rows[0].id;
    await pg.query(`select public.import_apply($1, $2::jsonb)`, [run, JSON.stringify([row(fields)])]);
  };
  const value = async (column: string) =>
    (await pg.query(`select ${column}::text as v from public.products where id = $1`, [plaid.id])).rows[0].v as string | null;

  await pg.query('begin');
  try {
    // Lås: värdet sätts, och en inläsning från ägaren ändrar det inte men loggas.
    await pg.query(`select public.field_lock($1, 'description', to_jsonb($2::text), 'Kontroll')`, [plaid.id, 'Kroonas rättade text']);
    await apply(testmarket, {
      seller_item_id: 'TM-1001', group_id: 'TM-1001', gtin: PLAID_EAN, name: 'Plaid Ullmix', brand: 'Testmärket',
      description: 'Ägarens nya text', category_id: plaid.category_id, sustainability_score: '4.2',
    });
    const locked = await value('description');
    const deviation = await one(
      `select count(*) from public.field_lock_deviations where product_id = $1 and field = 'description' and source_id = $2
         and source_value = to_jsonb('Ägarens nya text'::text)`,
      [plaid.id, testmarket],
    );
    const report1 = await one(`select count(*) from public.field_lock_report where field = 'description' and source = 'testmarket'`);
    report(
      locked === 'Kroonas rättade text' && deviation === 1 && report1 >= 1,
      'ett låst fält ändras inte av en inläsning, och avvikelsen loggas',
      locked ?? '',
    );

    // Upplåsning: rangordningens värde (ägarens senaste) gäller igen.
    await pg.query(`select public.field_unlock($1, 'description')`, [plaid.id]);
    const unlocked = await value('description');
    report(unlocked === 'Ägarens nya text', 'upplåsning ger tillbaka rangordningens värde', unlocked ?? '');

    // En återförsäljare med ett hållbarhetsindex i filen: sparas inte, ändrar inget.
    await apply(testbutiken, {
      seller_item_id: 'TB-9001', group_id: 'TB-9001', gtin: PLAID_EAN, name: 'Plaid Test', brand: 'Testmärket',
      description: 'Återförsäljarens beskrivning av plaiden (testdata)', material: 'Bomull', category_id: plaid.category_id,
      sustainability_score: '1.0',
    });
    const score = await value('sustainability_score');
    const retailerScore = await one(
      `select count(*) from public.product_field_sources where product_id = $1 and field = 'sustainability_score' and kind = 'retailer'`,
      [plaid.id],
    );
    report(score === '4.2' && retailerScore === 0, 'en återförsäljare kan aldrig sätta hållbarhetsindex', `index ${score}`);

    // Regel 6: en kandidat som bara säljs av en dold säljare föreslås inte. Testbutikens
    // "Bäddsoffa Los Angeles 3-sits" har samma namn men säljs bara av den dolda butiken.
    const hiddenOnly = (
      await pg.query<{ id: string; category_id: string }>(
        `select p.id, p.category_id from public.products p join public.product_sources ps on ps.product_id = p.id
         where ps.source_id = $1 and ps.source_group_id = 'TB-8001'`,
        [testbutiken],
      )
    ).rows[0];
    await apply(testmarket, {
      seller_item_id: 'TM-KONTROLL', group_id: 'TM-KONTROLL', name: 'Bäddsoffa Los Angeles 3-sits', brand: 'AC Design Furniture',
      category_id: hiddenOnly.category_id, color: 'Grå', price_minor: 569900,
    });
    const suggestion = (
      await pg.query<{ candidate_id: string }>(
        `select candidate_id from public.match_suggestions where source_id = $1 and source_group_id = 'TM-KONTROLL'`,
        [testmarket],
      )
    ).rows[0];
    report(
      !!suggestion && suggestion.candidate_id !== hiddenOnly.id,
      'regel 6 föreslår inte en kandidat som bara säljs av en dold säljare',
      suggestion ? 'förslaget pekar på en synlig produkt' : 'inget förslag',
    );

    // model_unlink: en modell med två produkter försvinner, en med fler blir kvar.
    const pair = (
      await pg.query<{ model_id: string; ids: string[] }>(
        `select model_id, array_agg(id) as ids from public.products where model_id is not null group by model_id having count(*) = 2 limit 1`,
      )
    ).rows[0];
    const trio = (
      await pg.query<{ model_id: string; ids: string[] }>(
        `select model_id, array_agg(id) as ids from public.products where model_id is not null group by model_id having count(*) >= 3 limit 1`,
      )
    ).rows[0];
    await pg.query(`select public.model_unlink($1)`, [pair.ids[0]]);
    await pg.query(`select public.model_unlink($1)`, [trio.ids[0]]);
    const pairGone = await one(`select count(*) from public.product_models where id = $1`, [pair.model_id]);
    const pairLeft = await one(`select count(*) from public.products where id = any($1) and model_id is not null`, [pair.ids]);
    const trioLeft = await one(`select count(*) from public.products where model_id = $1`, [trio.model_id]);
    report(
      pairGone === 0 && pairLeft === 0 && trioLeft === trio.ids.length - 1,
      'model_unlink tar bort produkten ur modellen (och modellen när bara en blir kvar)',
    );
  } finally {
    await pg.query('rollback');
  }
}
