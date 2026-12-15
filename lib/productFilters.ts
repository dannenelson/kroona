// Delade produktfilter (brief 59): Följers pillar (Alla, Kläder, Möbler,
// Begagnat och följda områden). Skrivna för att kunna återanvändas av Hems
// pillar senare (de rörs inte än). Rena funktioner, all data som argument.
import { dimensionLabel, sizeLabel, sortSizeKeys } from './sizes';
import type { Area, IdeaFilter, Offer, OfferConditionGrade, Retailer } from '../types/catalog';
import type { ClothingGender, FurnitureType, Product, ProductCategory, ProductStyle } from '../types/product';
import { COLOR_ORDER } from '../data/colors';
import { formatPrice } from '../utils/format';
import { isFromPrice } from './cardProduct';
import { VISIBLE_CONDITION_GRADES, conditionGradeChipLabel } from './conditionGrade';

export type ProductFilter =
  | { kind: 'all' }
  | { kind: 'category'; category: Product['category'] }
  | { kind: 'used' }
  | { kind: 'area'; areaId: string };

/** En pill: etikett och filter. */
export type FilterOption = { label: string; filter: ProductFilter };

/** De fasta pillarna, i ordning. */
export const BASE_FILTER_OPTIONS: readonly FilterOption[] = [
  { label: 'Alla', filter: { kind: 'all' } },
  // Rötterna i kategoriträdet (brief 94).
  { label: 'Mode', filter: { kind: 'category', category: 'kläder' } },
  { label: 'Hem & inredning', filter: { kind: 'category', category: 'möbler' } },
  { label: 'Begagnat', filter: { kind: 'used' } },
];

/** Fasta pillar + en pill per område (t.ex. de följda), i den ordning områdena ges. */
export function filterOptionsWithAreas(areas: readonly Area[]): FilterOption[] {
  return [
    ...BASE_FILTER_OPTIONS,
    ...areas.map((a) => ({ label: a.name, filter: { kind: 'area', areaId: a.id } as const })),
  ];
}



// ---------------------------------------------------------------------------
// Kombinerbara filter och sortering i produktlistor (brief 77, designsystem.md
// §26, wireframes.md §10). Ett tillstånd per skärminstans som snabbvalen och
// Filter-sheeten skriver till. Rena funktioner, all data som argument.
//
// Erbjudandenivå: Skick, skickgrad, Butik, I lager och Nedsatt gäller
// erbjudandena. En produkt är med när minst ett erbjudande klarar alla de
// villkoren, och priset (filter och sortering) är det lägsta bland just dem.
// ---------------------------------------------------------------------------

/** Skick: båda (standard), bara nytt eller bara begagnat. */
export type ConditionChoice = 'all' | 'new' | 'used';

export interface ProductFilterState {
  condition: ConditionChoice;
  /** Skickgrad A–E (visas i klartext, lib/conditionGrade.ts), bara när begagnat ingår. Tomt = alla. */
  grades: OfferConditionGrade[];
  priceMin?: number;
  priceMax?: number;
  inStock: boolean;
  onSale: boolean;
  /** Storlek (kläder, skor, One size): normaliserade nycklar, brief 109. */
  sizes: string[];
  /** Mått i cm (B×L och diameter): normaliserade nycklar, brief 109. */
  dimensions: string[];
  colors: string[];
  /** Materialgrupper (MATERIAL_GROUPS), inte fritexten i facts.material. */
  materials: string[];
  brands: string[];
  /** Återförsäljarnas id. */
  retailers: string[];
  styles: ProductStyle[];
  genders: ClothingGender[];
  /** Kategorivy, nivå 3: möbeltyp (Möbler, Elektronik) och kategori (Begagnat). */
  types: FurnitureType[];
  categories: ProductCategory[];
  /** Hållbarhetsindex minst (3 eller 4). Döljer "Ej redovisat" (G3). */
  minIndex?: 3 | 4;
}

export const EMPTY_FILTER_STATE: ProductFilterState = {
  condition: 'all',
  grades: [],
  inStock: false,
  onSale: false,
  sizes: [],
  dimensions: [],
  colors: [],
  materials: [],
  brands: [],
  retailers: [],
  styles: [],
  genders: [],
  types: [],
  categories: [],
};

