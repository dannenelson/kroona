/// <reference types="node" />
// Kontroller av listmotorn (brief 95), körs av db:verify. Allt som anon, via
// samma RPC som appen. Jämför med den gamla logiken i telefonen
// (lib/productFilters.ts, lib/search.ts på hela katalogen från lib/db/queries):
// samma antal och samma första sida (ordning och kortets pris).
import './lib/node-hooks';
import Module from 'node:module';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Client } from 'pg';
import { env } from './lib/env';
import type { ListPage, FacetsResponse } from '../lib/db/list';
import type { ProductSet } from '../lib/db/queries';
import {
  EMPTY_FILTER_STATE,
  applyFilters,
  cardPriceFor,
  sortProducts,
  type ProductFilterState,
} from '../lib/productFilters';
import { searchProducts } from '../lib/search';

// lib/db/queries läser lib/supabase (AsyncStorage); i Node en anon-klient.
type Internals = { _resolveFilename: (request: string, parent: { filename?: string } | undefined, ...rest: unknown[]) => string };
const internals = Module as unknown as Internals;
const resolve = internals._resolveFilename;
internals._resolveFilename = function (request, parent, ...rest) {
  if (request === '../supabase' && parent?.filename?.includes(`${path.sep}lib${path.sep}db${path.sep}`)) {
    return path.join(__dirname, 'stubs', 'supabase.ts');
  }
  return resolve.call(this, request, parent, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchProducts } = require('../lib/db/queries') as typeof import('../lib/db/queries');

type Report = (ok: boolean, label: string, detail?: string) => void;

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

async function rpc<T>(client: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

/** Tillståndet som appen skickar (tomma val utelämnas). */
function stateParam(state: ProductFilterState) {
  return Object.fromEntries(
    Object.entries(state).filter(
      ([k, v]) => v !== undefined && v !== false && !(Array.isArray(v) && v.length === 0) && !(k === 'condition' && v === 'all'),
    ),
  );
}

/** Ett fall: listmotorns svar mot den gamla logiken på samma produkter. */
async function compare(
  anon: SupabaseClient,
  report: Report,
  label: string,
  selection: Record<string, unknown>,
  old: ProductSet,
  state: ProductFilterState = EMPTY_FILTER_STATE,
  search?: string,
) {
  const base = search ? searchProducts(search, old.products) : old.products;
  const expected = sortProducts(applyFilters(base, state, old.offers), 'recommended', state, old.offers);
  const page = await rpc<ListPage>(anon, 'list_products', {
    params: { ...selection, state: stateParam(state), sort: search ? 'relevance' : 'recommended', offset: 0, limit: 24 },
  });
  const want = expected.slice(0, 24).map((p) => `${p.id}:${cardPriceFor(p, state, old.offers).price}`);
  const got = page.items.map((i) => `${i.id}:${i.price}`);
  const firstDiff = want.findIndex((w, i) => w !== got[i]);
  report(
    page.total === expected.length && want.length === got.length && firstDiff === -1,
    `listmotorn som förut: ${label}`,
    `${page.total} mot ${expected.length}${firstDiff >= 0 ? `, första skillnad på plats ${firstDiff + 1}: ${got[firstDiff]} mot ${want[firstDiff]}` : ''}`,
  );
}

export async function checkListEngine(pg: Client, report: Report) {
  const anon = createClient(env.url, env.anonKey, noSession);

  // --- Samma resultat som den gamla logiken ------------------------------------
  const all = await fetchProducts({});
  await compare(anon, report, 'Hem & inredning', { category: 'hem-inredning' }, await fetchProducts({ category: 'hem-inredning' }));
  await compare(anon, report, 'Vaser', { category: 'vaser' }, await fetchProducts({ category: 'vaser' }));
  await compare(anon, report, 'sökningen "matta"', { q: 'matta' }, all, EMPTY_FILTER_STATE, 'matta');
  await compare(
    anon,
    report,
    'Hem & inredning, Nedsatt + I lager',
    { category: 'hem-inredning' },
    await fetchProducts({ category: 'hem-inredning' }),
    { ...EMPTY_FILTER_STATE, onSale: true, inStock: true },
  );
  await compare(anon, report, 'området Hemmakontor', { area: 'area-hemmakontor' }, await fetchProducts({ area: 'area-hemmakontor' }));

  // --- Sidan -----------------------------------------------------------------------
  const first = await rpc<ListPage>(anon, 'list_products', { params: {} });
  const big = await rpc<ListPage>(anon, 'list_products', { params: { limit: 1000 } });
  report(first.items.length === 24 && big.items.length <= 100, 'en sida har högst 24 produkter (högst 100 på begäran)', `${first.items.length}, ${big.items.length}`);
  const second = await rpc<ListPage>(anon, 'list_products', { params: { offset: 24 } });
  const overlap = second.items.filter((i) => first.items.some((f) => f.id === i.id)).length;
  report(second.items.length > 0 && overlap === 0, 'nästa sida fortsätter utan dubbletter', `${second.items.length} nya`);

  // --- Dolda säljare (Testbutiken) syns inte för anon ---------------------------
  const hiddenProducts = (
    await pg.query<{ slug: string; name: string }>(
      `select p.slug, p.name from public.products p
       where exists (select 1 from public.offers o where o.product_id = p.id)
         and not exists (select 1 from public.offers o join public.organizations org on org.id = o.seller_organization_id
                         where o.product_id = p.id and org.status = 'active')`,
    )
  ).rows;
  const visible = await anon.from('products').select('slug').in('slug', hiddenProducts.map((p) => p.slug));
  const listed = await Promise.all(
    hiddenProducts.map((p) => rpc<ListPage>(anon, 'list_products', { params: { q: p.name } })),
  );
  report(
    hiddenProducts.length > 0 && (visible.data ?? []).length === 0 && listed.every((l) => !l.items.some((i) => hiddenProducts.some((h) => h.slug === i.id))),
    'produkter som bara dolda säljare har syns inte (tabell, lista, sökning)',
    hiddenProducts.map((p) => p.name).join(', '),
  );
  const orgs = await anon.from('organizations').select('slug').eq('slug', 'testbutiken');
  const brands = await anon.from('brands').select('slug').eq('slug', 'testbutikens-egna');
  const facets = await rpc<FacetsResponse>(anon, 'product_facets', { params: {} });
  report(
    (orgs.data ?? []).length === 0 &&
      (brands.data ?? []).length === 0 &&
      !(facets.lists.retailers ?? []).some((v) => v.value === 'testbutiken') &&
      !(facets.lists.brands ?? []).some((v) => v.value === 'Testbutikens Egna'),
    'Testbutiken och dess varumärke syns inte (tabeller, fasetter)',
  );
  // Den HomeRoom-produkt som Testbutiken också säljer: syns, med bara HomeRoom.
  const shared = (
    await pg.query<{ slug: string; name: string }>(
      `select distinct p.slug, p.name from public.products p
       join public.offers o1 on o1.product_id = p.id join public.organizations a on a.id = o1.seller_organization_id and a.slug = 'testbutiken'
       join public.offers o2 on o2.product_id = p.id join public.organizations b on b.id = o2.seller_organization_id and b.slug = 'homeroom'`,
    )
  ).rows[0];
  const sharedOffers = shared
    ? await anon.from('offers').select('seller:organizations(slug), product:products!inner(slug)').eq('product.slug', shared.slug)
    : undefined;
  const sellers = [...new Set((sharedOffers?.data ?? []).map((o) => (o.seller as unknown as { slug: string } | null)?.slug))];
  const sharedListed = shared ? await rpc<ListPage>(anon, 'list_products', { params: { q: shared.name } }) : undefined;
  report(
    !!shared && sellers.length === 1 && sellers[0] === 'homeroom' && !!sharedListed?.items.some((i) => i.id === shared.slug),
    'produkten som även Testbutiken säljer syns med bara HomeRoom',
    shared ? `${shared.name}: ${sellers.join(', ')}` : 'hittades inte',
  );

  // --- Privata delar går inte att nå -----------------------------------------------
  const privateCall = await anon.rpc('refresh_product_list');
  const privateSchema = await anon.schema('private').from('product_list').select('id').limit(1);
  report(!!privateCall.error && !!privateSchema.error, 'anon når inte förberäkningen eller dess uppdatering');

  // --- Nyhet: inte för källans första inläsning -------------------------------------
  const firstImport = await pg.query<{ n: number }>(
    `select count(*)::int as n from public.products p join public.product_sources ps on ps.product_id = p.id
     join public.sources s on s.id = ps.source_id and s.slug = 'homeroom-awin' where not p.initial_load`,
  );
  const newest = await rpc<ListPage>(anon, 'list_products', { params: { seller: 'homeroom', sort: 'newest' } });
  report(
    firstImport.rows[0].n === 0 && !newest.items.some((i) => i.isNew),
    'ingen Nyhet på HomeRoom-produkter från första inläsningen',
    `${firstImport.rows[0].n} utan märkning`,
  );
}
