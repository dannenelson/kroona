// Notiser (brief 64, 137). Riktiga konton läser tabellen notifications
// (delade önskelistor, lib/db/notifications.ts); de kommer först. Dummylistan
// (data/notifications.ts) finns kvar för gäster och i dev, så att demot går att
// visa. Pricken på klockan: olästa i tabellen, eller dummylistan tills Notiser
// öppnats under sessionen. När Notiser öppnas sätts read_at på de olästa.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { NOTIFICATIONS, type AppNotification } from '../data/notifications';
import { useSession } from '../lib/session';
import { useDbNotifications } from '../lib/db/notifications';

type NotificationsValue = {
  notifications: readonly AppNotification[];
  hasUnread: boolean;
  markAllRead: () => void;
  /** Läser om tabellen (när Notiser öppnas). */
  refresh: () => void;
};

const NotificationsContext = createContext<NotificationsValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { userId, isAnonymous } = useSession();
  const realAccount = !!userId && !isAnonymous;
  const db = useDbNotifications(realAccount);
  const showDummy = !realAccount || __DEV__;
  const [dummyUnread, setDummyUnread] = useState(NOTIFICATIONS.length > 0);
  const { markRead, refetch } = db;
  const markAllRead = useCallback(() => {
    setDummyUnread(false);
    void markRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.notifications]);
  const refresh = useCallback(() => void refetch(), [refetch]);
  const value = useMemo(
    () => ({
      notifications: showDummy ? [...db.notifications, ...NOTIFICATIONS] : db.notifications,
      hasUnread: db.notifications.some((n) => n.unread) || (showDummy && dummyUnread),
      markAllRead,
      refresh,
    }),
    [db.notifications, showDummy, dummyUnread, markAllRead, refresh],
  );
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications måste användas inuti <NotificationsProvider>');
  return ctx;
}