export type SortKey = 'recommended' | 'recentlySaved' | 'priceAsc' | 'priceDesc' | 'newest';

/**
 * Sorteringsval i menyn. I Sökresultat heter Rekommenderat "Relevans". Egna
 * listor (Sparade produkter, egna samlingar, önskelistor, brief 78): Senast
 * sparad (förvald), Lägst pris, Högst pris.
 */
export function sortOptions(screen: FilterScreen, ownList = false): { key: SortKey; label: string }[] {
  if (ownList) {
    return [
      { key: 'recentlySaved', label: 'Senast sparad' },
      { key: 'priceAsc', label: 'Lägst pris' },
      { key: 'priceDesc', label: 'Högst pris' },
    ];
  }
  return [
    { key: 'recommended', label: screen === 'search' ? 'Relevans' : 'Rekommenderat' },
    { key: 'priceAsc', label: 'Lägst pris' },
    { key: 'priceDesc', label: 'Högst pris' },
    { key: 'newest', label: 'Nyast' },
  ];
}

export type FilterScreen = 'category' | 'search' | 'area' | 'collection' | 'partner';

/** Fasetter med listvärden (flerval). Ordningen per kategori sätts i availableFacets. */
export type ListFacet = 'sizes' | 'dimensions' | 'colors' | 'genders' | 'materials' | 'brands' | 'retailers' | 'styles';

/**
 * Materialgrupper för filtret: fritexten i facts.material ("Ull och alpacka")
 * matchas mot nyckelord. En produkt kan höra till flera grupper ("Bouclé och ek").
 */
export const MATERIAL_GROUPS: readonly { label: string; match: RegExp }[] = [
  { label: 'Läder', match: /läder|mocka/i },
  { label: 'Ull', match: /ull|alpacka/i },
  { label: 'Trä', match: /\bek\b|ask|trä/i },
  { label: 'Rotting', match: /rotting/i },
  { label: 'Metall', match: /mässing|aluminium|stål/i },
  { label: 'Textil', match: /bouclé|tyg|mesh|polyester|bomull|lin/i },
  { label: 'Plast', match: /plast|acetat|gummi/i },
];

export const GENDER_LABEL: Record<ClothingGender, string> = { dam: 'Dam', herr: 'Herr', unisex: 'Unisex' };
// Rötterna i kategoriträdet (brief 94): Mode, Hem & inredning, Elektronik.
export const CATEGORY_LABEL: Record<ProductCategory, string> = { kläder: 'Mode', möbler: 'Hem & inredning', elektronik: 'Elektronik' };
export const TYPE_LABEL: Record<FurnitureType, string> = {
  stol: 'Stolar',
  soffa: 'Soffor',
  bord: 'Bord',
  förvaring: 'Förvaring',
  belysning: 'Belysning',
  matta: 'Mattor',
  textil: 'Textil',
  dekor: 'Dekor',
  teknik: 'Teknik',
};

const STYLE_ORDER: ProductStyle[] = ['Minimalistisk', 'Skandinavisk', 'Urban', 'Vintage', 'Sportig', 'Lyxig'];
const GENDER_ORDER: ClothingGender[] = ['dam', 'herr', 'unisex'];

export function materialGroups(product: Product): string[] {
  const text = product.facts?.material ?? product.material ?? '';
  return MATERIAL_GROUPS.filter((g) => g.match.test(text)).map((g) => g.label);
}

/** Produktens värden för en fasett (retailers kräver erbjudandena). */
function facetValues(product: Product, facet: ListFacet, offers: readonly Offer[]): string[] {
  switch (facet) {
    case 'sizes':
      return product.sizes ?? [];
    case 'dimensions':
      return product.dimensions ?? [];
    case 'colors':
      return product.colors ?? [];
    case 'genders':
      return product.gender ? [product.gender] : [];
    case 'materials':
      return materialGroups(product);
    case 'brands':
      return [product.brand];
    case 'retailers':
      return [...new Set(offers.filter((o) => o.productId === product.id).map((o) => o.retailerId))];
    case 'styles':
      // Inlästa produkter saknar stil (brief 94): ingen tom pill.
      return product.style ? [product.style] : [];
  }
}

