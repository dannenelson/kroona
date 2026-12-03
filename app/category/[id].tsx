// Kategorivy (brief 54): Kläder, Möbler, Elektronik eller Begagnat. Listan
// hämtas sida för sida ur listmotorn (brief 95): kategorin med alla nivåer
// under, eller Begagnat (produkter med ett begagnat erbjudande).
// "Fråga AI" till höger om rubriken (brief 78) öppnar dialogen avgränsad till
// kategorin. Filterraden (brief 77) har nivå 3 som snabbval (kön för Kläder, typ
// för Möbler och Elektronik, kategori för Begagnat). Nås från Kategorier på Hitta och Alla kategorier.
import { useMemo } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, spacing } from '../../theme';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../../components/ScreenTop';
import ScreenHeader from '../../components/ScreenHeader';
import FilteredProducts from '../../components/FilteredProducts';
import Pill from '../../components/Pill';
import { useListFilters } from '../../hooks/useProductFilters';
import type { CategoryLevel } from '../../lib/productFilters';
import { useCategory, useCategoryCardList } from '../../lib/db/hooks';
import { USED_CATEGORY } from '../../data/usedCategory';
import { LoadError, ProductGridPlaceholder } from '../../components/LoadState';

// Nivå 3-snabbval per kategori (brief 94: rötterna och nivå 2 i trädet;
// djupare nivåer får inga). Flikar och pillar enligt spec-forslag F2 tas i designtråden.
const LEVEL: Record<string, CategoryLevel> = {
  mode: 'gender',
  klader: 'gender',
  'hem-inredning': 'type',
  mobler: 'type',
  textil: 'type',
  dekor: 'type',
  elektronik: 'type',
  begagnat: 'category',
};

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  // Rotkorten (och Begagnat) från listan; övriga nivåer slås upp (brief 94).
  const cardsQuery = useCategoryCardList();
  const card = cardsQuery.data?.find((c) => c.id === id);
  const isUsed = id === USED_CATEGORY.id;
  const deepQuery = useCategory(id, !!cardsQuery.data && !card && !isUsed);
  const category = card ?? deepQuery.data ?? undefined;
  const selection = useMemo(() => (isUsed ? { used: true } : { category: id }), [isUsed, id]);
  const filters = useListFilters(
    selection,
    { screen: 'category', level: category ? LEVEL[category.id] : undefined },
    !!category,
  );

  if (cardsQuery.isLoading || deepQuery.isLoading || (cardsQuery.isError && !cardsQuery.data)) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + TOP_BAR_HEIGHT }]}>
        {cardsQuery.isError ? <LoadError onRetry={() => cardsQuery.refetch()} /> : <ProductGridPlaceholder />}
        <ScreenTop title="" scrollY={scrollY} />
      </View>
    );
  }

  if (!category) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + TOP_BAR_HEIGHT }]}>
        <ScreenHeader title="Kategorin finns inte" />
        <ScreenTop title="Kategorin finns inte" scrollY={scrollY} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84, som Produktdetalj). */}
      <FilteredProducts
        filters={filters}
        onScroll={onScroll}
        contentTop={insets.top + TOP_BAR_HEIGHT}
        contentBottom={insets.bottom + spacing.xxl}
        header={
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
        }
      />
      <ScreenTop title={category.name} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
}));
