// Följa personer, följförfrågningar och följare (brief 144b). Allt går via
// databasfunktionerna (migrationen follow_requests): användaren ur JWT:n,
// riktigt konto krävs för att följa och fråga. En följning av en person är en
// rad i follows; en privat profil ger i stället en förfrågan som ägaren
// godkänner eller nekar.
import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { useSession } from '../session';
import { toPerson, type ProfileRow } from './map';
import { queryKeys } from './hooks';
import { userKeys } from './userHooks';
import type { Person } from '../../types/catalog';

/** Svaret från funktionerna. */
export type FollowStatus = 'ok' | 'requested' | 'already' | 'denied' | 'invalid' | 'paused';

/** Godkänn, neka och ta bort följare: gick det, är kontot pausat (brief 149), eller fel. */
export type FollowerActionResult = 'ok' | 'paused' | 'failed';

/** En person i listorna Följförfrågningar och Följare. */
export type FollowPerson = {
  userId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  createdAt: string;
};

/** Profildetalj för en profil, även en privat (public.profile_view). */
export type ProfileView = {
  person: Person;
  isPublic: boolean;
  /** Tittaren följer profilen. */
  following: boolean;
  /** Tittaren har en väntande förfrågan. */
  requested: boolean;
  /** Tittaren får se samlingarna (ägaren, publik profil eller följare). */
  canSee: boolean;
  /** Antal samlingar märkta Publik (siffran i toppen, även när de inte syns). */
  collectionCount: number;
};

type ViewRow = ProfileRow & {
  is_public: boolean;
  following: boolean;
  requested: boolean;
  can_see: boolean;
  collections: number;
};

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

const rpcStatus = async (fn: string, args: Record<string, string>): Promise<FollowStatus> =>
  must(await supabase.rpc(fn, args)) as FollowStatus;

/** Publik profil: följer ('ok'). Privat: skickar en förfrågan ('requested'). */
export const followPerson = (userId: string) => rpcStatus('follow_person', { p_target: userId });
export const unfollowPerson = (userId: string) => rpcStatus('unfollow_person', { p_target: userId });
export const withdrawFollowRequest = (userId: string) => rpcStatus('withdraw_follow_request', { p_target: userId });
export const approveFollowRequest = (userId: string) => rpcStatus('approve_follow_request', { p_requester: userId });
export const declineFollowRequest = (userId: string) => rpcStatus('decline_follow_request', { p_requester: userId });
export const removeFollower = (userId: string) => rpcStatus('remove_follower', { p_user: userId });

const keys = {
  view: (key: string, viewer: string | null) => ['profileView', key, viewer] as const,
  requests: (userId: string | null) => [...userKeys.all(userId), 'followRequests'] as const,
  followers: (userId: string | null) => [...userKeys.all(userId), 'followers'] as const,
};

/**
 * Efter en ändring av följningar: profilsidorna, listorna, personerna och
 * samlingarna (RLS släpper in följare), följningarna och notiserna läses om.
 */
export function invalidateFollowData(queryClient: QueryClient, { notifications = true } = {}) {
  for (const queryKey of [['profileView'], queryKeys.people, queryKeys.collections]) {
    void queryClient.invalidateQueries({ queryKey });
  }
  void queryClient.invalidateQueries({
    predicate: (q) =>
      q.queryKey[0] === 'user' &&
      USER_PARTS.includes(String(q.queryKey[2])) &&
      (notifications || q.queryKey[2] !== 'notifications'),
  });
}
const USER_PARTS = ['follows', 'followRequests', 'followers', 'notifications'];

/** En profil för Profildetalj via handle, slug eller id. Null om den inte finns. */
export function useProfileView(key: string | null) {
  const { userId } = useSession();
  return useQuery({
    queryKey: keys.view(key ?? '', userId),
    queryFn: async (): Promise<ProfileView | null> => {
      const row = must(await supabase.rpc('profile_view', { p_key: key! })) as ViewRow | null;
      if (!row) return null;
      return {
        person: toPerson(row),
        isPublic: row.is_public,
        following: row.following,
        requested: row.requested,
        canSee: row.can_see,
        collectionCount: row.collections,
      };
    },
    enabled: !!key,
    // Byte av nyckel (handle → id när sidan fästs) visar det förra svaret under tiden.
    placeholderData: keepPreviousData,
  });
}

type ListRow = { user_id: string; name: string; handle: string | null; avatar_url: string | null; created_at: string };
const toFollowPerson = (r: ListRow): FollowPerson => ({
  userId: r.user_id,
  name: r.name,
  handle: r.handle,
  avatarUrl: r.avatar_url,
  createdAt: r.created_at,
});

/** Den egna profilens väntande förfrågningar (bara riktiga konton). */
export function useFollowRequests() {
  const { userId, isAnonymous } = useSession();
  const query = useQuery({
    queryKey: keys.requests(userId),
    queryFn: async () => (must(await supabase.rpc('follow_requests_list')) as ListRow[]).map(toFollowPerson),
    enabled: !!userId && !isAnonymous,
  });
  return { requests: query.data ?? [], loading: query.isPending && !!userId && !isAnonymous, error: query.isError, refetch: query.refetch };
}

/** Den egna profilens följare (bara riktiga konton). */
export function useFollowers() {
  const { userId, isAnonymous } = useSession();
  const query = useQuery({
    queryKey: keys.followers(userId),
    queryFn: async () => (must(await supabase.rpc('followers_list')) as ListRow[]).map(toFollowPerson),
    enabled: !!userId && !isAnonymous,
  });
  return { followers: query.data ?? [], loading: query.isPending && !!userId && !isAnonymous, error: query.isError, refetch: query.refetch };
}

/**
 * Godkänn, neka och ta bort följare, med omläsning efteråt. Fel ger 'failed'.
 * `keepNotifications`: Notiser läses inte om direkt, så att raden kan visa
 * "Godkänd" (databasen tar bort förfrågans notis).
 */
export function useFollowerActions({ keepNotifications = false } = {}) {
  const queryClient = useQueryClient();
  const run = async (action: () => Promise<FollowStatus>): Promise<FollowerActionResult> => {
    try {
      const status = await action();
      return status === 'ok' ? 'ok' : status === 'paused' ? 'paused' : 'failed';
    } catch {
      return 'failed';
    } finally {
      invalidateFollowData(queryClient, { notifications: !keepNotifications });
    }
  };
  return {
    approve: (userId: string) => run(() => approveFollowRequest(userId)),
    decline: (userId: string) => run(() => declineFollowRequest(userId)),
    remove: (userId: string) => run(() => removeFollower(userId)),
  };
}
