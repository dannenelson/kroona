/// <reference types="node" />
// Kontroller för Sparat (brief 127), körs av db:verify: följda butiker syns
// under Butiker, senast följd först, ett företag en gång; och "Mer som" ger
// produkter i samma kategorier eller från samma varumärken, utan de egna.
import { queries } from './lib/app-queries';
import type { Client } from 'pg';
import { groupFollows } from '../lib/following';
import type { ListPage } from '../lib/db/list';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchBrands } = require('../lib/db/brands') as typeof import('../lib/db/brands');

type Report = (ok: boolean, label: string, detail?: string) => void;

export async function checkFollowing(pg: Client, report: Report) {
  const [retailers, brands, collections, areas, people] = await Promise.all([
    queries.fetchRetailers(),
    fetchBrands(),
    queries.fetchCollections(),
    queries.fetchAreas(),
    queries.fetchPeople(),
  ]);
  const catalog = { retailers, brands, collections: collections.all, areas, people };
  const stores = retailers.filter((r) => r.retailerType !== 'brand').map((r) => r.id);
  const unowned = brands.find((b) => !b.owned)!.slug;
  // Ett varumärke som har en varumärkessamling: följt med båda nycklarna ska det visas en gång.
  const rule = collections.all.find((c) => c.filter.type === 'brand')!;
  const ruleBrand = retailers.find((r) => rule.filter.type === 'brand' && r.brandName === rule.filter.value)!.id;
  const g = groupFollows([...stores, rule.id, unowned, ruleBrand], people.map((p) => p.id), catalog);
  report(
    stores.length > 0 && g.stores.map((c) => c.page.id).join() === [...stores].reverse().join(),
    'följda butiker och andrahand syns under Butiker, senast följd först',
    g.stores.map((c) => c.page.name).join(', '),
  );
  report(
    g.brands.map((c) => c.page.id).join() === [ruleBrand, unowned].join() && g.brands[0].keys.length === 2,
    'följda varumärken syns under Varumärken, ett företag en gång',
    g.brands.map((c) => c.page.name).join(', '),
  );

  const like = ['ljusverket-brass-pendant-set', 'nordform-white-armchair'];
  await pg.query('begin');
  await pg.query('set local role anon');
  const list = async (params: Record<string, unknown>) =>
    (await pg.query<{ l: ListPage }>('select public.list_products($1) l', [params])).rows[0].l;
  const page = await list({ like_products: like, limit: 100 });
  const none = await list({ like_products: [] });
  await pg.query('rollback');
  // Facit direkt ur tabellerna: samma kategori (eller under den) eller samma varumärke.
  const expected = (
    await pg.query<{ slug: string }>(
      `select pl.slug from private.product_list pl
       where pl.slug <> all ($1) and exists (
         select 1 from public.products b where b.slug = any ($1)
           and (pl.brand_id = b.brand_id or b.category_id = any (pl.category_path)))`,
      [like],
    )
  ).rows.map((r) => r.slug);
  report(
    page.total > 0 && page.total === expected.length && page.items.every((i) => expected.includes(i.id)),
    '"Mer som": samma kategorier eller varumärken, utan samlingens egna produkter (som anon)',
    `${page.total} av ${expected.length}`,
  );
  report(none.total === 0, '"Mer som" utan produkter ger en tom lista', `${none.total}`);
}