/** Erbjudandena som klarar villkoren på erbjudandenivå (skick, grad, butik, lager, nedsatt). */
export function matchingOffers(product: Product, state: ProductFilterState, offers: readonly Offer[]): Offer[] {
  return offers.filter(
    (o) =>
      o.productId === product.id &&
      (state.condition === 'all' || o.condition === state.condition) &&
      // Skick F (Återvinning, brief 80) säljs inte och räknas aldrig med.
      o.conditionGrade !== 'F' &&
      (state.grades.length === 0 || o.condition === 'new' || (o.conditionGrade !== undefined && state.grades.includes(o.conditionGrade))) &&
      (state.retailers.length === 0 || state.retailers.includes(o.retailerId)) &&
      // I lager: bara känt lager (brief 114), som listmotorns stock_rank.
      (!state.inStock || o.stock === 'in_stock' || o.stock === 'few_left') &&
      (!state.onSale || o.originalPrice !== undefined),
  );
}

/** Om något filter som rör erbjudandet är valt (skick, grad, butik, lager, nedsatt, pris). */
export function hasOfferFilter(state: ProductFilterState): boolean {
  return (
    state.condition !== 'all' ||
    state.grades.length > 0 ||
    state.retailers.length > 0 ||
    state.inStock ||
    state.onSale ||
    state.priceMin !== undefined ||
    state.priceMax !== undefined
  );
}

/** Priset kortet visar (brief 78) och sorteringen använder. */
export type CardPrice = { price: number; used: boolean; originalPrice?: number; from?: boolean };

/**
 * Kortets pris: med filter som rör erbjudandet det lägsta bland de matchande
 * erbjudandena (med "Begagnat" och ordinarie pris när det gäller), annars
 * produktens vanliga pris (lägsta nya, annars lägsta begagnade).
 */
export function cardPriceFor(product: Product, state: ProductFilterState, offers: readonly Offer[]): CardPrice {
  const usual: CardPrice = { price: product.price, used: false, from: product.priceIsFrom };
  if (!hasOfferFilter(state)) return usual;
  const matching = matchingOffers(product, state, offers);
  const best = [...matching].sort((x, y) => x.price - y.price)[0];
  if (!best) return usual;
  return { price: best.price, used: best.condition === 'used', originalPrice: best.originalPrice, from: isFromPrice(best.price, matching) };
}

/** Lägsta pris bland de matchande erbjudandena (undefined = inget matchar). */
export function priceFor(product: Product, state: ProductFilterState, offers: readonly Offer[]): number | undefined {
  const prices = matchingOffers(product, state, offers).map((o) => o.price);
  return prices.length ? Math.min(...prices) : undefined;
}

const intersects = <T,>(selected: readonly T[], values: readonly T[]) =>
  selected.length === 0 || selected.some((v) => values.includes(v));

function matchesState(product: Product, state: ProductFilterState, offers: readonly Offer[]): boolean {
  // Säljs inte längre (brief 111, egna listor): syns utan filter som kräver ett
  // erbjudande (pris, skick, butik, i lager, nedsatt), annars inte.
  if (product.unavailable) {
    if (hasOfferFilter(state)) return false;
  } else {
    const price = priceFor(product, state, offers);
    if (price === undefined) return false;
    if (state.priceMin !== undefined && price < state.priceMin) return false;
    if (state.priceMax !== undefined && price > state.priceMax) return false;
  }
  if (state.minIndex !== undefined && (product.sustainabilityScore ?? 0) < state.minIndex) return false;
  if (state.types.length && (!product.type || !state.types.includes(product.type))) return false;
  if (state.categories.length && !state.categories.includes(product.category)) return false;
  const facets: ListFacet[] = ['sizes', 'dimensions', 'colors', 'genders', 'materials', 'brands', 'styles'];
  return facets.every((f) => intersects(state[f] as string[], facetValues(product, f, offers)));
}

/** Produkterna som klarar alla valda filter, i samma ordning. Tomt tillstånd = alla. */
export function applyFilters(
  products: readonly Product[],
  state: ProductFilterState,
  offers: readonly Offer[],
): Product[] {
  return products.filter((p) => matchesState(p, state, offers));
}

/** Antal produkter som tillståndet ger ("Visa N produkter"). */
export function countFor(products: readonly Product[], state: ProductFilterState, offers: readonly Offer[]): number {
  return applyFilters(products, state, offers).length;
}

