// Följda personer (brief 37). Sedan brief 88 ligger de i Supabase (follows,
// target_type 'person'), i samma fråga som övriga följningar. Inga förvalda.
// Ändringar visas direkt och rullas tillbaka med snackbar om de inte sparas.
import React, { createContext, useContext, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchFollows, setFollowed } from '../lib/db/userData';
import { invalidateFollowData } from '../lib/db/personFollows';
import { userKeys, useUserMutation, useUserQuery } from '../lib/db/userHooks';
import { NO_FOLLOWS } from './FollowedCollectionsContext';

type FollowedPeopleContextValue = {
  followedPeopleIds: string[];
  isFollowingPerson: (id: string) => boolean;
  toggleFollowPerson: (id: string) => void;
  /** Följer (oavsett läge), t.ex. efter inloggningen i "Följ" (brief 91). */
  followPerson: (id: string) => void;
};

const FollowedPeopleContext = createContext<FollowedPeopleContextValue | null>(null);

export function FollowedPeopleProvider({ children }: { children: React.ReactNode }) {
  const { data, userId } = useUserQuery(userKeys.follows, fetchFollows, NO_FOLLOWS);
  const queryClient = useQueryClient();
  const follow = useUserMutation(userKeys.follows, userId, NO_FOLLOWS, {
    // Profilsidan, personerna och samlingarna beror på följningen (brief 144b).
    run: async (uid, { id, followed }: { id: string; followed: boolean }) => {
      await setFollowed(uid, [id], followed);
      invalidateFollowData(queryClient);
    },
    apply: (f, { id, followed }) => ({
      ...f,
      people: followed ? [...f.people.filter((p) => p !== id), id] : f.people.filter((p) => p !== id),
    }),
    revert: (f, { id, followed }) => ({
      ...f,
      people: followed ? f.people.filter((p) => p !== id) : [...f.people, id],
    }),
  });

  const ids = data.people;
  const value = useMemo<FollowedPeopleContextValue>(
    () => ({
      followedPeopleIds: ids,
      isFollowingPerson: (id) => ids.includes(id),
      toggleFollowPerson: (id) => follow({ id, followed: !ids.includes(id) }),
      followPerson: (id) => follow({ id, followed: true }),
    }),
    [ids, follow],
  );

  return <FollowedPeopleContext.Provider value={value}>{children}</FollowedPeopleContext.Provider>;
}

export function useFollowedPeople() {
  const context = useContext(FollowedPeopleContext);
  if (!context) throw new Error('useFollowedPeople måste användas inom en FollowedPeopleProvider');
  return context;
}
