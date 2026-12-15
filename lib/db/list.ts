// Produktlistorna i databasen (brief 95): en sida kort i taget, och filter,
// sortering, sökning och antal räknas av listmotorn (list_products,
// product_facets och search_suggestions i Supabase, se
// supabase/migrations/*_list_engine*.sql). Appen skickar urvalet och
// filtertillståndet; samma regler som lib/productFilters.ts hade i telefonen.
import { keepPreviousData, useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import { EMPTY_FILTER_STATE } from '../productFilters';
import { useMemo } from 'react';
import type { QueryClient, InfiniteData } from '@tanstack/react-query';
import { supabase } from '../supabase';
import type { ProductFilterState, SortKey } from '../productFilters';

/** Sidans storlek. */
export const PAGE_SIZE = 24;

/** Listans urval (vilka produkter listan består av före filter). */
export type ListSelection = {
  /** Kategorins slug, alla nivåer under ingår. */
  category?: string;
  /** Begagnat: produkter med ett begagnat erbjudande. */
  used?: boolean;
  /** Områdets slug. */
  area?: string;
  /** Varumärkets namn. */
  brand?: string;
  /** Säljarens slug: bara dess erbjudanden räknas (pris, skick, lager). */
  seller?: string;
  /** Kroonas eller ett företags samling (slug), handplockad eller regel. */
  collection?: string;
  /** Sökord (som lib/search.ts). */
  q?: string;
  /** Liknande: produkter som liknar produkten (slug), som getSimilarProducts. */
  similar_to?: string;
  /** Produkten som inte ska vara med (slug). */
  exclude_product?: string;
  /** Idékortens urval (data/ideas.ts): rotkategori, typer, stilar, bara nyheter. */
  root?: string;
  types?: string[];
  styles?: string[];
  new_only?: boolean;
  /** Mer som (brief 127): produkter i samma kategorier eller från samma varumärken
   *  som de här produkterna (slugs), utom produkterna själva. */
  like_products?: string[];
};

/** Det som kortet visar, en rad per produkt. */
export type CardItem = {
  id: string;
  name: string;
  brand: string;
  /** Tumnageln (~540 px, brief 97), originalet om tumnagel saknas. */
  imageUrl: string;
  /** Originalet: L-kort, förhämtning inför Produktdetalj. */
  fullImageUrl?: string;
  aspectRatio?: number;
  featured?: boolean;
  sustainabilityScore?: number;
  rating?: number;
  reviewCount?: number;
  isUsed?: boolean;
  isNew?: boolean;
  price: number;
  priceIsUsed?: boolean;
  /** "Från" före priset (brief 131). Saknas tills migrationen card_price_is_from är körd: inget "Från". */
  priceIsFrom?: boolean;
  originalPrice?: number;
  /** Säljs inte längre (brief 111, bara i egna listor): inget pris, nedtonad bild. */
  unavailable?: boolean;
};

export type ListPage = { total: number; items: CardItem[] };

/** Antal per värde i en listfasett: `total` i listan utan filter, `count` med övriga val. */
export type FacetValueCount = { value: string; total: number; count: number };

export type FacetsResponse = {
  total: number;
  counts: { conditionNew: number; conditionUsed: number; index3: number; index4: number };
  lists: Partial<Record<'sizes' | 'dimensions' | 'colors' | 'genders' | 'materials' | 'brands' | 'retailers' | 'styles', FacetValueCount[]>>;
  available: {
    condition: boolean;
    grades: boolean;
    price: boolean;
    sustainability: boolean;
    fashion: boolean;
    priceMin: number;
    priceMax: number;
  };
  picks: {
    baseTotal: number;
    genders: Record<string, number>;
    types: Record<string, number>;
    categories: Record<string, number>;
    used: number;
    onSale: number;
    inStock: number;
    brands: { brand: string; count: number }[];
  };
};

/** Tillståndet som listmotorn läser: tomma val och standardvärden skickas inte. */
function stateParam(state: ProductFilterState): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state)) {
    if (value === undefined || value === false) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    if (key === 'condition' && value === 'all') continue;
    out[key] = value;
  }
  return out;
}

