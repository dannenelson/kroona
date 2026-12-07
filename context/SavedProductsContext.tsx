// Sparade produkter. Sedan brief 88 ligger de i Supabase (saved_products) för
// det anonyma eller inloggade kontot; samma API mot komponenterna som förut.
// Ändringar visas direkt och rullas tillbaka med snackbar om de inte sparas.
import React, { createContext, useContext, useMemo } from 'react';
import { Product } from '../types/product';
import { byCatalogOrder } from '../lib/db/map';
import { useProductsBySlugs } from '../lib/db/hooks';
import { fetchSaved, setSaved } from '../lib/db/userData';
import { userKeys, useUserMutation, useUserQuery } from '../lib/db/userHooks';

type SavedProductsContextValue = {
  /** Katalogens ordning. */
  savedProducts: Product[];
  /** I den ordning de sparades, äldst först (brief 78: sorteringen Senast sparad). */
  savedProductsInOrder: Product[];
  isSaved: (id: string) => boolean;
  toggleSaved: (id: string) => void;
};

const SavedProductsContext = createContext<SavedProductsContextValue | null>(null);

const NONE: string[] = [];

export function SavedProductsProvider({ children }: { children: React.ReactNode }) {
  // Slugs i den ordning de sparades.
  const { data: savedSlugs, userId } = useUserQuery(userKeys.saved, fetchSaved, NONE);
  const save = useUserMutation(userKeys.saved, userId, NONE, {
    run: (uid, { id, saved }: { id: string; saved: boolean }) => setSaved(uid, id, saved),
    apply: (list, { id, saved }) => (saved ? [...list.filter((s) => s !== id), id] : list.filter((s) => s !== id)),
    revert: (list, { id, saved }) => (saved ? list.filter((s) => s !== id) : [...list, id]),
  });

  const savedSet = useMemo(() => new Set(savedSlugs), [savedSlugs]);
  const isSaved = (id: string) => savedSet.has(id);
  const toggleSaved = (id: string) => save({ id, saved: !savedSet.has(id) });

  // Produkterna slås upp mot databasen via slug (brief 87); slugs som inte
  // längre finns hoppas över tyst. Produkter som inte längre säljs ligger
  // kvar på sin plats (brief 111).
  const { products: savedProductsInOrder } = useProductsBySlugs(savedSlugs, { includeUnavailable: true });
  // Katalogens ordning, som förut.
  const savedProducts = useMemo(
    () => [...savedProductsInOrder].sort(byCatalogOrder),
    [savedProductsInOrder]
  );

  return (
    <SavedProductsContext.Provider value={{ savedProducts, savedProductsInOrder, isSaved, toggleSaved }}>
      {children}
    </SavedProductsContext.Provider>
  );
}

export function useSavedProducts() {
  const context = useContext(SavedProductsContext);
  if (!context) {
    throw new Error('useSavedProducts måste användas inom en SavedProductsProvider');
  }
  return context;
}
