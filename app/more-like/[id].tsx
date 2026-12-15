// "Mer som <namn>" (brief 127), från "Hitta fler" på en egen samling eller
// önskelista: produkter i samma kategorier eller från samma varumärken, utom de
// som redan ligger i listan. Urvalet görs av listmotorn (like_products).
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing } from '../../theme';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../../components/ScreenTop';
import ScreenHeader from '../../components/ScreenHeader';
import FilteredProducts from '../../components/FilteredProducts';
import { ProductGridPlaceholder } from '../../components/LoadState';
import { useListFilters } from '../../hooks/useProductFilters';
import { useUserCollections } from '../../context/UserCollectionsContext';
import { currentSlug } from '../../data/productSlugs';
import type { ListSelection } from '../../lib/db/list';

const NOTHING: ListSelection = { like_products: [] };

export default function MoreLikeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  const collection = useUserCollections().getUserCollection(id);
  // Urvalet ligger fast medan vyn är öppen: sparar man en produkt härifrån i
  // samlingen ska listan inte laddas om och hoppa. Nästa gång är den borta.
  const [selection, setSelection] = useState<ListSelection>();
  if (!selection && collection) setSelection({ like_products: collection.productIds.map(currentSlug).sort() });
  const filters = useListFilters(selection ?? NOTHING, { screen: 'collection' }, !!selection);
  const title = collection ? `Mer som ${collection.name}` : 'Mer som samlingen';

  return (
    <View style={styles.container}>
      <FilteredProducts
        filters={filters}
        onScroll={onScroll}
        contentTop={insets.top + TOP_BAR_HEIGHT}
        contentBottom={insets.bottom + spacing.xxl}
        header={<ScreenHeader title={title} />}
        // Inget att föreslå: inte "ta bort något filter".
        replaceList={
          !selection ? (
            <ProductGridPlaceholder style={styles.loading} />
          ) : filters.baseTotal === 0 ? <Text style={styles.empty}>Det finns inga fler liknande produkter just nu.</Text> : undefined
        }
      />
      <ScreenTop title={title} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  loading: {
    paddingTop: spacing.xl,
  },
  empty: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xl,
  },
}));
