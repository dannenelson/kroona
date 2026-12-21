// Lokal data som hör till kontot på enheten (brief 90). Rensas vid utloggning
// och radering, så att appen ser ut som för en ny gäst. Temat och vyvalet i
// Sparat ligger kvar (de hör till enheten, inte kontot).
import AsyncStorage from '@react-native-async-storage/async-storage';

export const ACCOUNT_LOCAL_KEYS = [
  // Arkivet: dialoger och sökningar (och den äldre nyckeln för sökningar).
  '@kroona/archive',
  '@kroona/recentSearches',
  // Senast öppnade samling ("Fortsätt där du var").
  '@kroona/lastOpenedCollection',
  '@kroona/lastOpenedCollectionAt',
  // Senast använda delade önskelista (samma hylla).
  '@kroona/lastOpenedShared',
  '@kroona/lastOpenedSharedAt',
  // Flaggan från importen (brief 88).
  '@kroona/migratedToSupabase.v1',
  // Användardata från före brief 88, om den ligger kvar: en ny gäst ska aldrig
  // få den förra användarens data via importen.
  '@kroona/savedProductIds',
  '@kroona/userCollections',
  '@kroona/followedCollectionIds',
  '@kroona/followedPeopleIds',
] as const;

const listeners = new Set<() => void>();

/** Anropas när den lokala datan rensats, så att kontexterna nollställer sitt minne. */
export function onLocalReset(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function resetLocalData(): Promise<void> {
  await AsyncStorage.multiRemove([...ACCOUNT_LOCAL_KEYS]);
  listeners.forEach((l) => l());
}

/** Nycklar som inte används längre och tas bort vid start (brief 91: den mjuka frågan i Sparat). */
const OBSOLETE_KEYS = ['@kroona/loginPromptDismissed'];

export function removeObsoleteKeys(): void {
  AsyncStorage.multiRemove(OBSOLETE_KEYS).catch((error) => console.warn('Kunde inte ta bort gamla nycklar', error));
}
