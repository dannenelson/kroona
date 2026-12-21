// Egna samlingar och önskelistor (brief 32, 75). Sedan brief 88 ligger de i
// Supabase (collections med owner_user_id, collection_items med position);
// samma API mot komponenterna som förut. Ändringar visas direkt och rullas
// tillbaka med snackbar om de inte sparas.
// "Sparade produkter" (SavedProductsContext, snabbspar) är INTE en samling
// (brief 35): en produkt kan ligga både där och i samlingar, oberoende.
//
// Senast öppnade samling hör till enheten och ligger kvar i AsyncStorage.
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import type { UserCollection, Wish } from '../types/catalog';
import {
  addCollectionItem,
  createOwnCollection,
  deleteOwnCollection,
  fetchOwnCollections,
  newCollectionSlug,
  removeCollectionItem,
  setCollectionItemWish,
  updateOwnCollection,
} from '../lib/db/userData';
import { userKeys, useUserMutation, useUserQuery } from '../lib/db/userHooks';
import { onLocalReset } from '../lib/localData';
import { currentUserId } from '../lib/session';

/** Senast öppnade egna samling (brief 43, hyllan "Fortsätt där du var" på Hem). */
const LAST_OPENED_KEY = '@kroona/lastOpenedCollection';
/** När den senast öppnades (ms), för ordningen i "Fortsätt där du var". Saknas för äldre data. */
const LAST_OPENED_AT_KEY = '@kroona/lastOpenedCollectionAt';
/** Senast använda delade önskelista (databasens id) och när, på samma sätt (2026-12-21). */
const LAST_SHARED_KEY = '@kroona/lastOpenedShared';
const LAST_SHARED_AT_KEY = '@kroona/lastOpenedSharedAt';

/** Id för "Sparade produkter" i routes (`/collection/saved`, samma vy som samlingar). */
export const ALL_SAVED_ID = 'saved';
export const ALL_SAVED_NAME = 'Sparade produkter';

type Changes = { name?: string; visibility?: UserCollection['visibility'] };

type UserCollectionsContextValue = {
  userCollections: UserCollection[];
  getUserCollection: (id: string) => UserCollection | undefined;
  /** Skapar en tom samling eller önskelista (alltid privat) och returnerar dess id. */
  createCollection: (
    name: string,
    visibility: UserCollection['visibility'],
    kind?: UserCollection['kind'],
  ) => string;
  /** Lägger till en produkt i en egen samling (oberoende av Sparade produkter). */
  addProductToCollection: (collectionId: string, productId: string) => void;
  /** Tar bort en produkt ur en egen samling (Lägg till i samling, brief 36). */
  removeProductFromCollection: (collectionId: string, productId: string) => void;
  /** Redigerar namn och/eller synlighet (brief 75; tomt namn ignoreras). */
  updateCollection: (collectionId: string, changes: Changes) => void;
  /** Tar bort en egen samling helt (produkterna finns kvar i katalogen). */
  deleteCollection: (collectionId: string) => void;
  /** Sätter önskemålen på en produkt i en egen önskelista (brief 137). */
  setWish: (collectionId: string, productId: string, wish: Wish) => void;
  /** Senast öppnade egna samling, om den finns kvar (brief 43). */
  lastOpenedCollection: UserCollection | undefined;
  /** Tidpunkt (ms) då den senast öppnades; 0 om den öppnades innan tiden sparades. */
  lastOpenedAt: number;
  /** Anropas när en egen samling öppnas i Samlingsdetalj. */
  markCollectionOpened: (collectionId: string) => void;
  /**
   * Senast använda delade önskelista (databasens id) och när (ms). Hyllan visar
   * den bara om den finns i Delat med mig (lämnad eller avslutad: inget kort).
   */
  lastShared: { id: string; at: number } | null;
  /** Anropas när man går med i en delad önskelista och varje gång den öppnas. */
  markSharedOpened: (collectionUuid: string) => void;
};

const UserCollectionsContext = createContext<UserCollectionsContextValue | null>(null);

const NONE: UserCollection[] = [];

/** Önskelistor är alltid privata. */
const withRules = (c: UserCollection): UserCollection =>
  c.kind === 'wishlist' ? { ...c, visibility: 'private' } : c;

