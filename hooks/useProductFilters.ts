// Filter och sortering för en produktlista (brief 77): ett tillstånd per
// skärminstans som filterraden, resultatraden och Filter-sheeten delar.
import { useMemo, useState } from 'react';
import type { Offer } from '../types/catalog';
import type { Product } from '../types/product';
import {
  EMPTY_FILTER_STATE,
  applyFilters,
  quickPicks,
  sortProducts,
  type CategoryLevel,
  type FilterScreen,
  type ProductFilterState,
  type QuickPick,
  type SortKey,
} from '../lib/productFilters';

export type ProductFiltersOptions = {
  screen: FilterScreen;
  /** Kategorivy: vad nivå 3 är (kön, typ eller kategori). */
  level?: CategoryLevel;
  /** Varumärke och Butik visas inte (Partnerdetalj och företagets samlingar). */
  hideBrandAndStore?: boolean;
  /** Erbjudandena filtren räknar på, från lib/db (t.ex. bara butikens egna på Partnerdetalj).
   *  `undefined` medan de hämtas. */
  offers: readonly Offer[] | undefined;
  /** Egen lista (Sparade produkter, egna samlingar, önskelistor): sorteringen
   *  Senast sparad är förvald i stället för Rekommenderat (brief 78). Listan ska
   *  vara i den ordning produkterna lades till. */
  ownList?: boolean;
  /** Förvalda filter (t.ex. idékortets, brief 77 del 3). */
  initialState?: ProductFilterState;
};

export type ProductFilters = {
  products: readonly Product[];
  /** Listan efter filter och sortering. */
  shown: Product[];
  state: ProductFilterState;
  setState: (state: ProductFilterState) => void;
  sort: SortKey;
  setSort: (sort: SortKey) => void;
  picks: QuickPick[];
  clear: () => void;
  options: ProductFiltersOptions;
  offers: readonly Offer[];
};

const NO_OFFERS: readonly Offer[] = [];

export function useProductFilters(products: readonly Product[], options: ProductFiltersOptions): ProductFilters {
  const offers = options.offers ?? NO_OFFERS;
  const [state, setState] = useState<ProductFilterState>(options.initialState ?? EMPTY_FILTER_STATE);
  const [sort, setSort] = useState<SortKey>(options.ownList ? 'recentlySaved' : 'recommended');
  const shown = useMemo(
    () => sortProducts(applyFilters(products, state, offers), sort, state, offers),
    [products, state, sort, offers],
  );
  const picks = useMemo(
    () => quickPicks(products, options.screen, { level: options.level, state, hideBrands: options.hideBrandAndStore }, offers),
    [products, options.screen, options.level, options.hideBrandAndStore, state, offers],
  );
  return {
    products,
    shown,
    state,
    setState,
    sort,
    setSort,
    picks,
    clear: () => setState(EMPTY_FILTER_STATE),
    options,
    offers,
  };
}