/**
 * Sortering. Rekommenderat/Relevans = listans egen ordning. Pris = lägsta pris
 * bland erbjudandena som matchar tillståndet. Nyast = nyheter först (det finns
 * inga datum i Fas 0), annars listans ordning. Stabil.
 */
export function sortProducts(
  products: readonly Product[],
  sort: SortKey,
  state: ProductFilterState = EMPTY_FILTER_STATE,
  offers: readonly Offer[],
): Product[] {
  if (sort === 'recommended') return [...products];
  // Senast sparad: listan lagras i den ordning produkterna lades till, nyast sist.
  if (sort === 'recentlySaved') return [...products].reverse();
  // Samma pris som kortet visar (brief 78).
  const keyed = products.map((p, i) => ({ p, i, price: cardPriceFor(p, state, offers).price }));
  // Produkter som inte längre säljs (brief 111) har inget pris: sist vid prissortering.
  const last = (a: { p: Product }, b: { p: Product }) => Number(!!a.p.unavailable) - Number(!!b.p.unavailable);
  keyed.sort((a, b) => {
    if (sort === 'priceAsc') return last(a, b) || a.price - b.price || a.i - b.i;
    if (sort === 'priceDesc') return last(a, b) || b.price - a.price || a.i - b.i;
    return Number(!!b.p.isNew) - Number(!!a.p.isNew) || a.i - b.i;
  });
  return keyed.map((k) => k.p);
}

/**
 * Ett värde i en fasett: nyckel, etikett och antal träffar (övriga val
 * oförändrade). `total`: antal i listan utan filter (Mått visar de vanligaste).
 */
export type FacetValue = { value: string; label: string; count: number; total?: number };

export function facetLabel(facet: ListFacet, value: string, retailers: readonly Retailer[]): string {
  if (facet === 'genders') return GENDER_LABEL[value as ClothingGender] ?? value;
  if (facet === 'sizes') return sizeLabel(value);
  if (facet === 'dimensions') return dimensionLabel(value);
  if (facet === 'retailers') return retailers.find((r) => r.id === value)?.name ?? value;
  return value;
}

export function sortFacetValues(facet: ListFacet, values: string[], counts: Map<string, number>): string[] {
  const byIndex = (order: readonly string[]) => (a: string, b: string) => order.indexOf(a) - order.indexOf(b);
  switch (facet) {
    case 'sizes':
    case 'dimensions':
      // Storleksordning (brief 109): XS → XXL, skor stigande, One size sist; mått efter yta.
      return sortSizeKeys(facet, values);
    case 'colors':
      return values.sort(byIndex(COLOR_ORDER));
    case 'materials':
      return values.sort(byIndex(MATERIAL_GROUPS.map((g) => g.label)));
    case 'styles':
      return values.sort(byIndex(STYLE_ORDER));
    case 'genders':
      return values.sort(byIndex(GENDER_ORDER));
    default:
      // Varumärke och Butik: flest produkter först, sedan alfabetiskt.
      return values.sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b, 'sv'));
  }
}

/**
 * Värdena i en fasett med antal träffar: produkter som klarar alla andra val
 * och har värdet. Värden med 0 träffar döljs, valda visas alltid.
 */
export function facetValueCounts(
  products: readonly Product[],
  state: ProductFilterState,
  facet: ListFacet,
  offers: readonly Offer[],
  retailers: readonly Retailer[],
): FacetValue[] {
  const all = new Set<string>();
  const totals = new Map<string, number>();
  for (const p of products) {
    for (const v of facetValues(p, facet, offers)) {
      all.add(v);
      totals.set(v, (totals.get(v) ?? 0) + 1);
    }
  }
  const selected = state[facet] as string[];
  const values = sortFacetValues(facet, [...all], totals);
  return values
    .map((value) => ({
      value,
      label: facetLabel(facet, value, retailers),
      count: countFor(products, { ...state, [facet]: [value] }, offers),
      total: totals.get(value) ?? 0,
    }))
    .filter((v) => v.count > 0 || selected.includes(v.value));
}

/** Antal träffar om ett enskilt villkor sätts (skick, lager, nedsatt, index). */
export function countWith(
  products: readonly Product[],
  state: ProductFilterState,
  patch: Partial<ProductFilterState>,
  offers: readonly Offer[],
): number {
  return countFor(products, { ...state, ...patch }, offers);
}

