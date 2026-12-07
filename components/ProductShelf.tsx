// Produkthylla (brief 107): en horisontell, skrollbar rad med de mindre
// produktkorten, samma bredd och bildhöjd på alla (`productCard.shelf`).
// Används av Hems "Kanske intressant för dig" och av dialogen. Raden börjar vid
// skärmmarginalen och skrollar ut till skärmkanten: lägg den i full skärmbredd.
// Korten sköter själva tryck (Produktdetalj med zoom) och långt tryck (kontextmenyn).
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { spacing, productCard } from '../theme';
import ProductCard from './ProductCard';
import type { CardItem } from '../lib/db/list';

type Props = {
  products: CardItem[];
  style?: StyleProp<ViewStyle>;
};

export default function ProductShelf({ products, style }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={style}
      contentContainerStyle={styles.scroll}
    >
      {products.map((product) => (
        <View key={product.id} style={styles.cardWrapper}>
          <ProductCard {...product} fixedHeight={productCard.shelf.imageHeight} />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.gutter,
  },
  cardWrapper: {
    width: productCard.shelf.width,
  },
});
