// Det man följer, uppdelat per typ (brief 127): Sparat → Följer och Visa alla.
// Ren funktion, all data som argument (kontrolleras av db:verify).
import { getBrandOrRetailerPage, type Brand } from './brandPages';
import { getRetailerIdForBrandCollection } from './collections';
import type { Area, Collection, Person, Retailer } from '../types/catalog';

export type FollowType = 'brands' | 'stores' | 'people' | 'areas' | 'collections';

/** Sektionernas ordning och rubriker. */
export const FOLLOW_TYPES: readonly { type: FollowType; title: string }[] = [
  { type: 'brands', title: 'Varumärken' },
  { type: 'stores', title: 'Butiker' },
  { type: 'people', title: 'Personer' },
  { type: 'areas', title: 'Områden' },
  { type: 'collections', title: 'Samlingar' },
];

/** Ett företag man följer, med nycklarna det följs med (oftast en). */
export type FollowedCompany = { page: Retailer; keys: string[] };

export type FollowedByType = {
  brands: FollowedCompany[];
  stores: FollowedCompany[];
  people: Person[];
  areas: Area[];
  collections: Collection[];
};

type Catalog = {
  brands: readonly Brand[];
  retailers: readonly Retailer[];
  /** Alla publika samlingar. */
  collections: readonly Collection[];
  areas: readonly Area[];
  people: readonly Person[];
};

/**
 * Följ-nycklarna (äldst först, som i databasen) → listor per typ, senast följd
 * först. Ett företag visas en gång, under sin typ: ett varumärke (följt direkt
 * eller via sin varumärkessamling) under Varumärken, butiker och
 * andrahandstjänster under Butiker.
 */
export function groupFollows(keys: readonly string[], peopleIds: readonly string[], catalog: Catalog): FollowedByType {
  const companies = new Map<string, FollowedCompany>();
  const areas: Area[] = [];
  const collections: Collection[] = [];
  for (const key of [...keys].reverse()) {
    const area = catalog.areas.find((a) => a.id === key);
    if (area) {
      areas.push(area);
      continue;
    }
    const collection = catalog.collections.find((c) => c.id === key);
    if (collection && collection.filter.type !== 'brand') {
      collections.push(collection);
      continue;
    }
    const id = collection ? getRetailerIdForBrandCollection(collection, catalog.retailers) : key;
    const page = id ? getBrandOrRetailerPage(id, catalog.retailers, catalog.brands) : undefined;
    if (!page) continue;
    const known = companies.get(page.id);
    if (known) known.keys.push(key);
    else companies.set(page.id, { page, keys: [key] });
  }
  const all = [...companies.values()];
  return {
    brands: all.filter((c) => c.page.retailerType === 'brand'),
    stores: all.filter((c) => c.page.retailerType !== 'brand'),
    people: [...peopleIds].reverse().flatMap((id) => catalog.people.find((p) => p.id === id) ?? []),
    areas,
    collections,
  };
}