export type FacetAvailability = {
  /** Både nytt och begagnat finns. */
  condition: boolean;
  /** Minst två skickgrader bland de begagnade erbjudandena. */
  grades: boolean;
  /** Minst två olika priser. */
  price: boolean;
  /** Minst en produkt med index och minst en utan, eller olika nivåer. */
  sustainability: boolean;
  /** Listfasetterna med minst två värden, i visningsordning för listans kategori. */
  lists: ListFacet[];
  /** Prisets ytterlägen (för reglaget), avrundade till hundratal. */
  priceBounds: { min: number; max: number };
};

/** Listfasetternas ordning: mode först Storlek, Färg och Kön; hem först Material, Färg och Mått. Storlek alltid före Mått (brief 109). */
export function facetOrder(fashion: boolean): ListFacet[] {
  return fashion
    ? ['sizes', 'dimensions', 'colors', 'genders', 'materials', 'brands', 'retailers', 'styles']
    : ['materials', 'colors', 'sizes', 'dimensions', 'brands', 'retailers', 'styles', 'genders'];
}

/**
 * Vilka filter som har minst två värden i listan. Ordningen följer kategorin:
 * mode först Storlek, Färg och Kön; hem först Material och Färg.
 */
export function availableFacets(
  products: readonly Product[],
  opts: { hideBrandAndStore?: boolean } = {},
  offers: readonly Offer[],
): FacetAvailability {
  const ids = new Set(products.map((p) => p.id));
  const own = offers.filter((o) => ids.has(o.productId));
  const distinct = (facet: ListFacet) => new Set(products.flatMap((p) => facetValues(p, facet, offers))).size;
  const fashion = products.filter((p) => p.category === 'kläder').length >= products.length / 2;
  const order = facetOrder(fashion);
  // Produkter som inte längre säljs (brief 111) har inget pris.
  const prices = products.filter((p) => !p.unavailable).map((p) => p.price);
  const scores = new Set(products.map((p) => (p.sustainabilityScore === undefined ? 0 : p.sustainabilityScore >= 4 ? 4 : p.sustainabilityScore >= 3 ? 3 : 1)));
  return {
    condition: own.some((o) => o.condition === 'new') && own.some((o) => o.condition === 'used'),
    grades:
      new Set(own.flatMap((o) => (o.conditionGrade && VISIBLE_CONDITION_GRADES.includes(o.conditionGrade) ? [o.conditionGrade] : []))).size >= 2,
    price: new Set(prices).size >= 2,
    sustainability: scores.size >= 2,
    lists: order.filter(
      (f) => distinct(f) >= 2 && !(opts.hideBrandAndStore && (f === 'brands' || f === 'retailers')),
    ),
    priceBounds: {
      min: prices.length ? Math.floor(Math.min(...prices) / 100) * 100 : 0,
      max: prices.length ? Math.ceil(Math.max(...prices) / 100) * 100 : 0,
    },
  };
}

/** Ett snabbval i filterraden. `apply` växlar valet, `selected` läser det. */
export type QuickPick = {
  key: string;
  label: string;
  selected: (s: ProductFilterState) => boolean;
  toggle: (s: ProductFilterState) => ProductFilterState;
};

const toggleIn = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

function listPick<K extends 'genders' | 'types' | 'categories' | 'brands'>(
  field: K,
  value: ProductFilterState[K][number],
  label: string,
): QuickPick {
  return {
    key: `${field}:${value}`,
    label,
    selected: (s) => (s[field] as readonly string[]).includes(value),
    toggle: (s) => ({ ...s, [field]: toggleIn(s[field] as readonly string[], value) }),
  };
}

const USED_PICK: QuickPick = {
  key: 'used',
  label: 'Begagnat',
  selected: (s) => s.condition === 'used',
  toggle: (s) => ({ ...s, condition: s.condition === 'used' ? 'all' : 'used', grades: s.condition === 'used' ? [] : s.grades }),
};
const SALE_PICK: QuickPick = {
  key: 'onSale',
  label: 'Nedsatt',
  selected: (s) => s.onSale,
  toggle: (s) => ({ ...s, onSale: !s.onSale }),
};
const STOCK_PICK: QuickPick = {
  key: 'inStock',
  label: 'I lager',
  selected: (s) => s.inStock,
  toggle: (s) => ({ ...s, inStock: !s.inStock }),
};

