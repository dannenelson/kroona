// Önskemålen som märkta rader (rättelse efter brief 137): "Storlek: 38",
// "Antal: 2", "Kommentar: helst den mörka" under rubriken "Önskemål".
// Tomma värden visas inte (antal visas från 2, som på kortet); utan
// önskemål ritas ingenting, inte heller rubriken. Används i sheeten Reservera
// och i raden på Produktdetalj. Kortets rad (formatWish) är oförändrad.
import { Text, View } from 'react-native';
import { makeStyles, typography, spacing } from '../../theme';
import type { Wish } from '../../types/catalog';
import { WISH_TEXT } from './WishStep';

/** Märkta rader för önskemålen; tom lista utan önskemål. */
export function wishLines(wish: Wish | undefined): string[] {
  if (!wish) return [];
  return [
    wish.size ? `${WISH_TEXT.size}: ${wish.size}` : null,
    wish.quantity > 1 ? `${WISH_TEXT.quantity}: ${wish.quantity}` : null,
    wish.note ? `${WISH_TEXT.note}: ${wish.note}` : null,
  ].filter((l): l is string => !!l);
}

export default function WishDetails({ wish, title = WISH_TEXT.recipientTitle }: { wish: Wish | undefined; title?: string }) {
  const styles = useStyles();
  const lines = wishLines(wish);
  if (!lines.length) return null;
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{title}</Text>
      {lines.map((l) => (
        <Text key={l} style={styles.line}>
          {l}
        </Text>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  group: {
    gap: spacing.xs,
  },
  // Som rubrikerna i sheeten Önskemål: label i primärfärg, spacing.sm till innehållet.
  label: {
    ...typography.label,
    color: t.colors.textPrimary,
    marginBottom: spacing.sm - spacing.xs,
  },
  line: {
    ...typography.body,
    color: t.colors.textPrimary,
  },
}));