const mapOne = (list: UserCollection[], id: string, f: (c: UserCollection) => UserCollection) =>
  list.map((c) => (c.id === id ? f(c) : c));

export function UserCollectionsProvider({ children }: { children: React.ReactNode }) {
  const { data: collections, userId } = useUserQuery(userKeys.collections, fetchOwnCollections, NONE);
  const [lastOpenedId, setLastOpenedId] = useState<string | null>(null);
  const [lastOpenedAt, setLastOpenedAt] = useState(0);
  const [lastShared, setLastShared] = useState<{ id: string; at: number } | null>(null);

  useEffect(() => {
    AsyncStorage.multiGet([LAST_OPENED_KEY, LAST_OPENED_AT_KEY, LAST_SHARED_KEY, LAST_SHARED_AT_KEY])
      .then(([[, id], [, at], [, sharedId], [, sharedAt]]) => {
        setLastOpenedId(id);
        setLastOpenedAt(Number(at) || 0);
        setLastShared(sharedId ? { id: sharedId, at: Number(sharedAt) || 0 } : null);
      })
      .catch((error) => console.warn('Kunde inte läsa senast öppnade samling', error));
  }, []);

  // Utloggning och radering (brief 90): senast öppnade samling hör till kontot.
  useEffect(
    () =>
      onLocalReset(() => {
        setLastOpenedId(null);
        setLastOpenedAt(0);
        setLastShared(null);
      }),
    [],
  );

  const create = useUserMutation(userKeys.collections, userId, NONE, {
    run: (uid, c: UserCollection) => createOwnCollection(uid, c),
    apply: (list, c) => [...list, c],
    revert: (list, c) => list.filter((x) => x.id !== c.id),
  });
  const addItem = useUserMutation(userKeys.collections, userId, NONE, {
    run: (uid, v: { collectionId: string; productId: string; position: number }) =>
      addCollectionItem(uid, v.collectionId, v.productId, v.position),
    apply: (list, v) =>
      mapOne(list, v.collectionId, (c) =>
        c.productIds.includes(v.productId) ? c : { ...c, productIds: [...c.productIds, v.productId] },
      ),
    revert: (list, v) =>
      mapOne(list, v.collectionId, (c) => ({ ...c, productIds: c.productIds.filter((p) => p !== v.productId) })),
  });
  const removeItem = useUserMutation(userKeys.collections, userId, NONE, {
    run: (uid, v: { collectionId: string; productId: string; index: number }) =>
      removeCollectionItem(uid, v.collectionId, v.productId),
    apply: (list, v) =>
      mapOne(list, v.collectionId, (c) => ({ ...c, productIds: c.productIds.filter((p) => p !== v.productId) })),
    revert: (list, v) =>
      mapOne(list, v.collectionId, (c) => {
        if (c.productIds.includes(v.productId)) return c;
        const productIds = [...c.productIds];
        productIds.splice(v.index, 0, v.productId);
        return { ...c, productIds };
      }),
  });
  const update = useUserMutation(userKeys.collections, userId, NONE, {
    run: (uid, v: { collectionId: string; changes: Changes; before: Changes }) =>
      updateOwnCollection(uid, v.collectionId, v.changes),
    apply: (list, v) => mapOne(list, v.collectionId, (c) => withRules({ ...c, ...v.changes })),
    revert: (list, v) => mapOne(list, v.collectionId, (c) => withRules({ ...c, ...v.before })),
  });
  const remove = useUserMutation(userKeys.collections, userId, NONE, {
    run: (uid, v: { collection: UserCollection; index: number }) => deleteOwnCollection(uid, v.collection.id),
    apply: (list, v) => list.filter((c) => c.id !== v.collection.id),
    revert: (list, v) => {
      if (list.some((c) => c.id === v.collection.id)) return list;
      const next = [...list];
      next.splice(v.index, 0, v.collection);
      return next;
    },
  });

  const DEFAULT_WISH: Wish = { variantId: null, size: null, quantity: 1, note: null };
  const withWish = (c: UserCollection, productId: string, wish: Wish): UserCollection => {
    const wishes = { ...c.wishes };
    if (!wish.variantId && wish.quantity === 1 && !wish.note) delete wishes[productId];
    else wishes[productId] = wish;
    return { ...c, wishes };
  };
  const wish = useUserMutation(userKeys.collections, userId, NONE, {
    run: (uid, v: { collectionId: string; productId: string; wish: Wish; before: Wish }) =>
      setCollectionItemWish(uid, v.collectionId, v.productId, v.wish),
    apply: (list, v) => mapOne(list, v.collectionId, (c) => withWish(c, v.productId, v.wish)),
    revert: (list, v) => mapOne(list, v.collectionId, (c) => withWish(c, v.productId, v.before)),
  });

  const getUserCollection = (id: string) => collections.find((c) => c.id === id);
  // Åtgärderna läser det senaste läget ur cachen, inte renderingens: "Ny
  // samling" skapar listan och lägger direkt till produkten i samma tryck.
  const queryClient = useQueryClient();
  // Kontot just nu (det kan ha bytts vid en inloggning innan omrenderingen, brief 91).
  const latest = () => queryClient.getQueryData<UserCollection[]>(userKeys.collections(currentUserId())) ?? collections;
  const latestOne = (id: string) => latest().find((c) => c.id === id);

  const createCollection = (
    name: string,
    visibility: UserCollection['visibility'],
    kind: UserCollection['kind'] = 'collection',
  ) => {
    const id = newCollectionSlug();
    create(withRules({ id, kind, name: name.trim(), visibility, productIds: [], createdAt: new Date().toISOString() }));
    return id;
  };

  const addProductToCollection = (collectionId: string, productId: string) => {
    const c = latestOne(collectionId);
    if (!c || c.productIds.includes(productId)) return;
    addItem({ collectionId, productId, position: c.productIds.length });
  };

  const removeProductFromCollection = (collectionId: string, productId: string) => {
    const c = latestOne(collectionId);
    if (!c || !c.productIds.includes(productId)) return;
    removeItem({ collectionId, productId, index: c.productIds.indexOf(productId) });
  };

  const updateCollection = (collectionId: string, { name, visibility }: Changes) => {
    const c = latestOne(collectionId);
    if (!c) return;
    const n = name?.trim();
    const changes: Changes = {
      ...(n ? { name: n } : null),
      ...(visibility && c.kind !== 'wishlist' ? { visibility } : null),
    };
    if (!Object.keys(changes).length) return;
    update({ collectionId, changes, before: { name: c.name, visibility: c.visibility } });
  };

  const deleteCollection = (collectionId: string) => {
    const list = latest();
    const index = list.findIndex((c) => c.id === collectionId);
    if (index < 0) return;
    remove({ collection: list[index], index });
  };

  const setWish = (collectionId: string, productId: string, next: Wish) => {
    const c = latestOne(collectionId);
    if (!c || c.kind !== 'wishlist' || !c.productIds.includes(productId)) return;
    wish({ collectionId, productId, wish: next, before: c.wishes?.[productId] ?? DEFAULT_WISH });
  };

  const markCollectionOpened = useCallback((collectionId: string) => {
    const at = Date.now();
    setLastOpenedId(collectionId);
    setLastOpenedAt(at);
    AsyncStorage.multiSet([
      [LAST_OPENED_KEY, collectionId],
      [LAST_OPENED_AT_KEY, String(at)],
    ]).catch((error) => console.warn('Kunde inte spara senast öppnade samling', error));
  }, []);

  const markSharedOpened = useCallback((collectionUuid: string) => {
    const at = Date.now();
    setLastShared({ id: collectionUuid, at });
    AsyncStorage.multiSet([
      [LAST_SHARED_KEY, collectionUuid],
      [LAST_SHARED_AT_KEY, String(at)],
    ]).catch((error) => console.warn('Kunde inte spara senast öppnade delade lista', error));
  }, []);

  return (
    <UserCollectionsContext.Provider
      value={{
        userCollections: collections,
        getUserCollection,
        createCollection,
        addProductToCollection,
        removeProductFromCollection,
        updateCollection,
        deleteCollection,
        setWish,
        lastOpenedCollection: lastOpenedId ? collections.find((c) => c.id === lastOpenedId) : undefined,
        lastOpenedAt,
        markCollectionOpened,
        lastShared,
        markSharedOpened,
      }}
    >
      {children}
    </UserCollectionsContext.Provider>
  );
}

export function useUserCollections() {
  const context = useContext(UserCollectionsContext);
  if (!context) {
    throw new Error('useUserCollections måste användas inom en UserCollectionsProvider');
  }
  return context;
}
