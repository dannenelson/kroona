// Notiser ur tabellen notifications (brief 136–137): skapas av databasen när
// ägaren ändrar något som tar bort eller ändrar en reservation. Appen läser
// de egna och sätter read_at; inget annat får ändras. Ingen push.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { useUserDataUserId, userKeys } from './userHooks';
import type { AppNotification } from '../../data/notifications';

type Payload = {
  owner_name?: string;
  collection_id?: string;
  list_name?: string;
  product_name?: string;
  size?: string | null;
  removed?: number;
};

type Row = {
  id: string;
  type: 'wishlist_item_removed' | 'wishlist_quantity_reduced' | 'wishlist_size_changed' | 'wishlist_deleted';
  payload: Payload;
  created_at: string;
  read_at: string | null;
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
  return rows.map((r) => ({
    id: r.id,
    icon: 'gift',
    title: notificationText(r.type, r.payload),
    text: r.payload.list_name ?? '',
    ...notificationTime(r.created_at),
    collectionId: r.payload.collection_id,
    listDeleted: r.type === 'wishlist_deleted',
    unread: !r.read_at,
  }));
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
