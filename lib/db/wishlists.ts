// Delade önskelistor i appen (brief 137). Bara det här lagret pratar med
// funktionerna från brief 136 (wishlist_*, shared_wishlist).
//
// Ägarens kod anropar aldrig wishlist_state och läser aldrig något som beror
// på reservationer (wireframes.md §11a.4). Ägarens funktioner här är:
// delningsläget, länken och mottagarna.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { useUserDataUserId, userKeys } from './userHooks';

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export const wishlistKeys = {
  sharing: (userId: string | null) => [...userKeys.all(userId), 'wishlistSharing'] as const,
  members: (userId: string | null, slug: string) => [...userKeys.all(userId), 'wishlistMembers', slug] as const,
};

// ---------------------------------------------------------------------------
// Ägaren
// ---------------------------------------------------------------------------

/** Delningsläget för en egen önskelista. */
export type SharingStatus = {
  /** Det finns en aktiv länk. */
  linkActive: boolean;
  /** Antal mottagare. */
  memberCount: number;
};

/** Delad = minst en mottagare eller en aktiv länk (§11a.3). */
export const isShared = (s: SharingStatus | undefined) => !!s && (s.linkActive || s.memberCount > 0);

/** Delningsläget för de egna önskelistorna, per slug. */
export async function fetchSharing(): Promise<Map<string, SharingStatus>> {
  const { data, error } = await supabase.rpc('wishlist_sharing');
  if (error) {
    // Migrationen 20261219090000 är inte körd: inget visas som delat.
    console.warn('Kunde inte läsa delningsläget', error.message);
    return new Map();
  }
  const rows = (data ?? []) as { slug: string; link_active: boolean; member_count: number }[];
  return new Map(rows.map((r) => [r.slug, { linkActive: r.link_active, memberCount: r.member_count }]));
}

/** Delningsläget för alla egna önskelistor (tom karta tills det finns). */
export function useWishlistSharing(): Map<string, SharingStatus> {
  const userId = useUserDataUserId();
  const query = useQuery({ queryKey: wishlistKeys.sharing(userId), queryFn: fetchSharing, enabled: !!userId });
  return query.data ?? EMPTY_SHARING;
}
const EMPTY_SHARING = new Map<string, SharingStatus>();

/** Databasens id för en egen lista (appen använder slugs). */
async function ownUuid(slug: string): Promise<string> {
  const row = must(await supabase.from('collections').select('id').eq('slug', slug).maybeSingle()) as { id: string } | null;
  if (!row) throw new Error(`Listan ${slug} finns inte`);
  return row.id;
}

/** Listans aktiva länk (token); skapas om ingen finns. */
export async function fetchShareToken(slug: string): Promise<string> {
  return must(await supabase.rpc('wishlist_share_link', { p_collection: await ownUuid(slug) })) as string;
}

/** Ny länk: den gamla slutar fungera, mottagarna behåller listan. */
export async function rotateShareToken(slug: string): Promise<string> {
  return must(await supabase.rpc('wishlist_rotate_link', { p_collection: await ownUuid(slug) })) as string;
}

/** Sluta dela: länken återkallas och mottagarna tas bort (utan notis). */
export async function stopSharing(slug: string): Promise<void> {
  must(await supabase.rpc('wishlist_stop_sharing', { p_collection: await ownUuid(slug) }));
}

export type WishlistMember = { userId: string; name: string; avatarUrl: string | null; joinedAt: string };

export async function fetchMembers(slug: string): Promise<WishlistMember[]> {
  const rows = must(await supabase.rpc('wishlist_members_list', { p_collection: await ownUuid(slug) })) as {
    user_id: string;
    name: string;
    avatar_url: string | null;
    joined_at: string;
  }[];
  return rows.map((r) => ({ userId: r.user_id, name: r.name, avatarUrl: r.avatar_url, joinedAt: r.joined_at }));
}

/** Tar bort en mottagare (utan notis till mottagaren). */
export async function removeMember(slug: string, userId: string): Promise<void> {
  must(await supabase.rpc('wishlist_remove_member', { p_collection: await ownUuid(slug), p_user: userId }));
}

export function useWishlistMembers(slug: string, enabled: boolean) {
  const userId = useUserDataUserId();
  return useQuery({
    queryKey: wishlistKeys.members(userId, slug),
    queryFn: () => fetchMembers(slug),
    enabled: enabled && !!userId,
  });
}

/** Läser om delningsläget och mottagarna efter en ändring. */
export function useRefreshSharing() {
  const queryClient = useQueryClient();
  const userId = useUserDataUserId();
  return (slug?: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: wishlistKeys.sharing(userId) }),
      slug ? queryClient.invalidateQueries({ queryKey: wishlistKeys.members(userId, slug) }) : null,
    ]);
}
