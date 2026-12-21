// Segmentet Samlingar | Önskelistor i Sparat (brief 83): valet hålls under
// sessionen (inte lagrat). Brief 137: "Visa" efter att man gått med i en delad
// lista bytte först till Önskelistor; nu öppnar den fliken Delat med mig (nedan).
import type { UserCollection } from '../types/catalog';

export type ListKind = UserCollection['kind'];

let current: ListKind = 'collection';
const listeners = new Set<(kind: ListKind) => void>();

export function getSavedListKind(): ListKind {
  return current;
}

export function setSavedListKind(kind: ListKind) {
  current = kind;
  listeners.forEach((l) => l(kind));
}

export function onSavedListKind(listener: (kind: ListKind) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Fliken Delat med mig (rättelse efter brief 137): "Visa" i snackbaren efter
// att man gått med i en delad lista öppnar den, också när Sparat är monterat.
let pendingShared = false;
const sharedListeners = new Set<() => void>();

export function showSharedInSaved() {
  pendingShared = true;
  sharedListeners.forEach((l) => l());
}

/** Läser och nollställer en väntande begäran (Sparat monteras efter Visa). */
export function takeSharedRequest(): boolean {
  const was = pendingShared;
  pendingShared = false;
  return was;
}

export function onShowShared(listener: () => void): () => void {
  sharedListeners.add(listener);
  return () => sharedListeners.delete(listener);
}
