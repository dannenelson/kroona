// "Finns i N färger" på Produktdetalj (brief 114): modellens färger (brief 99)
// som runda miniatyrer av produkternas tumnaglar, den aktuella först och
// markerad med en ring. Bilder, inte färgprover: färgnamnen i butikernas filer
// är oregelbundna. Raden skrollar i sidled när den inte ryms. Tryck på en annan
// färg byter produkt på samma plats i hierarkin (skärmen avgör hur).
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { makeStyles, typography, spacing, radius, motion, colorSiblings } from '../../theme';
import ProductImage from '../ProductImage';
import type { Product } from '../../types/product';

type Props = {
  /** Modellens synliga produkter, den aktuella först. */
  products: readonly Product[];
  currentId: string;
  onSelect: (id: string) => void;
};

/** Ringens plats runt bilden (ring + luft); finns på alla, så att raden inte hoppar när valet byts. */
const RING_SPACE = colorSiblings.ring + colorSiblings.ringGap;
const OUTER = colorSiblings.size + 2 * RING_SPACE;

export default function ColorSiblings({ products, currentId, onSelect }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.block}>
      <Text style={styles.title}>{`Finns i ${products.length} färger`}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        // Raden går ut till skärmkanten; första bilden linjerar med texten ovanför.
        style={styles.scroller}
      >
        {products.map((p) => {
          const selected = p.id === currentId;
          const color = p.colors?.[0] ?? p.name;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={selected ? `${color}, vald` : color}
              accessibilityState={{ selected }}
              disabled={selected}
              onPress={() => onSelect(p.id)}
              style={({ pressed }) => [styles.outer, selected && styles.ring, pressed && styles.pressed]}
            >
              <View style={styles.thumb}>
                <ProductImage uri={p.thumbUrl ?? p.imageUrl} style={StyleSheet.absoluteFill} recyclingKey={p.id} />
                <View pointerEvents="none" style={styles.edge} />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: {
    gap: spacing.sm,
  },
  title: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  // Blocket ligger inom skärmmarginalen; raden går ut till kanten och ringens
  // plats ligger utanför bildkanten, så att bilderna linjerar med texten.
  scroller: {
    marginHorizontal: -spacing.screenMargin,
  },
  row: {
    paddingHorizontal: spacing.screenMargin - RING_SPACE,
    // spacing.sm mellan bilderna: ringens plats på båda sidor räknas in.
    gap: Math.max(0, spacing.sm - 2 * RING_SPACE),
  },
  outer: {
    width: OUTER,
    height: OUTER,
    borderRadius: radius.full,
    borderWidth: colorSiblings.ring,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    borderColor: t.colors.textPrimary,
  },
  pressed: {
    opacity: motion.pressedOpacity,
  },
  thumb: {
    width: colorSiblings.size,
    height: colorSiblings.size,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: t.colors.placeholder,
  },
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.full,
    borderWidth: colorSiblings.edge,
    borderColor: t.colors.imageEdge,
  },
}));
