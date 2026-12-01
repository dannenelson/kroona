// Kategorivy (brief 54): Kläder, Möbler eller Begagnat (data/categories.ts).
// "Fråga AI" till höger om rubriken (brief 78) öppnar dialogen avgränsad till
// kategorin. Filterraden (brief 77) har nivå 3 som snabbval (kön för Kläder, typ
// för Möbler och Elektronik, kategori för Begagnat). Nås från Kategorier på Hitta och Alla kategorier.
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, spacing, filterList } from '../../theme';
import FixedTop, { useFixedTop } from '../../components/FixedTop';
import ScreenHeader from '../../components/ScreenHeader';
import FilteredProducts from '../../components/FilteredProducts';
import Pill from '../../components/Pill';
import { getCategory, getCategoryProducts, type CategoryId } from '../../data/categories';
import { useProductFilters } from '../../hooks/useProductFilters';
import type { CategoryLevel } from '../../lib/productFilters';

const LEVEL: Record<CategoryId, CategoryLevel> = {
  klader: 'gender',
  mobler: 'type',
  elektronik: 'type',
  begagnat: 'category',
};

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Fast tillbaka, rubrik och Fråga AI (brief 83).
  const top = useFixedTop();
  const styles = useStyles();
  const category = getCategory(id);
  const products = useMemo(() => (category ? getCategoryProducts(category) : []), [category]);
  const filters = useProductFilters(products, { screen: 'category', level: category ? LEVEL[category.id] : undefined });

  if (!category) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <ScreenHeader title="Kategorin finns inte" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Innehållet skrollar in bakom den fasta toppen (brief 83). */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: top.height, paddingBottom: insets.bottom + spacing.xxl }}>
        <FilteredProducts filters={filters} style={styles.list} />
      </ScrollView>
      <FixedTop onHeight={top.setHeight}>
        <ScreenHeader
          title={category.name}
          action={
            <Pill
              size="filter"
              icon="stars"
              accessibilityLabel={`Fråga AI om ${category.name}`}
              onPress={() => router.push({ pathname: '/dialog', params: { scope: category.name } })}
            >
              Fråga AI
            </Pill>
          }
        />
      </FixedTop>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  // Rubriken → filterraden (brief 79: 24, samma som övriga listor).
  list: {
    marginTop: filterList.rowTop,
  },
}));
