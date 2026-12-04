/// <reference types="node" />
// Kontroller av matchningskön (brief 99), körs av db:verify. Besluten prövas
// på Testbutikens förslag (v3) i en transaktion som rullas tillbaka, så att
// testdatan står kvar till nästa körning. Behörigheten prövas som anon och
// som den återanvända testgästen (vanlig användare).
import { queries } from './lib/app-queries';
import { createClient } from '@supabase/supabase-js';
import type { Client } from 'pg';
import { env } from './lib/env';
import { testGuest } from './lib/test-guest';

type Report = (ok: boolean, label: string, detail?: string) => void;

type Suggestion = { id: string; product_id: string; candidate_id: string; source_id: string; source_group_id: string };

export async function checkMatchQueue(pg: Client, report: Report) {
  const one = async (sql: string, params: unknown[] = []) => Number(Object.values((await pg.query(sql, params)).rows[0] ?? { n: 0 })[0]);
  const suggestion = async (kind: string) =>
    (
      await pg.query<Suggestion>(
        `select m.id, m.product_id, m.candidate_id, m.source_id, m.source_group_id from public.match_suggestions m
         join public.sources s on s.id = m.source_id and s.slug = 'testbutiken'
         where m.kind = $1 and m.product_id is not null order by m.created_at limit 1`,
        [kind],
      )
    ).rows[0];
  const same = await suggestion('same_product');
  const model = await suggestion('same_model');
  if (!same || !model) {
    report(false, 'matchningskön: Testbutikens förslag finns (kör feed:import med testbutiken-v3.csv)');
    return;
  }

  // --- Behörighet -------------------------------------------------------------
  const anon = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonMerge = await anon.rpc('match_merge', { p_suggestion: same.id });
  const guest = await testGuest();
  const guestMerge = await guest.client.rpc('match_merge', { p_suggestion: same.id });
  const guestSplit = await guest.client.rpc('match_split', { p_product: same.candidate_id });
  const guestRead = await guest.client.from('match_suggestions').select('id');
  report(
    !!anonMerge.error && guestMerge.error?.code === '42501' && guestSplit.error?.code === '42501' && (guestRead.data ?? []).length === 0,
    'anon och vanliga användare kan inte besluta i eller läsa matchningskön',
    `${anonMerge.error?.code}, ${guestMerge.error?.code}`,
  );

  // --- Besluten, i en transaktion som rullas tillbaka ----------------------------
  const keep = same.candidate_id;
  const gone = same.product_id;
  const counts = async (id: string) => ({
    offers: await one(`select count(*) from public.offers where product_id = $1`, [id]),
    variants: await one(`select count(*) from public.variants where product_id = $1`, [id]),
    images: await one(`select count(*) from public.product_images where product_id = $1`, [id]),
    sources: await one(`select count(*) from public.product_sources where product_id = $1`, [id]),
  });
  await pg.query('begin');
  try {
    // Användardata på den nya produkten: sparad av testgästen och i en samling.
    const collection = (await pg.query<{ id: string }>(`select id from public.collections where visibility = 'public' limit 1`)).rows[0].id;
    await pg.query(`insert into public.saved_products (user_id, product_id) values ($1, $2) on conflict do nothing`, [guest.id, gone]);
    await pg.query(`insert into public.collection_items (collection_id, product_id) values ($1, $2) on conflict do nothing`, [collection, gone]);
    const goneSlug = (await pg.query<{ slug: string }>(`select slug from public.products where id = $1`, [gone])).rows[0].slug;
    const goneFields = await one(`select count(*) from public.product_field_sources where product_id = $1`, [gone]);
    const beforeGone = await counts(gone);
    const beforeKeep = await counts(keep);

    await pg.query(`select public.match_merge($1)`, [same.id]);
    const fieldsMoved = await one(`select count(*) from public.product_field_sources where product_id = $1`, [gone]);
    const afterGone = await counts(gone);
    const afterKeep = await counts(keep);
    const merged = (await pg.query<{ status: string; merged_into_id: string }>(`select status, merged_into_id from public.products where id = $1`, [gone])).rows[0];
    const redirect = await one(`select count(*) from public.product_slug_redirects where old_slug = $1 and product_id = $2`, [goneSlug, keep]);
    const userData = await one(
      `select (select count(*) from public.saved_products where user_id = $1 and product_id = $2)
            + (select count(*) from public.collection_items where collection_id = $3 and product_id = $2)`,
      [guest.id, keep, collection],
    );
    report(
      afterGone.offers === 0 &&
        afterGone.variants === 0 &&
        afterGone.sources === 0 &&
        afterKeep.offers === beforeKeep.offers + beforeGone.offers &&
        afterKeep.images > beforeKeep.images - 1 &&
        merged.status === 'merged' &&
        merged.merged_into_id === keep &&
        redirect === 1 &&
        userData === 2 &&
        goneFields > 0 &&
        fieldsMoved === 0,
      'match_merge flyttar erbjudanden, varianter, bilder, källor, fältkällor och användardata, och den gamla slugen leder vidare',
      `erbjudanden ${beforeKeep.offers}+${beforeGone.offers} → ${afterKeep.offers}, bilder ${beforeKeep.images} → ${afterKeep.images}`,
    );

    await pg.query(`select public.match_split($1)`, [keep]);
    const splitGone = await counts(gone);
    const splitKeep = await counts(keep);
    const restored = (await pg.query<{ status: string }>(`select status from public.products where id = $1`, [gone])).rows[0];
    const redirectLeft = await one(`select count(*) from public.product_slug_redirects where old_slug = $1`, [goneSlug]);
    const userBack = await one(
      `select (select count(*) from public.saved_products where user_id = $1 and product_id = $2)
            + (select count(*) from public.collection_items where collection_id = $3 and product_id = $2)`,
      [guest.id, gone, collection],
    );
    const splitStatus = (await pg.query<{ status: string }>(`select status from public.match_suggestions where id = $1`, [same.id])).rows[0].status;
    report(
      restored.status === 'active' &&
        JSON.stringify(splitGone) === JSON.stringify(beforeGone) &&
        JSON.stringify(splitKeep) === JSON.stringify(beforeKeep) &&
        redirectLeft === 0 &&
        userBack === 2 &&
        splitStatus === 'split' &&
        (await one(`select count(*) from public.product_field_sources where product_id = $1`, [gone])) === goneFields,
      'match_split återställer båda produkterna, fältkällorna, användardatan och slugen',
      `${JSON.stringify(splitGone)} / ${JSON.stringify(beforeGone)}`,
    );

    await pg.query(`select public.match_link_model($1)`, [model.id]);
    const models = await one(
      `select count(distinct model_id) from public.products where id in ($1, $2) and model_id is not null`,
      [model.product_id, model.candidate_id],
    );
    const linked = await one(`select count(*) from public.products where id in ($1, $2) and model_id is not null`, [model.product_id, model.candidate_id]);
    report(models === 1 && linked === 2, 'match_link_model kopplar produkterna till samma modell');

    // Avvisa, låt produkten försvinna och komma tillbaka vid nästa inläsning:
    // samma kandidat föreslås inte igen för raden.
    await pg.query(`update public.match_suggestions set status = 'open' where id = $1`, [same.id]);
    await pg.query(`select public.match_reject($1)`, [same.id]);
    const row = (
      await pg.query<{ name: string; brand: string; category_id: string; price: number; color: string | null }>(
        `select p.name, b.name as brand, p.category_id, (select min(price_minor) from public.offers o where o.product_id = p.id) as price,
                (select v.color from public.variants v where v.product_id = p.id limit 1) as color
         from public.products p join public.brands b on b.id = p.brand_id where p.id = $1`,
        [gone],
      )
    ).rows[0];
    await pg.query(`delete from public.products where id = $1`, [gone]);
    const run = (await pg.query<{ id: string }>(`insert into public.import_runs (source_id) values ($1) returning id`, [same.source_id])).rows[0].id;
    await pg.query(`select public.import_apply($1, $2::jsonb)`, [
      run,
      JSON.stringify([
        {
          seller_item_id: same.source_group_id,
          group_id: same.source_group_id,
          gtin: '',
          mpn: '',
          name: row.name,
          brand: row.brand,
          brand_slug: 'ac-design-furniture',
          slug_base: 'kontroll-matchning',
          description: '',
          material: '',
          category_id: row.category_id,
          price_minor: row.price,
          original_price_minor: '',
          currency: 'SEK',
          shipping: '',
          url: 'https://testbutiken.example/kontroll',
          merchant_url: '',
          color: row.color ?? '',
          size: '',
          images: [],
        },
      ]),
    ]);
    const recreated = await one(
      `select count(*) from public.product_sources where source_id = $1 and source_group_id = $2`,
      [same.source_id, same.source_group_id],
    );
    const again = await one(
      `select count(*) from public.match_suggestions where candidate_id = $1 and source_id = $2 and source_group_id = $3 and status = 'open'`,
      [keep, same.source_id, same.source_group_id],
    );
    const kept = await one(`select count(*) from public.match_suggestions where id = $1 and status = 'rejected'`, [same.id]);
    report(
      recreated === 1 && again === 0 && kept === 1,
      'match_reject: samma förslag kommer inte tillbaka när raden läses in igen',
    );
  } finally {
    await pg.query('rollback');
  }

  // Appen: en sammanslagen produkts slug leder vidare (samma omdirigering som
  // match_merge skriver). Prövas med en tillfällig omdirigering.
  const target = (await pg.query<{ slug: string }>(`select slug from public.products where id = $1`, [keep])).rows[0].slug;
  const temp = 'kontroll-sammanslagen-produkt';
  await pg.query(`insert into public.product_slug_redirects (old_slug, product_id) values ($1, $2) on conflict (old_slug) do update set product_id = excluded.product_id`, [temp, keep]);
  try {
    const set = await queries.fetchProducts({ slugs: [temp] });
    report(
      set.products[0]?.id === target && set.redirects?.[temp] === target,
      'appen: en sammanslagen produkts slug visar produkten den slogs ihop med',
      set.products[0]?.id ?? 'ingen',
    );
  } finally {
    await pg.query(`delete from public.product_slug_redirects where old_slug = $1`, [temp]);
  }
}
