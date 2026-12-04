/// <reference types="node" />
// Kontroller av Hem- och Följer-funktionerna (brief 96), körs av db:verify.
// Allt som anon, via samma RPC som appen. Facit är den gamla logiken i
// telefonen (scripts/lib/legacy.ts) på hela katalogen från lib/db/queries.
import { queries } from './lib/app-queries';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Client } from 'pg';
import { env } from './lib/env';
import type { ListPage } from '../lib/db/list';
import type { Summary, SignalSummary, TopSignal } from '../lib/db/home';
import type { Product } from '../types/product';
import type { MixSignal } from '../lib/personalizationSignals';
import { signalKey } from '../lib/personalizationSignals';
import { BASE_FILTER_OPTIONS, type ProductFilter } from '../lib/productFilters';
import {
  buildFollowFeed,
  filterProducts,
  getCollectionNewCount,
  getCollectionProducts,
  getProductsForArea,
  type FeedCatalog,
} from './lib/legacy';

type Report = (ok: boolean, label: string, detail?: string) => void;

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const PAGE = 24;

async function rpc<T>(client: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Följer-pillen som follow_feed tar den. */
function feedFilter(filter: ProductFilter) {
  if (filter.kind === 'category') return { kind: 'category', category: filter.category };
  if (filter.kind === 'area') return { kind: 'area', area: filter.areaId };
  return { kind: filter.kind };
}

export async function checkHomeAndFeed(pg: Client, report: Report) {
  const anon = createClient(env.url, env.anonKey, noSession);
  const [set, collections, areas, retailers] = await Promise.all([
    queries.fetchProducts({}),
    queries.fetchCollections(),
    queries.fetchAreas(),
    queries.fetchRetailers(),
  ]);
  // Bara produkter med ett aktivt erbjudande (de som försvunnit ur en källas
  // fil har bara utgångna och visas inte i listorna).
  const activeIn = (s: { products: Product[]; offers: { productId: string }[] }) =>
    s.products.filter((p) => s.offers.some((o) => o.productId === p.id));
  const products = activeIn(set);
  // Korten och sammanfattningarna visar tumnageln (brief 97), originalet om den saknas.
  const firstImages = (list: readonly Product[], n = 4) => list.slice(0, n).map((p) => p.thumbUrl ?? p.imageUrl);

  // --- Samlingarnas och områdenas antal och omslag ------------------------------
  const cs = await rpc<({ id: string } & Summary)[]>(anon, 'collection_summaries');
  const byId = new Map(cs.map((c) => [c.id, c]));
  const wrongCollections = collections.all.filter((c) => {
    const want = getCollectionProducts(c, products);
    const got = byId.get(c.id);
    return (
      !got ||
      got.count !== want.length ||
      !same(got.images, firstImages(want)) ||
      got.newCount !== getCollectionNewCount(c, products)
    );
  });
  report(
    wrongCollections.length === 0,
    'collection_summaries: samma antal, bilder och nyheter som förut (alla publika samlingar)',
    wrongCollections.length ? wrongCollections.map((c) => c.id).join(', ') : `${collections.all.length} samlingar`,
  );

  // Områdena räknas som Områdesdetalj (områdets kategorier i databasen, brief
  // 95). Den gamla räkningen på Hem (typerna i telefonen) tog även med t.ex.
  // fåtöljer i "stol" och visade fler än Områdesdetalj; skillnaden skrivs ut.
  const as = await rpc<({ id: string } & Summary)[]>(anon, 'area_summaries');
  const areaById = new Map(as.map((a) => [a.id, a]));
  const wrongAreas: string[] = [];
  const changed: string[] = [];
  for (const a of areas) {
    const want = activeIn(await queries.fetchProducts({ area: a.id }));
    const got = areaById.get(a.id);
    if (!got || got.count !== want.length || !same(got.images, firstImages(want))) wrongAreas.push(a.id);
    const old = getProductsForArea(a, products).length;
    if (old !== want.length) changed.push(`${a.name} ${old} → ${want.length}`);
  }
  report(
    wrongAreas.length === 0,
    'area_summaries: samma antal och bilder som Områdesdetalj (alla områden)',
    wrongAreas.length ? wrongAreas.join(', ') : `${areas.length} områden${changed.length ? `; ändrat mot Hem förut: ${changed.join(', ')}` : ''}`,
  );

  // --- Signaler (mixarna, "Kanske intressant för dig", Veckans mix) -------------
  const signals: MixSignal[] = [
    ...[...new Set(products.map((p) => p.brand))].map((value) => ({ type: 'brand' as const, value })),
    ...[...new Set(products.flatMap((p) => (p.style ? [p.style] : [])))].map((value) => ({ type: 'style' as const, value })),
  ];
  const matches = (s: MixSignal) => products.filter((p) => (s.type === 'brand' ? p.brand === s.value : p.style === s.value));
  const ss = await rpc<SignalSummary[]>(anon, 'signal_summaries', { signals, items: 10 });
  const wrongSignals = signals.filter((s, i) => {
    const want = matches(s);
    const got = ss[i];
    return !got || got.count !== want.length || !same(got.items.map((p) => p.id), want.slice(0, 10).map((p) => p.id));
  });
  report(
    wrongSignals.length === 0,
    'signal_summaries: samma antal och kort som förut (alla varumärken och stilar)',
    wrongSignals.length ? wrongSignals.map(signalKey).join(', ') : `${signals.length} signaler`,
  );

  // Veckans mix: alla varumärken/stilar utom kända, minst 3, flest först (stabilt), topp 4.
  const known: MixSignal[] = signals.slice(0, 3);
  const knownKeys = new Set(known.map(signalKey));
  const weeklyWant = signals
    .filter((s) => !knownKeys.has(signalKey(s)))
    .map((s) => ({ s, n: matches(s).length }))
    .filter((x) => x.n >= 3)
    .sort((a, b) => b.n - a.n)
    .slice(0, 4);
  const top = await rpc<TopSignal[]>(anon, 'top_signals', { exclude: known, lim: 4, min_count: 3 });
  report(
    same(top.map(signalKey), weeklyWant.map((x) => signalKey(x.s))) &&
      top.every((t, i) => t.count === weeklyWant[i].n && same(t.images, firstImages(matches(weeklyWant[i].s)))),
    'top_signals: samma Veckans mix som förut',
    top.map((t) => `${t.value} ${t.count}`).join(', '),
  );

  // Varumärken i följda stilar (useDiscoverBrandTiles).
  const styles = ['Skandinavisk', 'Urban'];
  const excluded = ['Filippa K'];
  const tiles = new Map<string, number>();
  for (const p of products) {
    if (!styles.includes(p.style) || excluded.includes(p.brand)) continue;
    tiles.set(p.brand, (tiles.get(p.brand) ?? 0) + 1);
  }
  const tilesWant = [...tiles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const tilesGot = await rpc<{ brand: string; count: number }[]>(anon, 'style_brands', {
    styles,
    exclude_brands: excluded,
    lim: 6,
  });
  report(
    same(tilesGot.map((t) => `${t.brand}:${t.count}`), tilesWant.map(([b, n]) => `${b}:${n}`)),
    'style_brands: samma varumärken i följd stil som förut',
  );

  // --- Följer-flödet ----------------------------------------------------------------
  const catalog: FeedCatalog = {
    products,
    offers: set.offers,
    retailers,
    areas,
    allCollections: collections.all,
    peopleCollections: collections.peopleCollections,
  };
  const kroona = collections.collections.filter((c) => c.curator.kind === 'kroona').map((c) => c.id);
  const person = collections.peopleCollections[0]?.curator.id;
  const cases: { label: string; keys: string[]; people: string[]; seed: number; filter: ProductFilter }[] = [
    { label: 'bara samlingar och en person', keys: kroona.slice(0, 2), people: person ? [person] : [], seed: 12345, filter: { kind: 'all' } },
    { label: 'en butik och ett område', keys: ['homeroom', 'area-hemmakontor'], people: [], seed: 987654321, filter: { kind: 'all' } },
    { label: 'ingenting följt', keys: [], people: [], seed: 42, filter: { kind: 'all' } },
    { label: 'pillen Hem & inredning', keys: kroona.slice(0, 2), people: [], seed: 7, filter: BASE_FILTER_OPTIONS[2].filter },
  ];
  for (const c of cases) {
    const full = buildFollowFeed({ followedKeys: c.keys, followedPeopleIds: c.people }, c.seed, catalog, Number.MAX_SAFE_INTEGER);
    const want = filterProducts(full, c.filter, areas, set.offers);
    const got = await rpc<ListPage>(anon, 'follow_feed', {
      params: { keys: c.keys, people: c.people, seed: c.seed, filter: feedFilter(c.filter), offset: 0, limit: PAGE },
    });
    const next = await rpc<ListPage>(anon, 'follow_feed', {
      params: { keys: c.keys, people: c.people, seed: c.seed, filter: feedFilter(c.filter), offset: PAGE, limit: PAGE },
    });
    const ids = [...got.items, ...next.items].map((p) => p.id);
    report(
      got.total === want.length && same(ids, want.slice(0, PAGE * 2).map((p) => p.id)) && new Set(ids).size === ids.length,
      `follow_feed som buildFollowFeed (samma frö): ${c.label}`,
      `${got.total} mot ${want.length}`,
    );
  }
  const again = await rpc<ListPage>(anon, 'follow_feed', { params: { keys: kroona.slice(0, 2), people: [], seed: 12345 } });
  const reseeded = await rpc<ListPage>(anon, 'follow_feed', { params: { keys: kroona.slice(0, 2), people: [], seed: 54321 } });
  report(
    again.items.length > 0 && !same(again.items.map((p) => p.id), reseeded.items.map((p) => p.id)),
    'follow_feed: nytt frö ger en ny blandning',
  );

  // --- Dolda produkter syns inte i någon funktion -----------------------------------
  const hidden = (
    await pg.query<{ slug: string; brand: string }>(
      `select p.slug, b.name as brand from public.products p join public.brands b on b.id = p.brand_id
       where not exists (select 1 from public.offers o join public.organizations org on org.id = o.seller_organization_id
                         where o.product_id = p.id and org.status = 'active')`,
    )
  ).rows;
  const hiddenSlugs = new Set(hidden.map((h) => h.slug));
  const hiddenBrands = [...new Set(hidden.map((h) => h.brand))].map((value) => ({ type: 'brand', value }));
  const hiddenSignal = await rpc<SignalSummary[]>(anon, 'signal_summaries', { signals: hiddenBrands, items: 24 });
  const hiddenFeed = await rpc<ListPage>(anon, 'follow_feed', { params: { keys: ['testbutiken'], people: [], seed: 1 } });
  const allFeed = await rpc<ListPage>(anon, 'follow_feed', { params: { keys: ['homeroom'], people: [], seed: 1, limit: 100 } });
  const topAll = await rpc<TopSignal[]>(anon, 'top_signals', { exclude: [], lim: 24, min_count: 1 });
  report(
    hidden.length > 0 &&
      hiddenSignal.every((s) => s.items.every((p) => !hiddenSlugs.has(p.id))) &&
      hiddenSignal.filter((s) => s.value === 'Testbutikens Egna').every((s) => s.count === 0) &&
      hiddenFeed.total === 0 &&
      !allFeed.items.some((p) => hiddenSlugs.has(p.id)) &&
      !topAll.some((t) => t.value === 'Testbutikens Egna'),
    'dolda produkter syns inte i signal_summaries, top_signals eller follow_feed',
    `${hidden.length} dolda`,
  );
}
