// "Inkl. frakt" på Produktdetalj (brief 115): ett val för alla produkter, sparat
// lokalt på enheten (AsyncStorage). Delat mellan öppna skärmar, så att en
// produkt under i stacken visar samma val när man går tillbaka.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@kroona/includeShipping';
let value = false;
let loaded = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  if (!loaded) {
    loaded = true;
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === '1') {
          value = true;
          listeners.forEach((l) => l());
        }
      })
      .catch(() => {});
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function set(next: boolean) {
  value = next;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, next ? '1' : '0').catch(() => {});
}

export function useIncludeShipping(): [boolean, (next: boolean) => void] {
  return [useSyncExternalStore(subscribe, () => value), set];
}
