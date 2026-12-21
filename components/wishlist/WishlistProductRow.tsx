// Produktdetalj öppnad från en delad önskelista (brief 137, §11d.6; ändrad
// 2026-12-21): direkt under produktinformationen, ovanför Hållbarhet, i en
// ram som butikskorten (hårlinje `border`, ingen bakgrund, `radius.card`,
// padding 16). Innehåll: listans namn, önskemålen som märkta rader
// (WishDetails) och läget med Reservera / Ångra. Köp går som vanligt via
// erbjudandena. Säljs den inte längre visas ingen Reservera (brief 111).
// Läget läses om när skärmen får fokus.
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { makeStyles, typography, spacing, iconSize, radius } from '../../theme';
import Icon from '../Icon';
import ReservationState from './ReservationState';
import { useReservationActions } from './ReserveStep';
import WishDetails from './WishDetails';
import { useSharedWishlists, useWishlistState } from '../../lib/db/wishlists';

type Props = {
  /** Listans slug (routeparametern `wishlist`). */
  listSlug: string;
  productId: string;
  productName: string;
  thumbUri?: string;
  unavailable: boolean;
};

export default function WishlistProductRow({ listSlug, productId, productName, thumbUri, unavailable }: Props) {
  const styles = useStyles();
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
    <View style={styles.box}>
      <View style={styles.heading}>
        <Icon name="gift" size={iconSize.xs} color={styles.list.color} />
        <Text style={styles.list} numberOfLines={1}>
          {list.name}
        </Text>
      </View>
      <WishDetails wish={list.wishes[productId]} />
      <ReservationState
        state={state}
        unavailable={unavailable}
        onReserve={() => state && actions.openReserve(productId, productName, state, thumbUri)}
        onUndo={() => void actions.undo(productId)}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  box: {
    marginHorizontal: spacing.screenMargin,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
    borderRadius: radius.card,
    borderCurve: 'continuous',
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
