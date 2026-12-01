// Produktlistan i två vyer (brief 59, utbruten i brief 77): masonry med
// ProductCard M i den kolumn som är kortast, eller en kolumn med ProductCard L
// och bokmärke. Används av Följer och produktlistorna med filter.
import { View, useWindowDimensions } from 'react-native';
import { makeStyles, typography, spacing, followFeed, productCard } from '../theme';
import ProductCard from './ProductCard';
import { layoutMasonry, masonryRatio } from '../lib/followFeed';
import type { ViewMode } from '../hooks/useSessionViewMode';
import type { Product } from '../types/product';
import type { CardPrice } from '../lib/productFilters';

/** Ungefärlig texthöjd under bilden på ett M-kort (märke, två rader namn, pris, betyg),
 *  bara för att välja kortaste kolumn. */
const CARD_TEXT_HEIGHT =
  spacing.sm +
  typography.label.lineHeight +
  typography.body.lineHeight * 2 +
  typography.body.lineHeight +
  typography.caption.lineHeight +
  productCard.textGap * 2 +
  spacing.xs;

type Props = {
  products: Product[];
  viewMode: ViewMode;
  /** Priset kortet ska visa (filtrerade listor, brief 78). Saknas = produktens pris. */
  priceFor?: (product: Product) => CardPrice;
};

export default function ProductListView({ products, viewMode, priceFor }: Props) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const priceProps = (p: Product) => {
    if (!priceFor) return {};
    const c = priceFor(p);
    return { price: c.price, priceIsUsed: c.used, originalPrice: c.originalPrice };
  };
  if (viewMode === 'single') {
    return (
      // Egen nyckel per vy (brief 78): annars återanvänder React den yttre vyn
      // vid byte och en-kolumnskorten kan ligga kvar ovanpå masonry.
      <View key="single" style={styles.single}>
        {products.map((p) => (
          // Kortet har flex: 1; en egen ruta per kort (som ProductGrid) ger rätt höjd.
          <View key={p.id}>
            <ProductCard {...p} {...priceProps(p)} size="L" aspectRatio={followFeed.singleRatio} saveButton />
          </View>
        ))}
      </View>
    );
  }
  const columnWidth = (width - spacing.screenMargin * 2 - spacing.gutter) / 2;
  const columns = layoutMasonry(products, (p) => columnWidth / masonryRatio(p), CARD_TEXT_HEIGHT);
  return (
    <View key="masonry" style={styles.masonry}>
      {columns.map((col, i) => (
        <View key={i} style={styles.column}>
          {col.map((p) => (
            <View key={p.id}>
              <ProductCard {...p} {...priceProps(p)} aspectRatio={masonryRatio(p)} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  masonry: {
    flexDirection: 'row',
    gap: spacing.gutter,
    paddingHorizontal: spacing.screenMargin,
  },
  column: {
    flex: 1,
    gap: followFeed.masonryRowGap,
  },
  single: {
    gap: followFeed.singleRowGap,
    paddingHorizontal: spacing.screenMargin,
  },
}));
