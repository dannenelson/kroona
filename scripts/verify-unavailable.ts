/// <reference types="node" />
// Kontroller för produkter som inte längre säljs (brief 111), körs av db:verify.
// Synlighetsregeln: en produkt utan aktivt erbjudande syns i egna listor
// (appens uppslag via slug ger den, markerad) men aldrig i katalogen
// (listmotorn). Prövas på riktiga produkter med bara utgångna erbjudanden och
// på en produkt som görs utgången i en transaktion som rullas tillbaka.
// Telefonens filter: utan erbjudandefilter syns den, med pris, skick, butik,
// i lager eller nedsatt valt döljs den.
import { queries } from './lib/app-queries';
import type { Client } from 'pg';
import type { Product } from '../types/product';
import { applyFilters, EMPTY_FILTER_STATE, type ProductFilterState } from '../lib/productFilters';

type Report = (ok: boolean, label: string, detail?: string) => void;

/** Finns sluggen i listmotorn (hela katalogen, sökt på sluggen som "liknande"-uteslutning inte rör)? */
async function inCatalog(pg: Client, slug: string): Promise<boolean> {
  const r = await pg.query<{ n: string }>('select count(*) n from private.product_list where slug = $1', [slug]);
  return Number(r.rows[0].n) > 0;
}

export async function checkUnavailable(pg: Client, report: Report) {
  // Riktiga produkter: aktiva, utan aktivt erbjudande, men med ett synligt (utgånget) erbjudande.
  const live = (
    await pg.query<{ slug: string }>(
      `select p.slug from public.products p
       where p.status = 'active'
         and not exists (select 1 from public.offers o where o.product_id = p.id and o.status = 'active')
         and exists (
           select 1 from public.offers o join public.organizations s on s.id = o.seller_organization_id
           where o.product_id = p.id and o.status = 'expired' and s.status = 'active')
       order by p.slug limit 5`,
    )
  ).rows.map((r) => r.slug);

  if (live.length === 0) {
    report(true, 'inga riktiga produkter utan aktivt erbjudande just nu (prövas i transaktionen nedan)');
  } else {
    const fetched = await queries.fetchProducts({ slugs: live });
    const got = new Map(fetched.products.map((p) => [p.id, p]));
    const missing = live.filter((s) => !got.has(s));
    report(missing.length === 0, `egen lista: ${live.length} produkter utan aktivt erbjudande hämtas via slug`, missing.join(', '));
    const unmarked = live.filter((s) => got.has(s) && !got.get(s)!.unavailable);
    report(unmarked.length === 0, 'egen lista: de är markerade som "säljs inte längre"', unmarked.join(', '));
    const leaked: string[] = [];
    for (const s of live) if (await inCatalog(pg, s)) leaked.push(s);
    report(leaked.length === 0, 'katalogen: ingen av dem finns i listmotorn', leaked.join(', '));
    const slugsWithActive = new Set(fetched.offers.map((o) => o.productId));
    report(live.every((s) => !slugsWithActive.has(s)), 'egen lista: inga aktiva erbjudanden följer med (utgångna visas aldrig)');
  }

  // En produkt i katalogen görs utgången (rullas tillbaka): synlig som anon, borta ur listmotorn.
  await pg.query('begin');
  try {
    const target = (
      await pg.query<{ id: string; slug: string; category: string }>(
        `select p.id, p.slug, c.slug category from private.product_list pl
         join public.products p on p.slug = pl.slug join public.categories c on c.id = p.category_id
         order by p.slug limit 1`,
      )
    ).rows[0];
    if (!target) {
      report(false, 'transaktionen: det finns en produkt i listmotorn att pröva på');
    } else {
      await pg.query(`update public.offers set status = 'expired' where product_id = $1 and status = 'active'`, [target.id]);
      await pg.query('select public.refresh_product_list()');
      await pg.query('set local role anon');
      const seen = (
        await pg.query<{ n: string; active: string }>(
          `select (select count(*) from public.products where id = $1) n,
                  (select count(*) from public.offers where product_id = $1 and status = 'active') active`,
          [target.id],
        )
      ).rows[0];
      report(Number(seen.n) === 1 && Number(seen.active) === 0, `transaktionen: utgången produkt (${target.slug}) syns fortfarande för appen, utan aktivt erbjudande`);
      const list = (
        await pg.query<{ l: { items: { id: string }[]; total: number } }>('select public.list_products($1) l', [
          { category: target.category, limit: 100 },
        ])
      ).rows[0].l;
      report(!list.items.some((i) => i.id === target.slug), 'transaktionen: den finns inte i kategorins lista i listmotorn');
      const search = (
        await pg.query<{ l: { items: { id: string }[] } }>('select public.list_products($1) l', [{ similar_to: target.slug, limit: 50 }])
      ).rows[0].l;
      report(!search.items.some((i) => i.id === target.slug), 'transaktionen: inte heller som liknande');
      await pg.query('reset role');
      report(!(await inCatalog(pg, target.slug)), 'transaktionen: borta ur listmotorns vy efter uppdateringen');
    }
  } finally {
    await pg.query('rollback');
  }

  // Telefonens filter i egna listor.
  const unavailable = { id: 'x-utgangen', price: 0, unavailable: true } as Product;
  const shown = (state: Partial<ProductFilterState>) =>
    applyFilters([unavailable], { ...EMPTY_FILTER_STATE, ...state }, []).length === 1;
  report(shown({}), 'egen lista utan filter: produkten som inte säljs syns (räknas i "N produkter")');
  const hiddenBy: [string, Partial<ProductFilterState>][] = [
    ['pris', { priceMin: 100 }],
    ['skick', { condition: 'new' }],
    ['butik', { retailers: ['nagon'] }],
    ['i lager', { inStock: true }],
    ['nedsatt', { onSale: true }],
  ];
  const wrong = hiddenBy.filter(([, s]) => shown(s)).map(([l]) => l);
  report(wrong.length === 0, 'egen lista: pris, skick, butik, i lager och nedsatt döljer den', wrong.join(', '));
}
