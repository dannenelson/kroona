// Läget per produkt i en delad önskelista (brief 137, wireframes.md §11d.3).
// Under önskemålen på kortet och som rad på Produktdetalj. Bara för mottagare;
// ägaren ser aldrig något av det här.
// - Ledig: knappen Reservera (secondary, small).
// - Reserverad av dig: bock, "Reserverad av dig" och textknappen Ångra.
// - Reserverad: "Reserverad" (bilden tonas ned av kortet), ingen knapp.
// - Antal över 1: "1 av 3 reserverade", knappen finns kvar tills alla är
//   tagna, och den egna andelen som "Du har reserverat 2" med Ångra.
// Säljs inte längre (brief 111): inget läge och ingen Reservera.
import { Pressable, Text, View } from 'react-native';
import { makeStyles, useTheme, typography, fonts, spacing, iconSize, motion } from '../../theme';
import Button from '../Button';
import Icon from '../Icon';
import type { ItemState } from '../../lib/db/wishlists';

export const STATE_TEXT = {
  reserve: 'Reservera',
  mine: 'Reserverad av dig',
  undo: 'Ångra',
  taken: 'Reserverad',
  partly: (reserved: number, quantity: number) => `${reserved} av ${quantity} reserverade`,
  myShare: (n: number) => `Du har reserverat ${n}`,
};

type Props = {
  state: ItemState | undefined;
  unavailable?: boolean;
  /** Reservera, eller ändra den egna reservationens antal. */
  onReserve: () => void;
  onUndo: () => void;
  /** Kortets storlek (M i masonry, L i en kolumn) eller Produktdetalj. */
  size?: 'M' | 'L';
};

/** Alla är reserverade av andra: kortets bild tonas ned. */
export const isTakenByOthers = (s: ItemState | undefined) => !!s && s.reservedTotal >= s.quantity && s.reservedByMe === 0;

export default function ReservationState({ state, unavailable = false, onReserve, onUndo, size = 'L' }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (!state || unavailable) return null;
  const { quantity, reservedTotal, reservedByMe } = state;
  const free = reservedTotal < quantity;
  const text = size === 'L' ? styles.textL : styles.textM;

  const undo = (
    <Pressable onPress={onUndo} accessibilityRole="button" hitSlop={spacing.sm} style={({ pressed }) => pressed && styles.pressed}>
      <Text style={[text, styles.undo]}>{STATE_TEXT.undo}</Text>
    </Pressable>
  );
  const reserveButton = (
    <Button variant="secondary" size="compact" onPress={onReserve} style={styles.button}>
      {STATE_TEXT.reserve}
    </Button>
  );

  if (quantity === 1) {
    if (reservedByMe > 0) {
      return (
        <View style={[styles.block, styles.row]}>
          <Icon name="check" size={iconSize.sm} color={colors.textPrimary} />
          <Text style={[text, styles.primary]}>{STATE_TEXT.mine}</Text>
          {undo}
        </View>
      );
    }
    return <View style={styles.block}>{free ? reserveButton : <Text style={[text, styles.secondary]}>{STATE_TEXT.taken}</Text>}</View>;
  }

  return (
    <View style={styles.block}>
      {reservedTotal > 0 ? <Text style={[text, styles.secondary]}>{STATE_TEXT.partly(reservedTotal, quantity)}</Text> : null}
      {reservedByMe > 0 ? (
        <View style={styles.row}>
          <Icon name="check" size={iconSize.sm} color={colors.textPrimary} />
          <Text style={[text, styles.primary]}>{STATE_TEXT.myShare(reservedByMe)}</Text>
          {undo}
        </View>
      ) : null}
      {free ? reserveButton : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: {
    paddingTop: spacing.sm,
    gap: spacing.xs,
    alignItems: 'flex-start',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  textL: {
    ...typography.label,
  },
  textM: {
    ...typography.caption,
  },
  primary: {
    color: t.colors.textPrimary,
  },
  secondary: {
    color: t.colors.textSecondary,
  },
  undo: {
    fontFamily: fonts.ui500,
    color: t.colors.textPrimary,
    textDecorationLine: 'underline',
    marginLeft: spacing.xs,
  },
  button: {
    marginTop: spacing.xs,
  },
  pressed: {
    opacity: motion.pressedTextOpacity,
  },
}));
