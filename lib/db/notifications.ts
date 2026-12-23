// Notiser ur tabellen notifications (brief 136–137): skapas av databasen när
// ägaren ändrar något som tar bort eller ändrar en reservation. Appen läser
// de egna och sätter read_at; inget annat får ändras. Ingen push.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { useUserDataUserId, userKeys } from './userHooks';
import type { AppNotification } from '../../data/notifications';
import { PAUSE_TEXT } from '../moderationErrors';

type Payload = {
  /** Följnotiser (brief 144b): den andra personen. */
  user_id?: string;
  name?: string;
  handle?: string | null;
  avatar_url?: string | null;
  owner_name?: string;
  collection_id?: string;
  list_name?: string;
  product_name?: string;
  size?: string | null;
  removed?: number;
  /** Dolt av Kroona (brief 145): delen. */
  part?: 'name' | 'bio' | 'avatar' | 'cover' | 'collection';
};

type Row = {
  id: string;
  type:
    | 'wishlist_item_removed'
    | 'wishlist_quantity_reduced'
    | 'wishlist_size_changed'
    | 'wishlist_deleted'
    | 'follow_new'
    | 'follow_request'
    | 'follow_accepted'
    | 'moderation_hidden'
    | 'account_paused'
    | 'account_resumed';
  payload: Payload;
  created_at: string;
  read_at: string | null;
};

/** Den dolda delen i notisen (brief 145). */
const HIDDEN_WHAT: Record<string, string> = {
  name: 'ditt visningsnamn',
  bio: 'din bio',
  avatar: 'din profilbild',
  cover: 'din omslagsbild',
  collection: 'din samling',
};

/** Texterna i wireframes.md §11d.8. Rubriken är meningen; raden under är listans namn. */
export function notificationText(type: Row['type'], p: Payload): string {
  const owner = p.owner_name ?? 'Någon';
  const product = p.product_name ?? 'en produkt';
  switch (type) {
    case 'wishlist_item_removed':
      return `${owner} tog bort ${product} från sin önskelista. Din reservation är borttagen.`;
    case 'wishlist_size_changed':
      return `${owner} ändrade storlek på ${product} till ${p.size ?? 'valfri'}.`;
    case 'wishlist_quantity_reduced':
      return `${owner} ändrade antalet på ${product}. ${p.removed ?? 1} av dina reservationer togs bort.`;
    case 'wishlist_deleted':
      return `${owner} tog bort önskelistan ${p.list_name ?? ''}.`.replace(' .', '.');
    // Brief 144b, wireframes §4.
    case 'follow_new':
      return `${p.name || 'Någon'} följer dig`;
    case 'follow_request':
      return `${p.name || 'Någon'} vill följa dig`;
    case 'follow_accepted':
      return `${p.name || 'Någon'} godkände din förfrågan`;
    // Brief 145.
    case 'moderation_hidden':
      return `Kroona har dolt ${HIDDEN_WHAT[p.part ?? 'bio'] ?? 'något du delat'}${
        p.part === 'collection' && p.list_name ? ` ${p.list_name}` : ''
      } eftersom ${p.part === 'name' ? 'det' : 'den'} bröt mot riktlinjerna.`;
    // Brief 149.
    case 'account_paused':
      return PAUSE_TEXT.paused;
    case 'account_resumed':
      return PAUSE_TEXT.resumed;
  }
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "09:12" i dag, "I går", annars "12 dec". */
export function notificationTime(iso: string, now = new Date()): { time: string; group: AppNotification['group'] } {
  const d = new Date(iso);
  if (sameDay(d, now)) {
    return { time: d.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }), group: 'today' };
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return { time: 'I går', group: 'earlier' };
  return { time: d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }).replace('.', ''), group: 'earlier' };
}

export type DbNotification = AppNotification & { unread: boolean };

async function fetchNotifications(): Promise<DbNotification[]> {
  const rows = must(
    await supabase
      .from('notifications')
      .select('id, type, payload, created_at, read_at')
      .order('created_at', { ascending: false })
      .limit(100),
  ) as Row[];
  return rows.map((r) => {
    const follow = r.type.startsWith('follow_') && !!r.payload.user_id;
    // Kroonas egna besked (brief 145, 149): varningsikon, ingen rad under och inget mål.
    const fromKroona = r.type === 'moderation_hidden' || r.type === 'account_paused' || r.type === 'account_resumed';
    return {
      id: r.id,
      icon: follow ? 'user-add' : fromKroona ? 'warning' : 'gift',
      title: notificationText(r.type, r.payload),
      text: follow
        ? r.payload.handle
          ? `@${r.payload.handle}`
          : ''
        : fromKroona
          ? ''
          : (r.payload.list_name ?? ''),
      ...notificationTime(r.created_at),
      // Notisen om dölj leder ingenstans (listan över delade listor gäller bara mottagare).
      collectionId: fromKroona ? undefined : r.payload.collection_id,
      listDeleted: r.type === 'wishlist_deleted',
      ...(follow
        ? {
            person: {
              userId: r.payload.user_id!,
              name: r.payload.name ?? '',
              handle: r.payload.handle ?? null,
              avatarUrl: r.payload.avatar_url ?? null,
            },
            followRequest: r.type === 'follow_request',
          }
        : {}),
      unread: !r.read_at,
    };
  });
}

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

const notificationKey = (userId: string | null) => [...userKeys.all(userId), 'notifications'] as const;
const NONE: DbNotification[] = [];

/** Kontots notiser (bara riktiga konton; gäster får en tom lista). */
export function useDbNotifications(enabled: boolean) {
  const userId = useUserDataUserId();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: notificationKey(userId),
    queryFn: fetchNotifications,
    enabled: enabled && !!userId,
  });
  const markRead = async () => {
    if (!userId || !query.data?.some((n) => n.unread)) return;
    try {
      must(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null));
    } catch (e) {
      console.warn('Kunde inte markera notiserna som lästa', e instanceof Error ? e.message : e);
    }
    await queryClient.invalidateQueries({ queryKey: notificationKey(userId) });
  };
  return { notifications: enabled ? (query.data ?? NONE) : NONE, refetch: query.refetch, markRead };
}
