// Engångsimport av användardatan i AsyncStorage till det anonyma kontot
// (brief 88; fas05-datamodell, Del 2, beslut 4). Körs när en session finns och
// flaggan saknas. Allt är idempotent: misslyckas något halvvägs sätts inte
// flaggan och nycklarna ligger kvar, och nästa start försöker igen utan dubbletter.
//
// Arkivet, temat, notiserna och senast öppnade samling rörs inte.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { UserCollection } from '../../types/catalog';
import { createOwnCollection, fetchFollows, setCollectionItems, setFollowed, setSaved } from './userData';

export const MIGRATED_FLAG = '@kroona/migratedToSupabase.v1';

const KEYS = {
  saved: '@kroona/savedProductIds',
  collections: '@kroona/userCollections',
  followed: '@kroona/followedCollectionIds',
  people: '@kroona/followedPeopleIds',
} as const;

function parseList(raw: string | null): string[] | null {
  if (raw === null) return null;
  const value = JSON.parse(raw);
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];
}

/** Lagrad data före brief 75 saknar `kind`; önskelistor är alltid privata. */
function normalize(c: Omit<UserCollection, 'kind'> & { kind?: UserCollection['kind'] }): UserCollection {
  const kind = c.kind ?? 'collection';
  return { ...c, kind, visibility: kind === 'wishlist' ? 'private' : c.visibility };
}

/**
 * Importerar om det behövs. Returnerar när datan finns i Supabase (eller när
 * det inte fanns något att importera). Kastar vid fel; anroparen försöker igen senare.
 */
export async function importLocalData(userId: string): Promise<void> {
  if ((await AsyncStorage.getItem(MIGRATED_FLAG)) === userId) return;

  const entries = Object.fromEntries(await AsyncStorage.multiGet(Object.values(KEYS)));
  const saved = parseList(entries[KEYS.saved]) ?? [];
  const followed = parseList(entries[KEYS.followed]);
  const people = parseList(entries[KEYS.people]) ?? [];
  const rawCollections = entries[KEYS.collections];
  const collections = rawCollections
    ? (JSON.parse(rawCollections) as Parameters<typeof normalize>[0][]).map(normalize)
    : [];

  // Sparade produkter i samma ordning: en i taget, så att saved_at stiger.
  // Redan sparade ändras inte (ignoreDuplicates), så ordningen står kvar vid omförsök.
  for (const slug of saved) await setSaved(userId, slug, true);

  // Egna listor med innehåll i samma ordning (slugs som inte finns hoppas över).
  for (const c of collections) {
    await createOwnCollection(userId, c);
    await setCollectionItems(userId, c.id, c.productIds);
  }

  // Följningar. Fanns listan lokalt är den sanningen: förvalda som användaren
  // hade slutat följa tas bort, så att inget ändras. Saknades den behålls de
  // förvalda som triggern lade in när kontot skapades.
  // En i taget, så att created_at stiger och ordningen (t.ex. områdespillarna på Följer) står kvar.
  if (followed) {
    for (const key of followed) await setFollowed(userId, [key], true);
    const current = await fetchFollows(userId);
    const unfollowed = current.keys.filter((k) => !followed.includes(k));
    if (unfollowed.length) await setFollowed(userId, unfollowed, false);
  }
  for (const person of people) await setFollowed(userId, [person], true);

  // Klart: flaggan sätts (med kontots id) och först därefter tas nycklarna bort.
  await AsyncStorage.setItem(MIGRATED_FLAG, userId);
  await AsyncStorage.multiRemove(Object.values(KEYS));
}

/** Sant om flaggan är satt för kontot (ingen import behövs). */
export async function isImported(userId: string): Promise<boolean> {
  return (await AsyncStorage.getItem(MIGRATED_FLAG)) === userId;
}
