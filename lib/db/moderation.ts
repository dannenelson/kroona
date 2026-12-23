// Rapportera, blockera, riktlinjer och ordfilter (brief 145). Allt via
// databasfunktionerna (migrationen moderation): användaren ur JWT:n, riktigt
// konto krävs. Ingen kan läsa rapporter, inte heller den som rapporterade.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { useSession } from '../session';
import { userKeys } from './userHooks';
import { invalidateFollowData, type FollowPerson } from './personFollows';
import { GUIDELINES_VERSION } from '../guidelines';

export { MODERATION_TEXT, isAccountPaused, isBannedWords, isGuidelinesRequired, moderationErrorText } from '../moderationErrors';

export type ReportReason = 'inappropriate' | 'spam' | 'impersonation' | 'other';
export type ReportTarget = { type: 'profile' | 'collection'; id: string };

/** 'ok', 'already' (redan rapporterad och öppen), 'denied', 'invalid'. Fel: kastar. */
export async function reportContent(target: ReportTarget, reason: ReportReason, details: string) {
  const { data, error } = await supabase.rpc('report_content', {
    p_type: target.type,
    p_target: target.id,
    p_reason: reason,
    p_details: details.trim() || null,
  });
  if (error) throw new Error(error.message);
  return data as 'ok' | 'already' | 'denied' | 'invalid';
}

/** Godkänner den aktuella versionen av riktlinjerna. Fel ger false. */
export async function acceptGuidelines(): Promise<boolean> {
  const { data, error } = await supabase.rpc('accept_guidelines', { p_version: GUIDELINES_VERSION });
  return !error && data === 'ok';
}

const blockedKey = (userId: string | null) => [...userKeys.all(userId), 'blocked'] as const;

type ListRow = { user_id: string; name: string; handle: string | null; avatar_url: string | null; created_at: string };

/** De man har blockerat (bara riktiga konton). */
export function useBlocked() {
  const { userId, isAnonymous } = useSession();
  const query = useQuery({
    queryKey: blockedKey(userId),
    queryFn: async (): Promise<FollowPerson[]> => {
      const { data, error } = await supabase.rpc('blocked_list');
      if (error) throw new Error(error.message);
      return (data as ListRow[]).map((r) => ({
        userId: r.user_id,
        name: r.name,
        handle: r.handle,
        avatarUrl: r.avatar_url,
        createdAt: r.created_at,
      }));
    },
    enabled: !!userId && !isAnonymous,
  });
  return { blocked: query.data ?? [], loading: query.isPending && !!userId && !isAnonymous, error: query.isError, refetch: query.refetch };
}

/** Blockera och häva. Efteråt läses följningar, profiler, samlingar och listor om. */
export function useBlockActions() {
  const queryClient = useQueryClient();
  const { userId } = useSession();
  const run = async (fn: 'block_user' | 'unblock_user', target: string): Promise<boolean> => {
    const { data, error } = await supabase.rpc(fn, { p_target: target });
    invalidateFollowData(queryClient);
    void queryClient.invalidateQueries({ queryKey: blockedKey(userId) });
    // Mottagarskap i varandras önskelistor tas bort vid en blockering.
    void queryClient.invalidateQueries({ queryKey: userKeys.all(userId) });
    return !error && data === 'ok';
  };
  return {
    block: (target: string) => run('block_user', target),
    unblock: (target: string) => run('unblock_user', target),
  };
}
