// Filter och sortering för en produktlista (brief 77): ett tillstånd per
// skärminstans som filterraden, resultatraden och Filter-sheeten delar.
//
// Två lägen med samma gränssnitt (brief 95):
// - useListFilters: listan i databasen (Kategorivy, Sökresultat, Område,
//   Samling, Partner, Liknande). En sida i taget; antal, fasetter och
//   snabbval räknas av listmotorn. Ett val markeras direkt och frågan skickas
//   när inget nytt tryck kommit på 200 ms.
// - useProductFilters: en lista som redan finns i telefonen (egna listor),
//   filtrerad och räknad här som förut.
import { useMemo, useState } from 'react';
import type { Offer } from '../types/catalog';
import type { Product } from '../types/product';
import {
  EMPTY_FILTER_STATE,
  applyFilters,
  availableFacets,
  cardPriceFor,
  countFor,
  countWith,
  facetLabel,
  facetOrder,
  facetValueCounts,
  keepPicks,
  pickCandidates,
  quickPicks,
  sortFacetValues,
  sortProducts,
  type CategoryLevel,
  type FacetAvailability,
  type FacetValue,
  type FilterScreen,
  type ListFacet,
  type ProductFilterState,
  type QuickPick,
  type SortKey,
} from '../lib/productFilters';
import { useProductFacets, useProductList, type CardItem, type FacetsResponse, type ListSelection } from '../lib/db/list';
import type { Retailer } from '../types/catalog';
import { useDebounced } from './useDebounced';

/** Väntan efter senaste trycket innan listan och antalen hämtas. */
export const FILTER_DEBOUNCE_MS = 200;

export type ProductFiltersOptions = {
  screen: FilterScreen;
  /** Kategorivy: vad nivå 3 är (kön, typ eller kategori). */
  level?: CategoryLevel;
  /** Kategorivy med underkategorier som kort (brief 108): de vanligaste märkena som snabbval. */
  brandPicks?: boolean;
  /** Varumärke och Butik visas inte (Partnerdetalj och företagets samlingar). */
  hideBrandAndStore?: boolean;
  /** Egen lista: erbjudandena filtren räknar på. `undefined` medan de hämtas. */
  offers?: readonly Offer[];
  /** Egen lista (Sparade produkter, egna samlingar, önskelistor): sorteringen
   *  Senast sparad är förvald i stället för Rekommenderat (brief 78). Listan ska
   *  vara i den ordning produkterna lades till. */
  ownList?: boolean;
  /** Förvalda filter (t.ex. idékortets, brief 77 del 3). */
  initialState?: ProductFilterState;
};

/** Det som filterraden och Filter-sheeten räknar för ett tillstånd. */
export type FilterData = {
  /** Antal produkter med tillståndet. */
  total: number;
  /** Antal med skicket satt till ny / begagnat. */
  conditionCount: (condition: 'new' | 'used') => number;
  /** Antal med hållbarhetsindex minst 3 / 4. */
  indexCount: (n: 3 | 4) => number;
  /** En listfasetts värden med antal (0 döljs, valda visas alltid), sorterade. */
  values: (facet: ListFacet, retailers: readonly Retailer[]) => FacetValue[];
  available: FacetAvailability;
};

type Source =
  | { kind: 'local'; products: readonly Product[]; offers: readonly Offer[] }
  | { kind: 'db'; selection: ListSelection };

export type ProductFilters = {
  /** Korten som är hämtade (databasen: sidorna hittills). */
  items: CardItem[];
  /** Antal produkter med filtret (hela listan, inte bara hämtade). */
  total: number;
  /** Antal i listan utan filter; `undefined` medan det hämtas. */
  baseTotal?: number;
  /** Första sidan hämtas (inget att visa än). */
  loading: boolean;
  /** Ett nytt resultat hämtas efter filter- eller sorteringsbyte; det föregående visas under tiden. */
  refreshing: boolean;
  /** Första hämtningen misslyckades. */
  error: boolean;
  refetch: () => void;
  /** Hämtar nästa sida (databasen); saknas när allt är hämtat. */
  fetchMore?: () => void;
  loadingMore: boolean;
  state: ProductFilterState;
  setState: (state: ProductFilterState) => void;
  sort: SortKey;
  setSort: (sort: SortKey) => void;
  picks: QuickPick[];
  clear: () => void;
  options: ProductFiltersOptions;
  source: Source;
};

