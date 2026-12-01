// Kategorivy (brief 54): Kläder, Möbler eller Begagnat (data/categories.ts).
// "Fråga om …" öppnar dialogen avgränsad till kategorin. Filterraden (brief 77)
// har nivå 3 som snabbval (kön för Kläder, typ för Möbler och Elektronik,
// kategori för Begagnat). Nås från Kategorier på Hitta och Alla kategorier.
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, typography, spacing, radius, iconSize, findCards, filterList } from '../../theme';
import EdgeFade from '../../components/EdgeFade';
import ScreenHeader from '../../components/ScreenHeader';
import FilteredProducts from '../../components/FilteredProducts';
import Icon from '../../components/Icon';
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
  const { colors } = useTheme();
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
      {/* Innehållet skrollar bakom statusfältet under den gemensamma kantblurren (EdgeFade). */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xxl }}>
        <ScreenHeader title={category.name}>
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => router.push({ pathname: '/dialog', params: { scope: category.name } })}
              accessibilityRole="button"
              style={({ pressed }) => [styles.ask, pressed && styles.askPressed]}
            >
              <Icon name="stars" color={colors.textPrimary} size={iconSize.sm} />
              <Text style={styles.askLabel}>Fråga om {category.name}</Text>
            </Pressable>
          </View>
        </ScreenHeader>

        <FilteredProducts filters={filters} style={styles.list} />
      </ScrollView>
      <EdgeFade position="top" />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  // "Fråga om …": pill 40 hög, surface2 med kant (brief 54).
  ask: {
    height: findCards.askChipHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
  },
  askPressed: {
    backgroundColor: t.colors.pressed,
  },
  askLabel: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  list: {
    marginTop: filterList.rowTop,
  },
}));
