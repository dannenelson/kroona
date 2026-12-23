// Delade önskelistor i appen (brief 137). Bara det här lagret pratar med
// funktionerna från brief 136 (wishlist_*, shared_wishlist).
//
// Ägarens kod anropar aldrig wishlist_state och läser aldrig något som beror
// på reservationer (wireframes.md §11a.4). Ägarens funktioner här är:
// delningsläget, länken och mottagarna.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { useUserDataUserId, userKeys } from './userHooks';
import { ITEM_COLUMNS, productSlugsByUuid, productUuid, wishesOf } from './userData';
import type { Wish } from '../../types/catalog';

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export const wishlistKeys = {
  sharing: (userId: string | null) => [...userKeys.all(userId), 'wishlistSharing'] as const,
  members: (userId: string | null, slug: string) => [...userKeys.all(userId), 'wishlistMembers', slug] as const,
  shared: (userId: string | null) => [...userKeys.all(userId), 'sharedWishlists'] as const,
  state: (userId: string | null, uuid: string) => [...userKeys.all(userId), 'wishlistState', uuid] as const,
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

export type WishlistMember = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  joinedAt: string;
  /** Användarnamnet när profilen är publik (raden öppnar /profile/<handle>, brief 144a), annars null. */
  profileHandle: string | null;
};