const NO_OFFERS: readonly Offer[] = [];
const NO_ITEMS: CardItem[] = [];

/** Kortraden för en produkt i telefonen, med priset för filtret. */
function toCardItem(p: Product, state: ProductFilterState, offers: readonly Offer[]): CardItem {
  const c = cardPriceFor(p, state, offers);
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    imageUrl: p.thumbUrl ?? p.imageUrl,
    fullImageUrl: p.imageUrl,
    aspectRatio: p.aspectRatio,
    featured: p.featured,
    sustainabilityScore: p.sustainabilityScore,
    rating: p.rating,
    reviewCount: p.reviewCount,
    isUsed: p.isUsed,
    isNew: p.isNew,
    price: c.price,
    priceIsUsed: c.used,
    priceIsFrom: c.from,
    originalPrice: c.originalPrice,
    unavailable: p.unavailable,
  };
}

/** Lista som redan finns i telefonen (egna listor). */
export function useProductFilters(products: readonly Product[], options: ProductFiltersOptions): ProductFilters {
  const offers = options.offers ?? NO_OFFERS;
  const [state, setState] = useState<ProductFilterState>(options.initialState ?? EMPTY_FILTER_STATE);
  const [sort, setSort] = useState<SortKey>(options.ownList ? 'recentlySaved' : 'recommended');
  const items = useMemo(
    () => sortProducts(applyFilters(products, state, offers), sort, state, offers).map((p) => toCardItem(p, state, offers)),
    [products, state, sort, offers],
  );
  const picks = useMemo(
    () => quickPicks(products, options.screen, { level: options.level, state, hideBrands: options.hideBrandAndStore }, offers),
    [products, options.screen, options.level, options.hideBrandAndStore, state, offers],
  );
  const source = useMemo<Source>(() => ({ kind: 'local', products, offers }), [products, offers]);
  return {
    items,
    total: items.length,
    baseTotal: products.length,
    loading: false,
    refreshing: false,
    error: false,
    refetch: () => {},
    loadingMore: false,
    state,
    setState,
    sort,
    setSort,
    picks,
    clear: () => setState(EMPTY_FILTER_STATE),
    options,
    source,
  };
}

/** Snabbvalets antal från listmotorns svar (räknat från ett tomt filter). */
function pickCount(pick: QuickPick, picks: FacetsResponse['picks']): number {
  const [field, value] = pick.key.split(':');
  switch (field) {
    case 'genders':
      return picks.genders[value] ?? 0;
    case 'types':
      return picks.types[value] ?? 0;
    case 'categories':
      return picks.categories[value] ?? 0;
    case 'brands':
      return picks.brands.find((b) => b.brand === value)?.count ?? 0;
    case 'used':
      return picks.used;
    case 'onSale':
      return picks.onSale;
    case 'inStock':
      return picks.inStock;
    default:
      return 0;
  }
}

/**
 * Lista i databasen. `selection` är listans urval; `enabled: false` väntar
 * (t.ex. tills kategorin är känd).
 */
