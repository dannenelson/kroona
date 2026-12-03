import { useMemo } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { spacing } from '../theme';
import { useCollections, useProductsBySlugs } from '../lib/db/hooks';
import { useSignalSummaries } from '../lib/db/home';
import type { CardItem } from '../lib/db/list';
import { cardImage } from '../lib/catalog';
import { ShelfPlaceholder } from './LoadState';
import { useSavedProducts } from '../context/SavedProductsContext';
import { useFollowedCollections } from '../context/FollowedCollectionsContext';
import { getKnownSignals } from '../lib/personalizationSignals';
import SectionTitle from './SectionTitle';
import ProductCard from './ProductCard';

const TITLE = 'Kanske intressant för dig';
const MAX_PRODUCTS = 10;
/** Kortens bredd och bildhöjd (som förut). */
const CARD_WIDTH = 140;
const RECOMMENDED_IMAGE_HEIGHT = 148;

// Statisk fallback — används ENDAST om inget sparat/följt ger några
// signaler. Samma "visa aldrig en tom sektion"-princip som MixRow.tsx redan
// följer (till skillnad från DiscoverBrandsRow, som medvetet döljer hela
// raden istället — den här raden är mer lik MixRow i syfte).
const FALLBACK_PRODUCT_IDS = ['1', '2', '3', '4'];

export default function RecommendedProductsRow() {
  const { savedProducts } = useSavedProducts();
  const { followedCollectionIds } = useFollowedCollections();
  const collectionsQuery = useCollections();
  const collections = useMemo(() => collectionsQuery.data?.collections ?? [], [collectionsQuery.data]);
  const knownSignals = useMemo(
    () => getKnownSignals(followedCollectionIds, savedProducts, collections),
    [followedCollectionIds, savedProducts, collections],
  );
  // Högst tio kort per signal från databasen (brief 96); ihopslagna här i
  // signalernas ordning, utan dubbletter, de tio första (som förut).
  const summaries = useSignalSummaries(knownSignals, MAX_PRODUCTS);
  // Reserven slås upp med slug (gamla slugs leder vidare, brief 95).
  const fallback = useProductsBySlugs(FALLBACK_PRODUCT_IDS);

  const products = useMemo<CardItem[]>(() => {
    const seen = new Set<string>();
    const matches: CardItem[] = [];
    for (const s of knownSignals.length > 0 ? (summaries.data ?? []) : []) {
      for (const p of s.items) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          matches.push(p);
        }
      }
    }
    if (matches.length > 0) return matches.slice(0, MAX_PRODUCTS);
    // Kortets form: tumnageln som bild, originalet för förhandshämtning (brief 97).
    return fallback.products.map((p) => ({ ...p, imageUrl: cardImage(p) ?? p.imageUrl, fullImageUrl: p.imageUrl }));
  }, [knownSignals, summaries.data, fallback.products]);

  if (collectionsQuery.isPending || (knownSignals.length > 0 && summaries.isPending) || fallback.isPending) {
    return <ShelfPlaceholder card={{ width: CARD_WIDTH, height: RECOMMENDED_IMAGE_HEIGHT }} />;
  }
  if (products.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title={TITLE} style={styles.title} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {products.map((product) => (
          <View key={product.id} style={styles.cardWrapper}>
            <ProductCard {...product} fixedHeight={RECOMMENDED_IMAGE_HEIGHT} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xxl,
  },
  title: {
    paddingHorizontal: spacing.screenMargin,
  },
  scroll: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.gutter,
  },
  cardWrapper: {
    width: CARD_WIDTH,
  },
});
