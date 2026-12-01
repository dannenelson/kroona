// Hjälpare för samlingar (flyttade från data/collections.ts i brief 87). Rena
// funktioner: datan (från lib/db) tas som argument.
import type { Collection, Person, Retailer } from '../types/catalog';
import type { Product } from '../types/product';
import { getProductsForCollection, getProductsForRetailer } from './catalog';
import type { Offer } from '../types/catalog';

type Curators = { retailers: readonly Retailer[]; people: readonly Person[] };

/**
 * Kuratorn som visas i "Av …" (brief 29, 37): Kroona, varumärkets namn eller
 * personens namn, med id för att kunna öppna Partnerdetalj respektive profil.
 */
export function getCurator(
  collection: Collection,
  { retailers, people }: Curators,
): { name: string; retailerId?: string; personId?: string } {
  const { curator } = collection;
  if (curator.kind === 'retailer' && curator.id) {
    const r = retailers.find((x) => x.id === curator.id);
    if (r) return { name: r.name, retailerId: r.id };
  }
  if (curator.kind === 'user' && curator.id) {
    const p = people.find((x) => x.id === curator.id);
    if (p) return { name: p.name, personId: p.id };
  }
  return { name: 'Kroona' };
}

/** En persons publika samlingar (hyllan "Samlingar" på profilvyn). */
export function getPersonCollections(personId: string, peopleCollections: readonly Collection[]): Collection[] {
  return peopleCollections.filter((c) => c.curator.kind === 'user' && c.curator.id === personId);
}

/** Ett varumärkes egna kollektioner (hyllan "Samlingar" på Partnerdetalj). */
export function getRetailerCollections(retailerId: string, retailerCollections: readonly Collection[]): Collection[] {
  return retailerCollections.filter((c) => c.curator.kind === 'retailer' && c.curator.id === retailerId);
}

/** Varumärkets äldre filtersamling (t.ex. J.Lindeberg), om den finns. */
export function getBrandFilterCollection(
  retailerId: string,
  retailers: readonly Retailer[],
  collections: readonly Collection[],
): Collection | undefined {
  const brand = retailers.find((r) => r.id === retailerId)?.brandName;
  return collections.find((c) => c.filter.type === 'brand' && c.filter.value === brand);
}

/** Återförsäljaren bakom en varumärkessamling (för att öppna Partnerdetalj). */
export function getRetailerIdForBrandCollection(collection: Collection, retailers: readonly Retailer[]): string | undefined {
  const { filter } = collection;
  if (filter.type !== 'brand') return undefined;
  return retailers.find((r) => r.retailerType === 'brand' && r.brandName === filter.value)?.id;
}

/**
 * Varumärkets omslagsbild: `Retailer` har ingen egen bild, så varumärkes-
 * samlingens bild används om den finns, annars första produktens.
 */
export function getRetailerCoverImage(
  retailerId: string,
  data: { retailers: readonly Retailer[]; collections: readonly Collection[]; products: readonly Product[]; offers: readonly Offer[] },
): string | undefined {
  return (
    getBrandFilterCollection(retailerId, data.retailers, data.collections)?.imageUrl ??
    getProductsForRetailer(retailerId, data.products, data.offers, data.retailers)[0]?.imageUrl
  );
}

/**
 * Nyckeln i följ-lagringen för ett varumärke (följ-målet `{ kind: 'retailer' }`).
 * Finns varumärkets äldre filtersamling används dess id, så att Partnerdetalj,
 * "Du följer" och Följer visar samma läge; annars återförsäljarens id.
 */
export function getRetailerFollowKey(
  retailerId: string,
  retailers: readonly Retailer[],
  collections: readonly Collection[],
): string {
  return getBrandFilterCollection(retailerId, retailers, collections)?.id ?? retailerId;
}

export function getCollectionProducts(collection: Collection, products: readonly Product[]): Product[] {
  return getProductsForCollection(collection, products);
}

// Hur många av en samlings produkter som är märkta isNew: den bästa
// approximationen av "senast tillkommet innehåll" (används för att sortera
// "Du följer" så samlingen med mest nytt innehåll visas först).
export function getCollectionNewCount(collection: Collection, products: readonly Product[]): number {
  return getCollectionProducts(collection, products).filter((p) => p.isNew).length;
}
