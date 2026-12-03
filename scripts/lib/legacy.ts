/// <reference types="node" />
// Den gamla logiken i telefonen (före brief 95–96), flyttad hit som facit för
// db:verify: listmotorn och Hem/Följer-funktionerna i databasen ska ge samma
// resultat. Appen använder inte den här filen.
import type { Area, Collection, IdeaFilter, Offer, Retailer } from '../../types/catalog';
import type { Product } from '../../types/product';
import { SEARCH_STOPWORDS, SEARCH_SYNONYMS } from '../../data/searchSynonyms';
import { getRetailer } from '../../lib/catalog';
import { getPersonCollections } from '../../lib/collections';
import type { FollowState } from '../../lib/followFeed';
import type { ProductFilter } from '../../lib/productFilters';

/** Det flödet räknar på (en del av katalogen från lib/db). */
export type FeedCatalog = {
  products: readonly Product[];
  offers: readonly Offer[];
  retailers: readonly Retailer[];
  areas: readonly Area[];
  allCollections: readonly Collection[];
  peopleCollections: readonly Collection[];
};

/** Om produkten finns begagnad (för en signal på korten senare). */
function hasUsedOffer(productId: string, offers: readonly Offer[]): boolean {
  return offers.some((o) => o.productId === productId && o.condition === 'used');
}

/**
 * Produkter för en återförsäljare: för ett varumärke alla produkter med det
 * märket, för en butik eller tjänst alla produkter den har erbjudanden på.
 */
function getProductsForRetailer(
  retailerId: string,
  products: readonly Product[],
  offers: readonly Offer[],
  retailers: readonly Retailer[],
): Product[] {
  const retailer = getRetailer(retailerId, retailers);
  if (!retailer) return [];
  if (retailer.retailerType === 'brand') {
    return products.filter((p) => p.brand === retailer.brandName);
  }
  const ids = new Set(offers.filter((o) => o.retailerId === retailerId).map((o) => o.productId));
  return products.filter((p) => ids.has(p.id));
}

/** Produkter i en samling (varumärke, stil eller utvalda produkter). */
function getProductsForCollection(
  collection: Collection,
  products: readonly Product[],
): Product[] {
  const { filter } = collection;
  if (filter.type === 'products') return products.filter((p) => filter.ids.includes(p.id));
  return filter.type === 'brand'
    ? products.filter((p) => p.brand === filter.value)
    : products.filter((p) => p.style === filter.value);
}

/** Produkter i ett område: kategori, stilar och/eller möbeltyper (alla villkor som anges). */
function getProductsForArea(area: Area, products: readonly Product[]): Product[] {
  return getProductsForFilter(area.filter, products);
}

/**
 * Produkter för ett urval (område eller idé, brief 53): alla villkor som anges
 * måste gälla. Pris är kortets pris (lägsta nya, annars lägsta begagnade).
 */
function getProductsForFilter(filter: IdeaFilter, products: readonly Product[]): Product[] {
  const { category, styles, types, newOnly, maxPrice, material } = filter;
  const mat = material?.toLowerCase();
  return products.filter(
    (p) =>
      (!category || p.category === category) &&
      (!styles || styles.includes(p.style)) &&
      (!types || (p.type !== undefined && types.includes(p.type))) &&
      (!newOnly || !!p.isNew) &&
      (maxPrice === undefined || p.price <= maxPrice) &&
      (!mat || !!p.facts?.material?.toLowerCase().includes(mat)),
  );
}

function getCollectionProducts(collection: Collection, products: readonly Product[]): Product[] {
  return getProductsForCollection(collection, products);
}

// Hur många av en samlings produkter som är märkta isNew: den bästa
// approximationen av "senast tillkommet innehåll" (används för att sortera
// "Du följer" så samlingen med mest nytt innehåll visas först).
function getCollectionNewCount(collection: Collection, products: readonly Product[]): number {
  return getCollectionProducts(collection, products).filter((p) => p.isNew).length;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9åäöéü]+/)
    .filter((w) => w.length > 0 && !SEARCH_STOPWORDS.has(w));
}

/** Ordet, dess enkla grundformer och synonymerna: någon av dem ska finnas i texten. */
function variants(word: string): string[] {
  const out = new Set<string>([word]);
  for (const s of SUFFIXES) {
    if (word.endsWith(s) && word.length - s.length >= MIN_STEM) out.add(word.slice(0, -s.length));
  }
  for (const v of [...out]) for (const syn of SEARCH_SYNONYMS[v] ?? []) out.add(syn);
  return [...out];
}

