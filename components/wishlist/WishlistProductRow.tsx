// Produktdetalj öppnad från en delad önskelista (brief 137, §11d.6): en rad
// ovanför "Köp hos" med listans namn, ägarens önskemål, läget och knappen.
// Köp går som vanligt via erbjudandena. Säljs den inte längre visas ingen
// Reservera (brief 111). Läget läses om när skärmen får fokus.
import { useCallback } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { makeStyles, typography, spacing, iconSize } from '../../theme';
import Icon from '../Icon';
import ReservationState from './ReservationState';
import { useReservationActions } from './ReserveStep';
import { formatWish } from './WishStep';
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
  const wish = formatWish(list.wishes[productId]);

  return (
    <View style={styles.row}>
      <View style={styles.heading}>
        <Icon name="gift" size={iconSize.xs} color={styles.list.color} />
        <Text style={styles.list} numberOfLines={1}>
          {list.name}
        </Text>
      </View>
      {wish ? <Text style={styles.wish}>{wish}</Text> : null}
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
  row: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.xs,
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
  wish: {
    ...typography.body,
    color: t.colors.textPrimary,
  },
}));