export async function fetchMembers(slug: string): Promise<WishlistMember[]> {
  const rows = must(await supabase.rpc('wishlist_members_list', { p_collection: await ownUuid(slug) })) as {
    user_id: string;
    name: string;
    avatar_url: string | null;
    joined_at: string;
  }[];
  // Publika profiler går att läsa för alla (RLS "Publika profiler och den
  // egna"); privata kommer inte med. Ingen ändring i wishlist_members_list.
  const ids = rows.map((r) => r.user_id);
  const profiles = ids.length
    ? (must(await supabase.from('profiles').select('id, handle').in('id', ids).eq('is_public', true)) as {
        id: string;
        handle: string | null;
      }[])
    : [];
  const handles = new Map(profiles.map((p) => [p.id, p.handle]));
  return rows.map((r) => ({
    userId: r.user_id,
    name: r.name,
    avatarUrl: r.avatar_url,
    joinedAt: r.joined_at,
    profileHandle: handles.get(r.user_id) ?? null,
  }));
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

// ---------------------------------------------------------------------------
// Mottagaren
// ---------------------------------------------------------------------------

export type JoinStatus = 'joined' | 'already' | 'owner' | 'guest' | 'invalid' | 'paused';

/** Går med i listan bakom länken (brief 136: wishlist_join). */
export async function joinWishlist(token: string): Promise<{ status: JoinStatus; collectionId: string | null }> {
  const data = must(await supabase.rpc('wishlist_join', { p_token: token })) as { status: JoinStatus; collection_id: string | null };
  return { status: data.status, collectionId: data.collection_id };
}

/** Slug för en lista man kan läsa (egen eller delad), från databasens id. */
export async function collectionSlug(uuid: string): Promise<string | null> {
  const row = must(await supabase.from('collections').select('slug').eq('id', uuid).maybeSingle()) as { slug: string } | null;
  return row?.slug ?? null;
}

/** En lista som någon delat med mig (Delat med mig, §11c.7). */
export type SharedWishlist = {
  /** Databasens id (funktionerna tar det). */
  uuid: string;
  /** Listans slug (routen /collection/<slug>). */
  slug: string;
  name: string;
  ownerId: string;
  ownerName: string;
  ownerAvatarUrl: string | null;
  /** Den aktiva länken, för mottagarens Dela (§11c.8). Null om ägaren slutat dela. */
  token: string | null;
  joinedAt: string;
  /** Produkternas slugs i listans ordning. */
  productIds: string[];
  /** Ägarens önskemål per produkt (slug). */
  wishes: Record<string, Wish>;
};

type SharedRow = {
  collection_id: string;
  name: string;
  owner_id: string;
  owner_name: string;
  owner_avatar_url: string | null;
  item_count: number;
  token: string | null;
  joined_at: string;
};

/** Listorna som delats med mig, senast tillagd först. */
export async function fetchSharedWithMe(): Promise<SharedWishlist[]> {
  const rows = must(await supabase.rpc('wishlists_shared_with_me')) as SharedRow[];
  if (!rows.length) return [];
  const lists = must(
    await supabase
      .from('collections')
      .select(`id, slug, items:collection_items(${ITEM_COLUMNS})`)
      .in(
        'id',
        rows.map((r) => r.collection_id),
      ),
  ) as unknown as { id: string; slug: string; items: Parameters<typeof wishesOf>[0] }[];
  const byId = new Map(lists.map((l) => [l.id, l]));
  return rows.flatMap((r) => {
    const list = byId.get(r.collection_id);
    if (!list) return [];
    const items = [...list.items].sort((a, b) => a.position - b.position || a.added_at.localeCompare(b.added_at));
    return [
      {
        uuid: r.collection_id,
        slug: list.slug,
        name: r.name,
        ownerId: r.owner_id,
        ownerName: r.owner_name,
        ownerAvatarUrl: r.owner_avatar_url,
        token: r.token,
        joinedAt: r.joined_at,
        productIds: items.flatMap((i) => (i.product ? [i.product.slug] : [])),
        wishes: wishesOf(items) ?? {},
      },
    ];
  });
}

const NO_SHARED: SharedWishlist[] = [];

/** Listorna som delats med mig (tom lista för gäster och tills de finns). */
export function useSharedWishlists() {
  const userId = useUserDataUserId();
  const query = useQuery({
    queryKey: wishlistKeys.shared(userId),
    queryFn: fetchSharedWithMe,
    enabled: !!userId,
  });
  return { ...query, lists: query.data ?? NO_SHARED };
}

/** Läser om Delat med mig (efter att man gått med eller lämnat). */
export function useRefreshShared() {
  const queryClient = useQueryClient();
  const userId = useUserDataUserId();
  return () => queryClient.invalidateQueries({ queryKey: wishlistKeys.shared(userId) });
}

/** Lämnar listan: medlemskapet och de egna reservationerna tas bort. */
export async function leaveWishlist(uuid: string): Promise<void> {
  must(await supabase.rpc('wishlist_leave', { p_collection: uuid }));
}

// ---------------------------------------------------------------------------
// Gästen och webben: listan bakom länken, utan reservationer
// ---------------------------------------------------------------------------

export type PublicWishlistItem = {
  productId: string;
  unavailable: boolean;
  size: string | null;
  quantity: number;
  note: string | null;
};

export type PublicWishlist = { ownerName: string; name: string; items: PublicWishlistItem[] };

/** Listan bakom länken (shared_wishlist), eller null för en okänd eller återkallad länk. */
export async function fetchPublicWishlist(token: string): Promise<PublicWishlist | null> {
  const data = must(await supabase.rpc('shared_wishlist', { p_token: token })) as {
    owner_name: string;
    name: string;
    items: { slug: string; unavailable: boolean; size: string | null; quantity: number; note: string | null }[];
  } | null;
  if (!data) return null;
  return {
    ownerName: data.owner_name,
    name: data.name,
    items: data.items.map((i) => ({
      productId: i.slug,
      unavailable: i.unavailable,
      size: i.size,
      quantity: i.quantity,
      note: i.note,
    })),
  };
}

// ---------------------------------------------------------------------------
// Mottagaren: läget per produkt och reservationer (§11d). Aldrig för ägaren:
// wishlist_state ger ägaren ett tomt svar, och ägarens kod anropar den inte.
// ---------------------------------------------------------------------------

/** Läget för en produkt i en delad lista: antal önskade, reserverade och egna. */
export type ItemState = { quantity: number; reservedTotal: number; reservedByMe: number };

export async function fetchWishlistState(uuid: string): Promise<Map<string, ItemState>> {
  const [rows, slugs] = await Promise.all([
    supabase.rpc('wishlist_state', { p_collection: uuid }),
    productSlugsByUuid(),
  ]);
  const data = must(rows) as { product_id: string; quantity: number; reserved_total: number; reserved_by_me: number }[];
  return new Map(
    data.flatMap((r) => {
      const slug = slugs.get(r.product_id);
      return slug ? [[slug, { quantity: r.quantity, reservedTotal: r.reserved_total, reservedByMe: r.reserved_by_me }] as const] : [];
    }),
  );
}

const NO_STATE = new Map<string, ItemState>();

/** Läget per produkt i en delad lista (mottagaren). Tom karta tills det finns. */
export function useWishlistState(uuid: string | undefined) {
  const userId = useUserDataUserId();
  const query = useQuery({
    queryKey: wishlistKeys.state(userId, uuid ?? ''),
    queryFn: () => fetchWishlistState(uuid!),
    enabled: !!userId && !!uuid,
  });
  return { ...query, states: query.data ?? NO_STATE };
}

/** Ledig: produkten säljs och alla är inte reserverade. */
export const isFree = (s: ItemState | undefined) => !!s && s.reservedTotal < s.quantity;

export type ReserveResult = 'ok' | 'taken' | 'unavailable' | 'denied' | 'paused';

/** Reserverar `quantity` (ersätter den egna reservationen, brief 136). */
export async function reserve(uuid: string, productSlug: string, quantity: number): Promise<ReserveResult> {
  const productId = await productUuid(productSlug);
  if (!productId) return 'denied';
  return must(
    await supabase.rpc('wishlist_reserve', { p_collection: uuid, p_product: productId, p_quantity: quantity }),
  ) as ReserveResult;
}

export async function unreserve(uuid: string, productSlug: string): Promise<void> {
  const productId = await productUuid(productSlug);
  if (!productId) return;
  must(await supabase.rpc('wishlist_unreserve', { p_collection: uuid, p_product: productId }));
}

/** Läser om läget (efter en reservation eller när skärmen får fokus). */
export function useRefreshState() {
  const queryClient = useQueryClient();
  const userId = useUserDataUserId();
  return (uuid: string) => queryClient.invalidateQueries({ queryKey: wishlistKeys.state(userId, uuid) });
}

/** Ägarens publika profil (användarnamnet, brief 144a), för heroraden "Önskelista av <namn>". Null om den är privat. */
export function useOwnerProfileHandle(ownerId: string | undefined) {
  return useQuery({
    queryKey: ['ownerProfile', ownerId],
    queryFn: async () => {
      const row = must(
        await supabase.from('profiles').select('handle').eq('id', ownerId!).eq('is_public', true).maybeSingle(),
      ) as { handle: string | null } | null;
      return row?.handle ?? null;
    },
    enabled: !!ownerId,
  }).data ?? null;
}
