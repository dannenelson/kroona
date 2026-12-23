// Pausat konto (brief 149): det egna läget, pausad och sedan när, via
// public.account_pause_state. Aldrig anteckningen eller vem som pausade. Bara
// riktiga konton kan pausas; läget läses om när appen blir aktiv.
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { useSession } from '../session';
import { userKeys } from './userHooks';

export type AccountPause = { paused: boolean; since: string | null };

const NOT_PAUSED: AccountPause = { paused: false, since: null };

const pauseKey = (userId: string | null) => [...userKeys.all(userId), 'pause'] as const;

/** Läser om läget, t.ex. när databasen svarat account_paused. */
export function refreshAccountPause(queryClient: QueryClient, userId: string | null) {
  void queryClient.invalidateQueries({ queryKey: pauseKey(userId) });
}

/** Läser läget från databasen. Kastar vid fel. */
export async function fetchAccountPause(): Promise<AccountPause> {
  const { data, error } = await supabase.rpc('account_pause_state');
  if (error) throw new Error(error.message);
  const row = data as { paused?: boolean; since?: string | null } | null;
  return { paused: !!row?.paused, since: row?.since ?? null };
}

/** Är kontot pausat? Läses om först, så att bilden inte laddas upp i onödan. Fel ger false. */
export async function isAccountPausedNow(queryClient: QueryClient, userId: string): Promise<boolean> {
  return (await queryClient.fetchQuery({ queryKey: pauseKey(userId), queryFn: fetchAccountPause, staleTime: 0 }).catch(() => NOT_PAUSED)).paused;
}

/** Det egna läget. Inte pausad för gäster, före migrationen och vid fel. */
export function useAccountPause(): AccountPause {
  const { userId, isAnonymous } = useSession();
  const queryClient = useQueryClient();
  const enabled = !!userId && !isAnonymous;
  const query = useQuery({
    queryKey: pauseKey(userId),
    queryFn: fetchAccountPause,
    enabled,
  });
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshAccountPause(queryClient, userId);
    });
    return () => sub.remove();
  }, [enabled, queryClient, userId]);
  return enabled && query.data ? query.data : NOT_PAUSED;
}