/** Kategorivyns nivå 3: kön för Kläder, typ för Möbler och Elektronik, kategori för Begagnat. */
export type CategoryLevel = 'gender' | 'type' | 'category';

/**
 * Snabbvalen (wireframes.md §10): i Kategorivy först nivå 3, sedan Begagnat,
 * Nedsatt och I lager, och utanför Kategorivy de vanligaste märkena (högst fyra,
 * `topBrands` i den ordningen). Kategorivy med underkategorier som kort
 * (`brandPicks`, brief 108) har märkena i stället för nivå 3. Vilka som visas
 * avgör keepPicks.
 */
export function pickCandidates(
  screen: FilterScreen,
  opts: { level?: CategoryLevel; hideBrands?: boolean; topBrands?: readonly string[]; brandPicks?: boolean } = {},
): QuickPick[] {
  const picks: QuickPick[] = [];
  if (screen === 'category' && opts.level) {
    if (opts.level === 'gender') {
      GENDER_ORDER.forEach((g) => picks.push(listPick('genders', g, GENDER_LABEL[g])));
    } else if (opts.level === 'type') {
      (Object.keys(TYPE_LABEL) as FurnitureType[]).forEach((t) => picks.push(listPick('types', t, TYPE_LABEL[t])));
    } else {
      (Object.keys(CATEGORY_LABEL) as ProductCategory[]).forEach((c) => picks.push(listPick('categories', c, CATEGORY_LABEL[c])));
    }
  }
  picks.push(USED_PICK, SALE_PICK, STOCK_PICK);
  if ((screen !== 'category' || opts.brandPicks) && !opts.hideBrands) {
    (opts.topBrands ?? []).slice(0, 4).forEach((brand) => picks.push(listPick('brands', brand, brand)));
  }
  return picks;
}

/**
 * Bara snabbval som ger träffar i listan och inte redan gäller alla: antalet
 * räknas från ett tomt filter med bara snabbvalet (`countOf`). Valda visas alltid.
 */
export function keepPicks(
  picks: QuickPick[],
  state: ProductFilterState,
  countOf: (pick: QuickPick) => number,
  total: number,
): QuickPick[] {
  return picks.filter((pick) => {
    if (pick.selected(state)) return true;
    const n = countOf(pick);
    return n > 0 && n < total;
  });
}

/** Snabbvalen räknade på en lista i telefonen (egna listor). */
export function quickPicks(
  products: readonly Product[],
  screen: FilterScreen,
  opts: { level?: CategoryLevel; state?: ProductFilterState; hideBrands?: boolean } = {},
  offers: readonly Offer[],
): QuickPick[] {
  const counts = new Map<string, number>();
  products.forEach((p) => counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1));
  const topBrands = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'sv'))
    .slice(0, 4)
    .map(([brand]) => brand);
  return keepPicks(
    pickCandidates(screen, { level: opts.level, hideBrands: opts.hideBrands, topBrands }),
    opts.state ?? EMPTY_FILTER_STATE,
    (pick) => countFor(products, pick.toggle(EMPTY_FILTER_STATE), offers),
    products.length,
  );
}

/** Ett valt värde (för raden och "Valda filter" i sheeten). `remove` tar bort just det. */
export type SelectedFilter = { key: string; label: string; remove: (s: ProductFilterState) => ProductFilterState };

export function priceLabel(min?: number, max?: number): string {
  if (min !== undefined && max !== undefined) return `${formatPrice(min)}–${formatPrice(max)} kr`;
  if (max !== undefined) return `Under ${formatPrice(max)} kr`;
  return `Över ${formatPrice(min ?? 0)} kr`;
}