/** Sortering i databasen: Rekommenderat i sök är relevans. */
function sortParam(sort: SortKey, selection: ListSelection): string {
  if (sort === 'recommended' || sort === 'recentlySaved') return selection.q ? 'relevance' : 'recommended';
  return sort;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export function fetchListPage(selection: ListSelection, state: ProductFilterState, sort: SortKey, offset: number, limit = PAGE_SIZE) {
  return rpc<ListPage>('list_products', {
    params: { ...selection, state: stateParam(state), sort: sortParam(sort, selection), offset, limit },
  });
}

export function fetchFacets(selection: ListSelection, state: ProductFilterState) {
  return rpc<FacetsResponse>('product_facets', { params: { ...selection, state: stateParam(state) } });
}

export const listKeys = {
  list: (selection: ListSelection, state: ProductFilterState, sort: SortKey) =>
    ['productList', selection, stateParam(state), sortParam(sort, selection)] as const,
  facets: (selection: ListSelection, state: ProductFilterState) => ['productFacets', selection, stateParam(state)] as const,
  suggestions: (terms: readonly string[]) => ['searchSuggestions', terms] as const,
};

/**
 * En lista sida för sida. Föregående resultat visas medan ett nytt filter
 * hämtas (inget blink); nästa sida hämtas med `fetchNextPage` längst ned.
 */
export function useProductList(selection: ListSelection, state: ProductFilterState, sort: SortKey, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: listKeys.list(selection, state, sort),
    queryFn: ({ pageParam }) => fetchListPage(selection, state, sort, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
    enabled,
  });
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items), [query.data]);
  const total = query.data?.pages[0]?.total;
  return { ...query, items, total };
}

/** Antal och fasetter för listan med ett filtertillstånd (filterraden, Filter-sheeten). */
export function useProductFacets(selection: ListSelection, state: ProductFilterState, enabled = true) {
  return useQuery({
    queryKey: listKeys.facets(selection, state),
    queryFn: () => fetchFacets(selection, state),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** De sökförslag som ger träffar, i samma ordning. */
export function useSearchSuggestions(terms: readonly string[], enabled = true) {
  return useQuery({
    queryKey: listKeys.suggestions(terms),
    queryFn: () => rpc<string[]>('search_suggestions', { terms }),
    enabled: enabled && terms.length > 0,
  });
}

/**
 * Antal produkter i flera urval utan filter (t.ex. samlingskortens antal,
 * områdena ett företag finns i). `undefined` för ett urval medan det hämtas.
 */
export function useListTotals(selections: readonly ListSelection[], enabled = true): (number | undefined)[] {
  return useQueries({
    queries: selections.map((selection) => ({
      queryKey: [...listKeys.list(selection, EMPTY_FILTER_STATE, 'recommended'), 'total'],
      queryFn: () => fetchListPage(selection, EMPTY_FILTER_STATE, 'recommended', 0, 0),
      enabled,
    })),
    combine: (results) => results.map((r) => r.data?.total),
  });
}

/**
 * Antal produkter och första kortet (Rekommenderat, katalogens ordning) i
 * flera urval utan filter: Kategorivyns kortrad (brief 108) visar bara
 * underkategorier med produkter, och första produktens bild när kategorin
 * saknar egen. `undefined` för ett urval medan det hämtas.
 */
export function useListPreviews(
  selections: readonly ListSelection[],
  enabled = true,
): ({ total: number; first?: CardItem } | undefined)[] {
  return useQueries({
    queries: selections.map((selection) => ({
      queryKey: [...listKeys.list(selection, EMPTY_FILTER_STATE, 'recommended'), 'preview'],
      queryFn: () => fetchListPage(selection, EMPTY_FILTER_STATE, 'recommended', 0, 1),
      enabled,
    })),
    combine: (results) => results.map((r) => (r.data ? { total: r.data.total, first: r.data.items[0] } : undefined)),
  });
}

/**
 * Namn och bild för en produkt som redan finns i någon hämtad lista (kort,
 * produktfrågor), utan att hämta något. Till snackbarer och "Spara i …".
 */
export function cachedProductSummary(client: QueryClient, slug: string): { name: string; imageUrl: string } | undefined {
  const item = cachedCardItem(client, slug);
  if (item) return { name: item.name, imageUrl: item.imageUrl };
  for (const [, set] of client.getQueriesData<{ products: { id: string; name: string; imageUrl: string }[] }>({
    queryKey: ['products'],
  })) {
    const p = set?.products.find((x) => x.id === slug);
    if (p) return { name: p.name, imageUrl: p.imageUrl };
  }
  return undefined;
}

/** Kortraden för en produkt ur listmotorns och Följer-flödets cache, utan att hämta något. */
export function cachedCardItem(client: QueryClient, slug: string): CardItem | undefined {
  for (const key of ['productList', 'followFeed']) {
    for (const [, data] of client.getQueriesData<InfiniteData<ListPage>>({ queryKey: [key] })) {
      for (const page of data?.pages ?? []) {
        const item = page.items.find((i) => i.id === slug);
        if (item) return item;
      }
    }
  }
  for (const [, data] of client.getQueriesData<{ items: CardItem[] }[]>({ queryKey: ['signalSummaries'] })) {
    for (const s of data ?? []) {
      const item = s.items.find((i) => i.id === slug);
      if (item) return item;
    }
  }
  return undefined;
}
