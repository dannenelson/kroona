// Färgen på Produktdetalj: raden "Färg · <namn>" (brief 131) och under den
// modellens färger (brief 99, 114) som runda miniatyrer av produkternas tumnaglar
// i modellens fasta ordning (brief 117), den aktuella markerad med en ring där
// den står; raden skrollar så att den syns. En enda färg: bara textraden. Namnet
// är varianternas färg i databasen (butikens fält); saknas det står bara "Färg"
// ovanför rutorna, och utan rutor visas ingen rad alls (skärmen avgör).
// Tryck på en annan färg byter produkt på samma plats i hierarkin (skärmen avgör hur).
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { makeStyles, typography, spacing, radius, motion, colorSiblings } from '../../theme';
import ProductImage from '../ProductImage';
import type { Product } from '../../types/product';

type Props = {
  /** Produkten som visas: dess färgnamn står i rubriken. */
  current: Product;
  /** Modellens synliga produkter i fast ordning (samma oavsett vilken som visas). Tomt: inga rutor. */
  products: readonly Product[];
  onSelect: (id: string) => void;
};

/** Ringens plats runt bilden (ring + luft); finns på alla, så att raden inte hoppar när valet byts. */
const RING_SPACE = colorSiblings.ring + colorSiblings.ringGap;
const OUTER = colorSiblings.size + 2 * RING_SPACE;
/** spacing.sm mellan bilderna: ringens plats på båda sidor räknas in. */
const GAP = Math.max(0, spacing.sm - 2 * RING_SPACE);

/** Produktens färgnamn som källan skriver dem; undefined när källan inte anger någon. */
const colorName = (p: Product) => p.colors?.join(', ');

export default function ColorSiblings({ current, products, onSelect }: Props) {
  const styles = useStyles();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [viewWidth, setViewWidth] = useState(0);
  const currentId = current.id;
  const name = colorName(current);
  const index = products.findIndex((p) => p.id === currentId);
  // Den aktuella i mitten av raden när raden inte ryms (ScrollView stannar vid kanterna).
  useEffect(() => {
    if (!viewWidth || index < 0) return;
    const x = spacing.screenMargin - RING_SPACE + index * (OUTER + GAP) + OUTER / 2 - viewWidth / 2;
    scrollRef.current?.scrollTo({ x: Math.max(0, x), animated: false });
  }, [index, viewWidth]);
  return (
    <View style={styles.block}>
      <Text style={styles.title}>
        Färg
        {name ? (
          <>
            {' · '}
            <Text style={styles.name}>{name}</Text>
          </>
        ) : null}
      </Text>
      {products.length > 0 && (
      <ScrollView
        ref={scrollRef}
        onLayout={(e) => setViewWidth(e.nativeEvent.layout.width)}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        // Raden går ut till skärmkanten; första bilden linjerar med texten ovanför.
        style={styles.scroller}
      >
        {products.map((p) => {
          const selected = p.id === currentId;
          const color = colorName(p) ?? p.name;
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
      )}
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
  name: {
    color: t.colors.textPrimary,
  },
  // Blocket ligger inom skärmmarginalen; raden går ut till kanten och ringens
  // plats ligger utanför bildkanten, så att bilderna linjerar med texten.
  scroller: {
    marginHorizontal: -spacing.screenMargin,
  },
  row: {
    paddingHorizontal: spacing.screenMargin - RING_SPACE,
    gap: GAP,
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