export function useListFilters(selection: ListSelection, options: ProductFiltersOptions, enabled = true): ProductFilters {
  const [state, setState] = useState<ProductFilterState>(options.initialState ?? EMPTY_FILTER_STATE);
  const [sort, setSort] = useState<SortKey>('recommended');
  // Valet syns direkt (state); listan och antalen följer efter en kort paus.
  const queryState = useDebounced(state, FILTER_DEBOUNCE_MS);
  const list = useProductList(selection, queryState, sort, enabled);
  const facets = useProductFacets(selection, queryState, enabled);
  const picks = useMemo(() => {
    const data = facets.data;
    if (!data) return [];
    const candidates = pickCandidates(options.screen, {
      level: options.level,
      hideBrands: options.hideBrandAndStore,
      topBrands: data.picks.brands.map((b) => b.brand),
      brandPicks: options.brandPicks,
    });
    return keepPicks(candidates, state, (pick) => pickCount(pick, data.picks), data.picks.baseTotal);
  }, [facets.data, options.screen, options.level, options.hideBrandAndStore, options.brandPicks, state]);
  const source = useMemo<Source>(() => ({ kind: 'db', selection }), [selection]);
  return {
    items: list.items ?? NO_ITEMS,
    total: list.total ?? 0,
    baseTotal: facets.data?.picks.baseTotal,
    loading: list.isPending && enabled,
    // Från trycket (före pausen på 200 ms) tills det nya resultatet är hämtat.
    // Inte första sidan (loading) och inte nästa sida (loadingMore).
    refreshing: enabled && !!list.data && (state !== queryState || list.isPlaceholderData),
    error: list.isError && !list.data,
    refetch: () => void list.refetch(),
    fetchMore: list.hasNextPage ? () => void (list.isFetchingNextPage ? undefined : list.fetchNextPage()) : undefined,
    loadingMore: list.isFetchingNextPage,
    state,
    setState,
    sort,
    setSort,
    picks,
    clear: () => setState(EMPTY_FILTER_STATE),
    options,
    source,
  };
}

const NO_FACETS: FacetAvailability = {
  condition: false,
  grades: false,
  price: false,
  sustainability: false,
  lists: [],
  priceBounds: { min: 0, max: 0 },
};

/** FilterData ur listmotorns svar. */
function fromResponse(data: FacetsResponse, state: ProductFilterState, hideBrandAndStore?: boolean): FilterData {
  const listValues = (facet: ListFacet) => (data.lists[facet] ?? []).filter((v) => v.total > 0);
  return {
    total: data.total,
    conditionCount: (c) => (c === 'new' ? data.counts.conditionNew : data.counts.conditionUsed),
    indexCount: (n) => (n === 3 ? data.counts.index3 : data.counts.index4),
    values: (facet, retailers) => {
      const all = listValues(facet);
      const totals = new Map(all.map((v) => [v.value, v.total]));
      const counts = new Map(all.map((v) => [v.value, v.count]));
      const selected = state[facet] as string[];
      // Storlek och Mått kommer i listmotorns storleksordning (size_sort, brief 110).
      const ordered = facet === 'sizes' || facet === 'dimensions' ? all.map((v) => v.value) : sortFacetValues(facet, all.map((v) => v.value), totals);
      return ordered
        .map((value) => ({ value, label: facetLabel(facet, value, retailers), count: counts.get(value) ?? 0, total: totals.get(value) ?? 0 }))
        .filter((v) => v.count > 0 || selected.includes(v.value));
    },
    available: {
      condition: data.available.condition,
      grades: data.available.grades,
      price: data.available.price,
      sustainability: data.available.sustainability,
      lists: facetOrder(data.available.fashion).filter(
        (f) => listValues(f).length >= 2 && !(hideBrandAndStore && (f === 'brands' || f === 'retailers')),
      ),
      priceBounds: { min: data.available.priceMin, max: data.available.priceMax },
    },
  };
}

/**
 * Antal och fasetter för ett tillstånd i listan (Filter-sheetens utkast). I
 * databasläget hämtas de efter en kort paus; föregående svar visas under tiden.
 */
export function useFilterData(filters: ProductFilters, state: ProductFilterState): FilterData {
  const { source, options } = filters;
  const queryState = useDebounced(state, FILTER_DEBOUNCE_MS);
  const db = useProductFacets(source.kind === 'db' ? source.selection : {}, queryState, source.kind === 'db');
  return useMemo(() => {
    if (source.kind === 'local') {
      const { products, offers } = source;
      return {
        total: countFor(products, state, offers),
        conditionCount: (c) => countWith(products, state, { condition: c }, offers),
        indexCount: (n) => countWith(products, state, { minIndex: n }, offers),
        values: (facet, retailers) => facetValueCounts(products, state, facet, offers, retailers),
        available: availableFacets(products, { hideBrandAndStore: options.hideBrandAndStore }, offers),
      };
    }
    if (!db.data) {
      return { total: 0, conditionCount: () => 0, indexCount: () => 0, values: () => [], available: NO_FACETS };
    }
    return fromResponse(db.data, state, options.hideBrandAndStore);
  }, [source, state, db.data, options.hideBrandAndStore]);
}
