// Segmentet Samlingar | Önskelistor i Sparat (brief 83): valet hålls under
// sessionen (inte lagrat). Brief 137: "Visa" efter att man gått med i en delad
// lista byter till Önskelistor, också när Sparat redan är monterat.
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
