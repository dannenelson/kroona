/// <reference types="node" />
// Kontroller för varumärkessidorna (brief 112), körs av db:verify. Varje aktivt
// varumärke med minst en synlig produkt har en sida (ägarens profil eller
// varumärkets egen), uppslaget som appen gör det (som anon). Varumärken utan
// ägare: sidan har inga Om-texter, Hållbarhet saknar index, Säljs hos har minst
// en butik, och Följer-flödet ger varumärkets produkter för dess slug.
import { queries } from './lib/app-queries';
import type { Client } from 'pg';
import { getBrandOrRetailerPage, getBrandPage } from '../lib/brandPages';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchBrands } = require('../lib/db/brands') as typeof import('../lib/db/brands');

type Report = (ok: boolean, label: string, detail?: string) => void;

export async function checkBrandPages(pg: Client, report: Report) {
  const [retailers, brands] = await Promise.all([queries.fetchRetailers(), fetchBrands()]);
  const withProducts = (
    await pg.query<{ name: string; slug: string; owned: boolean; total: string }>(
      `select b.name, b.slug, b.owner_organization_id is not null owned,
              (public.list_products(jsonb_build_object('brand', b.name, 'limit', 0))->>'total') total
       from public.brands b where b.status = 'active' order by b.name`,
    )
  ).rows.filter((b) => Number(b.total) > 0);

  const missing = withProducts.filter((b) => !getBrandPage(b.name, retailers, brands)).map((b) => b.name);
  report(missing.length === 0, `alla ${withProducts.length} varumärken med synliga produkter har en sida (från märket på Produktdetalj)`, missing.join(', '));

  const unowned = withProducts.filter((b) => !b.owned);
  const unreachable = unowned.filter((b) => {
    const page = getBrandOrRetailerPage(b.slug, retailers, brands);
    return !page || !page.unowned || page.brandName !== b.name;
  });
  report(
    unowned.length > 0 && unreachable.length === 0,
    `${unowned.length} varumärken utan ägare öppnas med sin slug (/partner/<slug>)`,
    unreachable.map((b) => b.slug).join(', '),
  );

  const owned = withProducts.filter((b) => b.owned);
  const ownedWrong = owned.filter((b) => getBrandPage(b.name, retailers, brands)?.unowned !== undefined);
  report(ownedWrong.length === 0, `${owned.length} varumärken med ägare öppnar ägarens profil som förut`, ownedWrong.map((b) => b.name).join(', '));

  // Säljs hos gäller alla varumärken (Daniel 2026-12-07): ett varumärke med ägare
  // som också säljs av andra (begagnat) visar dem, men aldrig sig självt.
  const ownedSellers: string[] = [];
  for (const b of owned) {
    const page = getBrandPage(b.name, retailers, brands)!;
    const f = (await pg.query<{ f: { lists: { retailers?: { value: string }[] } } }>('select public.product_facets($1) f', [{ brand: b.name }])).rows[0].f;
    const others = (f.lists.retailers ?? []).filter((v) => v.value !== page.id && retailers.some((r) => r.id === v.value));
    if (others.length) ownedSellers.push(`${b.name}: ${others.map((o) => o.value).join(', ')}`);
  }
  report(ownedSellers.length > 0, 'varumärken med ägare: Säljs hos visar andra säljare (utan varumärket självt)', ownedSellers.join('; '));

  const sample = unowned[0];
  if (sample) {
    const page = getBrandOrRetailerPage(sample.slug, retailers, brands)!;
    report(
      page.description === '' && page.sustainabilityIndex === undefined && !page.certifications && !page.logoUrl,
      `${sample.name}: inget Om, ingen logotyp, inga certifikat, Hållbarhet "Ej redovisat"`,
    );
    const facets = (await pg.query<{ f: { lists: { retailers?: { value: string }[] } } }>('select public.product_facets($1) f', [{ brand: sample.name }]))
      .rows[0].f;
    const sellers = (facets.lists.retailers ?? []).filter((v) => retailers.some((r) => r.id === v.value));
    report(sellers.length > 0, `${sample.name}: Säljs hos har minst en butik med sida`, sellers.map((s) => s.value).join(', '));
    const feed = Number((await pg.query<{ n: string }>('select count(*) n from private.feed_source($1)', [sample.slug])).rows[0].n);
    report(feed === Number(sample.total), `${sample.name}: Följer-flödet ger varumärkets produkter för sluggen`, `${feed} av ${sample.total}`);
  }

  // Filippa K (brief 117, del 2): Säljs hos som sidan räknar den, med samma urval
  // som appen ({ brand: brandName }) och som anon. Begagnat räknas (Återbruket, Budrummet).
  const fk = getBrandOrRetailerPage('brand-filippa-k', retailers, brands);
  if (fk) {
    await pg.query('begin');
    await pg.query('set local role anon');
    const f = (await pg.query<{ f: { lists: { retailers?: { value: string }[] } } }>('select public.product_facets($1) f', [{ brand: fk.brandName, state: {} }]))
      .rows[0].f;
    await pg.query('rollback');
    const sellers = (f.lists.retailers ?? [])
      .filter((v) => v.value !== fk.id)
      .flatMap((v) => retailers.filter((r) => r.id === v.value).map((r) => r.name));
    report(
      sellers.includes('Återbruket') && sellers.includes('Budrummet'),
      'Filippa K: Säljs hos visar Återbruket och Budrummet (sidans urval, som anon)',
      sellers.join(', '),
    );
  }
}
