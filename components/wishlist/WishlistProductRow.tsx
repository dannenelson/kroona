// Produktdetalj öppnad från en delad önskelista (brief 137, §11d.6; ändrad
// 2026-12-21): direkt under produktinformationen, ovanför Hållbarhet, i en
// ram som butikskorten (1 px `pressed`, ingen bakgrund, `radius.card`,
// padding 16). Innehåll: listans namn, önskemålen som märkta rader
// (WishDetails) och läget med Reservera / Ångra. Köp går som vanligt via
// erbjudandena. Säljs den inte längre visas ingen Reservera (brief 111).
// Läget läses om när skärmen får fokus.
import { useCallback, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { makeStyles, typography, spacing, iconSize, radius } from '../../theme';
import Icon from '../Icon';
import ReservationState from './ReservationState';
import { useReservationActions } from './ReserveStep';
import WishDetails from './WishDetails';
import { useSharedWishlists, useWishlistState } from '../../lib/db/wishlists';
import Button from '../Button';
import { useSheet } from '../Sheet';
import { WISH_TEXT, hasWish, makeWishStep } from './WishStep';
import { useUserCollections } from '../../context/UserCollectionsContext';

type Props = {
  /** Listans slug (routeparametern `wishlist`). */
  listSlug: string;
  productId: string;
  productName: string;
  thumbUri?: string;
  unavailable: boolean;
};

export default function WishlistProductRow({ listSlug, productId, productName, thumbUri, unavailable }: Props) {
  const list = useSharedWishlists().lists.find((l) => l.slug === listSlug);
  const { states, refetch } = useWishlistState(list?.uuid);
  const actions = useReservationActions(list);
  useFocusEffect(
    useCallback(() => {
      if (list) void refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list?.uuid]),
  );
  if (!list) return null;
  const state = states.get(productId);

  return (
    <WishlistFrame name={list.name}>
      <WishDetails wish={list.wishes[productId]} />
      <ReservationState
        state={state}
        unavailable={unavailable}
        onReserve={() => state && actions.openReserve(productId, productName, state, thumbUri)}
        onUndo={() => void actions.undo(productId)}
      />
    </WishlistFrame>
  );
}

/**
 * Ägarens ram på Produktdetalj (2026-12-21), öppnad från den egna
 * önskelistan: listans namn, "Dina detaljer" med de märkta raderna och
 * Ändra detaljer, eller utan detaljer bara Lägg till detaljer. Aldrig något
 * om reservationer: läser bara den egna listan.
 */
export function OwnWishlistProductRow({ listSlug, productId, productName }: { listSlug: string; productId: string; productName: string }) {
  const styles = useStyles();
  const sheet = useSheet();
  const list = useUserCollections().getUserCollection(listSlug);
  if (!list || list.kind !== 'wishlist') return null;
  const wish = list.wishes?.[productId];
  const filled = hasWish(wish);
  return (
    <WishlistFrame name={list.name}>
      {filled ? <WishDetails wish={wish} title={WISH_TEXT.yours} /> : null}
      <Button variant="secondary" size="compact" style={styles.button} onPress={() => sheet.open(makeWishStep(list, productId, productName))}>
        {filled ? WISH_TEXT.edit : WISH_TEXT.add}
      </Button>
    </WishlistFrame>
  );
}

/** Ramen (som butikskorten): listans namn med gåva överst, sedan innehållet. */
function WishlistFrame({ name, children }: { name: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.box}>
      <View style={styles.heading}>
        <Icon name="gift" size={iconSize.xs} color={styles.list.color} />
        <Text style={styles.list} numberOfLines={1}>
          {name}
        </Text>
      </View>
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  box: {
    marginHorizontal: spacing.screenMargin,
    padding: spacing.lg,
    gap: spacing.md,
    // 1 px i `pressed` (2026-12-21): hårlinjen i `border` syntes knappt.
    // Mörkt #353840 mot #15171B, ljust #DCDFE3 mot #F5F6F8.
    borderWidth: 1,
    borderColor: t.colors.pressed,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  // Vänsterställd i ramen (Button centreras annars).
  button: {
    alignSelf: 'flex-start',
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  list: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
}));
