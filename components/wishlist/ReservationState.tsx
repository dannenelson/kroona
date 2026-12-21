// Läget per produkt i en delad önskelista (brief 137, wireframes.md §11d.3).
// Under önskemålen på kortet och som rad på Produktdetalj. Bara för mottagare;
// ägaren ser aldrig något av det här.
// På kortet (rättelse efter brief 137) visas läget på bilden
// (ReservationOverlay), och raden under texten har bara knapparna
// (`onImage`): Reservera och Ångra.
// - Ledig: knappen Reservera (secondary, small).
// - Reserverad av dig: bock, "Reserverad av dig" och textknappen Ångra.
// - Reserverad: "Reserverad" (bilden tonas ned av kortet), ingen knapp.
// - Antal över 1: "1 av 3 reserverade", knappen finns kvar tills alla är
//   tagna, och den egna andelen som "Du har reserverat 2" med Ångra.
// Säljs inte längre (brief 111): inget läge och ingen Reservera.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { makeStyles, useTheme, typography, fonts, spacing, iconSize, motion, overlay, radius } from '../../theme';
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
  mineOnImage: 'Du har reserverat',
};

type Props = {
  state: ItemState | undefined;
  unavailable?: boolean;
  /** Reservera, eller ändra den egna reservationens antal. */
  onReserve: () => void;
  onUndo: () => void;
  /** Kortets storlek (M i masonry, L i en kolumn) eller Produktdetalj. */
  size?: 'M' | 'L';
  /** Läget visas på bilden (ReservationOverlay): här bara Reservera och Ångra. */
  onImage?: boolean;
};

export default function ReservationState({ state, unavailable = false, onReserve, onUndo, size = 'L', onImage = false }: Props) {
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

  if (onImage) {
    if (!free && reservedByMe === 0) return null;
    return (
      <View style={[styles.block, styles.row]}>
        {free ? reserveButton : null}
        {reservedByMe > 0 ? undo : null}
      </View>
    );
  }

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

/**
 * Läget på kortets bild (rättelse efter brief 137). Fasta färger för foto
 * (`overlay`), så att kontrasten är densamma i ljust och mörkt tema.
 * - Helt reserverad av andra: scrim, `gift` och "Reserverad" i mitten.
 * - Reserverad av mig: scrim, bock och "Du har reserverat" (Ångra ligger på kortet).
 * - Delvis reserverad (antal över 1): etiketten "1 av 3 reserverade" nere till vänster, utan scrim.
 */
export function ReservationOverlay({ state, unavailable = false }: { state: ItemState | undefined; unavailable?: boolean }) {
  const styles = useStyles();
  if (!state || unavailable) return null;
  const { quantity, reservedTotal, reservedByMe } = state;
  if (reservedByMe > 0 || reservedTotal >= quantity) {
    const mine = reservedByMe > 0;
    return (
      <View style={[StyleSheet.absoluteFill, styles.scrim]} pointerEvents="none">
        <Icon name={mine ? 'check' : 'gift'} size={iconSize.lg} color={overlay.onPhoto} />
        <Text style={styles.overlayText}>{mine ? STATE_TEXT.mineOnImage : STATE_TEXT.taken}</Text>
      </View>
    );
  }
  if (reservedTotal > 0) {
    return (
      <View style={styles.label} pointerEvents="none">
        <Text style={styles.labelText}>{STATE_TEXT.partly(reservedTotal, quantity)}</Text>
      </View>
    );
  }
  return null;
}

const useStyles = makeStyles((t) => ({
  scrim: {
    backgroundColor: overlay.scrimSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  overlayText: {
    ...typography.label,
    fontFamily: fonts.ui500,
    color: overlay.onPhoto,
    textAlign: 'center',
  },
  // Som kortets märke (Nyhet/Begagnad), men nere till vänster.
  label: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    backgroundColor: overlay.scrimSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  labelText: {
    ...typography.caption,
    color: overlay.onPhoto,
  },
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
