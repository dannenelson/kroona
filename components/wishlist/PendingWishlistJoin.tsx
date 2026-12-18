// Länken som väntar medan en gäst loggar in (brief 137, §11c.3). Normalt går
// man med direkt efter inloggningen (app/o/[token].tsx). Stängdes appen innan
// dess öppnas länken igen vid nästa start, om kontot då är riktigt och
// inloggningen började för högst en timme sedan. Ritar inget.
import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSession } from '../../lib/session';

/** Länken som väntar: { token, at } (ms). */
export const PENDING_WISHLIST_KEY = '@kroona/pendingWishlist';
const MAX_AGE_MS = 60 * 60 * 1000;

export function savePendingWishlist(token: string) {
  void AsyncStorage.setItem(PENDING_WISHLIST_KEY, JSON.stringify({ token, at: Date.now() })).catch(() => {});
}

export function clearPendingWishlist() {
  void AsyncStorage.removeItem(PENDING_WISHLIST_KEY).catch(() => {});
}

export default function PendingWishlistJoin() {
  const router = useRouter();
  const { ready, isAnonymous } = useSession();
  const checked = useRef(false);
  useEffect(() => {
    if (!ready || checked.current) return;
    checked.current = true;
    AsyncStorage.getItem(PENDING_WISHLIST_KEY)
      .then((raw) => {
        if (!raw) return;
        const { token, at } = JSON.parse(raw) as { token: string; at: number };
        if (Date.now() - at > MAX_AGE_MS) {
          clearPendingWishlist();
          return;
        }
        if (!isAnonymous) router.push({ pathname: '/o/[token]', params: { token } });
      })
      .catch(() => {});
  }, [ready, isAnonymous, router]);
  return null;
}