/** Alla valda värden i visningsordning. Snabbvalen ingår (raden filtrerar bort dem själv). */
export function selectedFilters(state: ProductFilterState, retailers: readonly Retailer[]): SelectedFilter[] {
  const out: SelectedFilter[] = [];
  const list = <K extends ListFacet | 'types' | 'categories'>(field: K, label: (v: string) => string) =>
    (state[field] as string[]).forEach((v) =>
      out.push({
        key: `${field}:${v}`,
        label: label(v),
        remove: (s) => ({ ...s, [field]: (s[field] as string[]).filter((x) => x !== v) }),
      }),
    );
  list('categories', (v) => CATEGORY_LABEL[v as ProductCategory] ?? v);
  list('types', (v) => TYPE_LABEL[v as FurnitureType] ?? v);
  list('genders', (v) => GENDER_LABEL[v as ClothingGender] ?? v);
  if (state.condition !== 'all') {
    out.push({ key: state.condition === 'used' ? 'used' : 'condition:new', label: state.condition === 'used' ? 'Begagnat' : 'Ny', remove: (s) => ({ ...s, condition: 'all', grades: [] }) });
  }
  state.grades.forEach((g) =>
    out.push({ key: `grade:${g}`, label: conditionGradeChipLabel(g), remove: (s) => ({ ...s, grades: s.grades.filter((x) => x !== g) }) }),
  );
  if (state.priceMin !== undefined || state.priceMax !== undefined) {
    out.push({ key: 'price', label: priceLabel(state.priceMin, state.priceMax), remove: (s) => ({ ...s, priceMin: undefined, priceMax: undefined }) });
  }
  if (state.onSale) out.push({ key: 'onSale', label: 'Nedsatt', remove: (s) => ({ ...s, onSale: false }) });
  if (state.inStock) out.push({ key: 'inStock', label: 'I lager', remove: (s) => ({ ...s, inStock: false }) });
  list('sizes', (v) => `Storlek ${sizeLabel(v)}`);
  list('dimensions', (v) => `${dimensionLabel(v)} cm`);
  list('colors', (v) => v);
  list('materials', (v) => v);
  list('brands', (v) => v);
  list('retailers', (v) => retailers.find((r) => r.id === v)?.name ?? v);
  list('styles', (v) => v);
  if (state.minIndex !== undefined) {
    out.push({ key: 'minIndex', label: `Index ${state.minIndex} eller högre`, remove: (s) => ({ ...s, minIndex: undefined }) });
  }
  return out;
}

/** Antal valda filter (märket på Filter-pillen). */
export function selectedCount(state: ProductFilterState): number {
  // Antalet behöver inga butiksnamn.
  return selectedFilters(state, []).length;
}

/**
 * Idékortets urval i Sökresultat (brief 77): maxpris och material blir vanliga
 * valda filter som går att ändra; kategori, typ, stil och nyheter är listans
 * urval (det finns inga sådana filter i sheeten).
 */
export function ideaFilterState(filter: IdeaFilter): { base: IdeaFilter; state: ProductFilterState } {
  const { maxPrice, material, ...base } = filter;
  const materials = material ? MATERIAL_GROUPS.filter((g) => g.match.test(material)).map((g) => g.label) : [];
  return { base, state: { ...EMPTY_FILTER_STATE, priceMax: maxPrice, materials } };
}

/**
 * Filtertillstånd från JSON (brief 79: dialogens tolkning som vanliga valda
 * filter, t.ex. `{"priceMax":1500,"colors":["Svart"],"inStock":true}`). Okända
 * fält och fel typer ignoreras; resten är tomt.
 */
export function parseFilterState(json: string): ProductFilterState {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return EMPTY_FILTER_STATE;
  }
  if (typeof raw !== 'object' || raw === null) return EMPTY_FILTER_STATE;
  const r = raw as Record<string, unknown>;
  const out: ProductFilterState = { ...EMPTY_FILTER_STATE };
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  if (r.condition === 'new' || r.condition === 'used') out.condition = r.condition;
  out.grades = strings(r.grades).filter((g): g is OfferConditionGrade =>
    VISIBLE_CONDITION_GRADES.includes(g as OfferConditionGrade),
  );
  for (const key of ['sizes', 'dimensions', 'colors', 'materials', 'brands', 'retailers', 'styles', 'genders', 'types', 'categories'] as const) {
    (out as unknown as Record<string, unknown>)[key] = strings(r[key]);
  }
  if (typeof r.priceMin === 'number') out.priceMin = r.priceMin;
  if (typeof r.priceMax === 'number') out.priceMax = r.priceMax;
  if (r.inStock === true) out.inStock = true;
  if (r.onSale === true) out.onSale = true;
  if (r.minIndex === 3 || r.minIndex === 4) out.minIndex = r.minIndex;
  return out;
}
