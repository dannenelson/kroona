// Hem, Följer och samlingskorten utan hela katalogen (brief 96). Varje hylla
// hämtar bara det den visar: sammanfattningar (antal och omslag) för
// samlingar och områden, signaler (varumärke/stil) för mixarna och de
// personliga hyllorna, och Följer-flödet sida för sida. Funktionerna ligger i
// supabase/migrations/*_home_and_feed.sql och läser bara synliga produkter.
import { useMemo } from 'react';
import { keepPreviousData, useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { fetchListPage, PAGE_SIZE, type CardItem, type ListPage } from './list';
import { fetchProducts } from './queries';
import { EMPTY_FILTER_STATE } from '../productFilters';
import type { MixSignal } from '../personalizationSignals';

/** Antal och omslag för en samling eller ett område. */
export type Summary = { count: number; images: string[]; newCount?: number };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

const toMap = (rows: ({ id: string } & Summary)[]) => new Map(rows.map(({ id, ...s }) => [id, s]));

/** Alla publika samlingars antal och omslag (id = slug). Liten: en rad per samling. */
export function useCollectionSummaries() {
  return useQuery({
    queryKey: ['collectionSummaries'],
    queryFn: () => rpc<({ id: string } & Summary)[]>('collection_summaries'),
    select: toMap,
  });
}

/** Områdenas antal och omslag (id = slug). */
export function useAreaSummaries() {
  return useQuery({
    queryKey: ['areaSummaries'],
    queryFn: () => rpc<({ id: string } & Summary)[]>('area_summaries'),
    select: toMap,
  });
}

export type SignalSummary = MixSignal & { count: number; items: CardItem[] };

/** Per signal: antal och de `items` första korten i katalogordning (mixar, personliga hyllor). */
export function useSignalSummaries(signals: readonly MixSignal[], items = 4) {
  return useQuery({
    queryKey: ['signalSummaries', signals, items],
    queryFn: () => rpc<SignalSummary[]>('signal_summaries', { signals, items }),
    enabled: signals.length > 0,
    placeholderData: keepPreviousData,
  });
}

export type TopSignal = MixSignal & { count: number; images: string[] };

/** Varumärken och stilar med flest produkter utom de kända (Veckans mix). */
export function useTopSignals(exclude: readonly MixSignal[], limit = 4, minCount = 3, enabled = true) {
  return useQuery({
    queryKey: ['topSignals', exclude, limit, minCount],
    queryFn: () => rpc<TopSignal[]>('top_signals', { exclude, lim: limit, min_count: minCount }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Första träffen per sökning (Fortsätt där du var: bild till en sparad sökning). */
export function useFirstSearchHits(queries: readonly string[]) {
  return useQueries({
    queries: queries.map((q) => ({
      queryKey: ['productList', { q }, {}, 'relevance', 'first'],
      queryFn: () => fetchListPage({ q }, EMPTY_FILTER_STATE, 'recommended', 0, 1),
    })),
    combine: (results) => results.map((r) => r.data?.items[0]),
  });
}

/** Pillen i Följer: alla, en rotkategori, begagnat eller ett område. */
export type FeedFilter =
  | { kind: 'all' }
  | { kind: 'category'; category: string }
  | { kind: 'used' }
  | { kind: 'area'; area: string };

export type FeedParams = {
  /** Följda nycklar (samlingar, varumärken/butiker, områden) i följ-ordning. */
  keys: readonly string[];
  /** Följda personers slugs. */
  people: readonly string[];
  /** Fröet: samma frö, samma blandning. */
  seed: number;
  filter: FeedFilter;
};

/**
 * Följer-flödet sida för sida (follow_feed). Nytt frö = ny blandning; fröet
 * ligger i nyckeln, så pull-to-refresh med nytt frö hämtar om från databasen.
 */
export function useFollowFeed(params: FeedParams, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: ['followFeed', params],
    queryFn: ({ pageParam }) => rpc<ListPage>('follow_feed', { params: { ...params, offset: pageParam, limit: PAGE_SIZE } }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
    enabled,
  });
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items), [query.data]);
  return { ...query, items, total: query.data?.pages[0]?.total };
}

/** Hur många produkter dialogens systemprompt tar med (lib/kroonaSystemPrompt.ts). */
const DIALOG_PRODUCTS = 120;

/**
 * TEMP brief 97: dialogen får de 120 första produkterna i katalogordning (som
 * systemprompten tog förut), tills den söker i databasen själv.
 */
export function useDialogCatalog() {
  return useQuery({
    queryKey: ['products', { limit: DIALOG_PRODUCTS }],
    queryFn: () => fetchProducts({ limit: DIALOG_PRODUCTS }),
  });
}

/** Varumärken bland produkter i stilarna, utom de givna: flest först (useDiscoverBrandTiles). */
export function useStyleBrands(styles: readonly string[], excludeBrands: readonly string[], limit = 6) {
  return useQuery({
    queryKey: ['styleBrands', styles, excludeBrands, limit],
    queryFn: () =>
      rpc<{ brand: string; count: number }[]>('style_brands', { styles, exclude_brands: excludeBrands, lim: limit }),
    enabled: styles.length > 0,
    placeholderData: keepPreviousData,
  });
}
