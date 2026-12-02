// Följda samlingar, varumärken, butiker och områden (samma nycklar som förut,
// se lib/db/userData.ts). Sedan brief 88 ligger följningarna i Supabase
// (follows). Förvalt följda sätts i databasen när kontot skapas.
// Ändringar visas direkt och rullas tillbaka med snackbar om de inte sparas.
import React, { createContext, useContext, useMemo } from 'react';
import { fetchFollows, setFollowed, type Follows } from '../lib/db/userData';
import { userKeys, useUserMutation, useUserQuery } from '../lib/db/userHooks';

type FollowedCollectionsContextValue = {
  followedCollectionIds: string[];
  isFollowed: (id: string) => boolean;
  toggleFollowed: (id: string) => void;
};

const FollowedCollectionsContext = createContext<FollowedCollectionsContextValue | null>(null);

export const NO_FOLLOWS: Follows = { keys: [], people: [] };

export function FollowedCollectionsProvider({ children }: { children: React.ReactNode }) {
  const { data, userId } = useUserQuery(userKeys.follows, fetchFollows, NO_FOLLOWS);
  const follow = useUserMutation(userKeys.follows, userId, NO_FOLLOWS, {
    run: (uid, { id, followed }: { id: string; followed: boolean }) => setFollowed(uid, [id], followed),
    apply: (f, { id, followed }) => ({
      ...f,
      keys: followed ? [...f.keys.filter((k) => k !== id), id] : f.keys.filter((k) => k !== id),
    }),
    revert: (f, { id, followed }) => ({
      ...f,
      keys: followed ? f.keys.filter((k) => k !== id) : [...f.keys, id],
    }),
  });

  const followed = useMemo(() => new Set(data.keys), [data.keys]);
  const isFollowed = (id: string) => followed.has(id);
  const toggleFollowed = (id: string) => follow({ id, followed: !followed.has(id) });

  return (
    <FollowedCollectionsContext.Provider value={{ followedCollectionIds: data.keys, isFollowed, toggleFollowed }}>
      {children}
    </FollowedCollectionsContext.Provider>
  );
}

export function useFollowedCollections() {
  const context = useContext(FollowedCollectionsContext);
  if (!context) {
    throw new Error('useFollowedCollections måste användas inom en FollowedCollectionsProvider');
  }
  return context;
}