function haystack(p: Product): string {
  return [p.name, p.brand, p.type, p.category, p.style, p.facts?.material]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function searchProducts(text: string, products: readonly Product[]): Product[] {
  const words = tokenize(text);
  if (words.length === 0) return [];
  const wordVariants = words.map(variants);
  return products
    .map((p, i) => {
      const hay = haystack(p);
      const name = p.name.toLowerCase();
      const all = wordVariants.every((vs) => vs.some((v) => hay.includes(v)));
      const inName = wordVariants.filter((vs) => vs.some((v) => name.includes(v))).length;
      return { p, i, all, inName };
    })
    .filter((x) => x.all)
    .sort((a, b) => b.inName - a.inName || a.i - b.i)
    .map((x) => x.p);
}

// Vanliga svenska och engelska böjningsändelser (plural, "svarta"), längst först.
const SUFFIXES = ['arna', 'erna', 'orna', 'ar', 'er', 'or', 'na', 'a', 's'];

const MIN_STEM = 3;

/**
 * (a) Produkter från allt man följer: samlingar (även varumärkens filtersamlingar),
 * varumärken och butiker (butiker via erbjudanden), områden och personers samlingar.
 */
function getFollowedProducts({ followedKeys, followedPeopleIds }: FollowState, catalog: FeedCatalog): Product[] {
  const { products, offers, retailers, areas, allCollections, peopleCollections } = catalog;
  const out = new Map<string, Product>();
  const add = (list: Product[]) => list.forEach((p) => out.set(p.id, p));
  for (const key of followedKeys) {
    const area = areas.find((a) => a.id === key);
    if (area) {
      add(getProductsForArea(area, products));
      continue;
    }
    const collection = allCollections.find((c) => c.id === key);
    if (collection) {
      add(getProductsForCollection(collection, products));
      continue;
    }
    if (getRetailer(key, retailers)) add(getProductsForRetailer(key, products, offers, retailers));
  }
  for (const personId of followedPeopleIds) {
    getPersonCollections(personId, peopleCollections).forEach((c) => add(getProductsForCollection(c, products)));
  }
  return [...out.values()];
}

/**
 * (b) Inspiration: produkter som inte kommer från en följd källa men delar
 * kategori, typ eller stil med något följt.
 */
function getInspirationProducts(followed: readonly Product[], products: readonly Product[]): Product[] {
  const ids = new Set(followed.map((p) => p.id));
  const categories = new Set(followed.map((p) => p.category));
  const styles = new Set(followed.map((p) => p.style));
  const types = new Set(followed.map((p) => p.type).filter(Boolean));
  return products.filter(
    (p) => !ids.has(p.id) && (categories.has(p.category) || styles.has(p.style) || (!!p.type && types.has(p.type))),
  );
}

/** Liten deterministisk slump (mulberry32): samma frö ger samma ordning vid omritning. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Flödet: följt och inspiration var för sig i slumpad ordning, sedan blandade
 * jämnt (följt/inspiration turas om, med slumpad start), ingen produkt två gånger.
 * Det som blir över när den ena tar slut läggs sist.
 */
function buildFollowFeed(state: FollowState, seed: number, catalog: FeedCatalog, limit = FEED_LIMIT): Product[] {
  const rand = random(seed);
  const followed = getFollowedProducts(state, catalog);
  const a = shuffle(followed, rand);
  const b = shuffle(getInspirationProducts(followed, catalog.products), rand);
  const out: Product[] = [];
  let takeA = rand() < 0.5;
  while ((a.length || b.length) && out.length < limit) {
    const next = (takeA && a.length) || !b.length ? a.shift() : b.shift();
    if (next) out.push(next);
    takeA = !takeA;
  }
  return out;
}


const FEED_LIMIT = 40;

/**
 * Om en produkt matchar filtret. Begagnat = har begagnat erbjudande (samma regel
 * som Sökresultat och kategorin Begagnat); område = områdets urval.
 */
function matchesFilter(
  product: Product,
  filter: ProductFilter,
  areas: readonly Area[],
  offers: readonly Offer[],
): boolean {
  switch (filter.kind) {
    case 'all':
      return true;
    case 'category':
      return product.category === filter.category;
    case 'used':
      return hasUsedOffer(product.id, offers);
    case 'area': {
      const area = areas.find((a) => a.id === filter.areaId);
      return !!area && getProductsForArea(area, [product]).length > 0;
    }
  }
}

/** Produkterna som matchar filtret, i samma ordning. */
function filterProducts(
  products: readonly Product[],
  filter: ProductFilter,
  areas: readonly Area[],
  offers: readonly Offer[],
): Product[] {
  return products.filter((p) => matchesFilter(p, filter, areas, offers));
}

export {
  buildFollowFeed,
  filterProducts,
  getCollectionNewCount,
  getCollectionProducts,
  getProductsForArea,
  getProductsForRetailer,
  searchProducts,
};
