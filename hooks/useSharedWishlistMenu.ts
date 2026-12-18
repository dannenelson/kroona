// Mottagarens meny för en delad önskelista (brief 137, wireframes.md §11c.8):
// Dela (samma länk via systemets delning) och Lämna listan (bekräftelse
// "Dina reservationer tas bort."). Delas av raden i Sparat (⋯ och långt tryck)
// och ⋯ på den delade listan.
// Dela saknas när listan inte har någon aktiv länk (ägaren har slutat dela
// eller skapat en ny länk som mottagaren inte har).
import { Alert } from 'react-native';
import { useSnackbar } from '../components/Snackbar';
import { shareWishlistUrl } from '../components/wishlist/ShareWishlistStep';
import { leaveWishlist, useRefreshShared, type SharedWishlist } from '../lib/db/wishlists';
import type { ContextMenuItem } from '../components/ProductContextMenu';

export const SHARED_MENU_TEXT = {
  share: 'Dela',
  leave: 'Lämna listan',
  leaveConfirm: 'Dina reservationer tas bort.',
  cancel: 'Avbryt',
  left: 'Du har lämnat',
  error: 'Något gick fel. Kontrollera uppkopplingen och försök igen.',
};

export function useSharedWishlistMenu(): (list: SharedWishlist, options?: { onLeft?: () => void }) => ContextMenuItem[] {
  const snackbar = useSnackbar();
  const refreshShared = useRefreshShared();

  const confirmLeave = (list: SharedWishlist, onLeft?: () => void) =>
    Alert.alert(`${SHARED_MENU_TEXT.leave}?`, SHARED_MENU_TEXT.leaveConfirm, [
      { text: SHARED_MENU_TEXT.cancel, style: 'cancel' },
      {
        text: SHARED_MENU_TEXT.leave,
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveWishlist(list.uuid);
            onLeft?.();
            await refreshShared();
            snackbar.show({ icon: 'removed', text: SHARED_MENU_TEXT.left, object: list.name });
          } catch (e) {
            console.warn('Kunde inte lämna listan', e instanceof Error ? e.message : e);
            snackbar.show({ icon: 'error', text: SHARED_MENU_TEXT.error });
          }
        },
      },
    ]);

  return (list, { onLeft } = {}) => [
    ...(list.token
      ? [
          {
            label: SHARED_MENU_TEXT.share,
            icon: 'share' as const,
            onPress: () => void shareWishlistUrl(list.token!, list.name).catch(() => {}),
          },
        ]
      : []),
    { label: SHARED_MENU_TEXT.leave, icon: 'log-out' as const, onPress: () => confirmLeave(list, onLeft) },
  ];
}
