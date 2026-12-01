// Sökresultat (brief 53): träffar för en fritextsökning (param `q`) eller en
// idé från Hitta (param `idea`, data/ideas.ts). Fältet överst öppnar sökläget
// igen; bannern leder till dialogen med söktermen som både första fråga och
// avgränsning (scope). Under den filterraden, resultatraden och griden (brief 77):
// Begagnat är ett snabbval och Nytt blev sorteringen Nyast. Från ett idékort
// blir idéns maxpris och material vanliga valda filter. Från dialogen (param
// `chips`, tolkningen avdelad med |) visas DialogChips över filterraden; ingen
// skärm öppnar Sökresultat från dialogen än (Fas 0: chipsen är bara visuella).
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, typography, spacing, radius, iconSize, touchTarget, filterList } from '../theme';
import IconButton from '../components/IconButton';
import AskBar from '../components/AskBar';
import FilteredProducts from '../components/FilteredProducts';
import Button from '../components/Button';
import Icon from '../components/Icon';
import { getIdea } from '../data/ideas';
import { searchProducts } from '../lib/search';
import { getProductsForFilter } from '../lib/catalog';
import { useProductFilters } from '../hooks/useProductFilters';
import { ideaFilterState } from '../lib/productFilters';
import DialogChips from '../components/DialogChips';

export default function ResultsScreen() {
  const params = useLocalSearchParams<{ q?: string; idea?: string; chips?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useStyles();

  const idea = getIdea(params.idea);
  const term = idea?.title ?? (typeof params.q === 'string' ? params.q.trim() : '');
  const all = useMemo(
    () => (idea ? getProductsForFilter(ideaFilterState(idea.filter).base) : searchProducts(term)),
    [idea, term],
  );
  const filters = useProductFilters(all, {
    screen: 'search',
    initialState: idea ? ideaFilterState(idea.filter).state : undefined,
  });
  const dialogChips = typeof params.chips === 'string' ? params.chips.split('|').filter(Boolean) : [];

  const openDialog = (scoped: boolean) =>
    router.push({ pathname: '/dialog', params: scoped ? { query: term, scope: term } : { query: term } });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topRow}>
        <IconButton name="back-arrow" tone="theme" accessibilityLabel="Tillbaka" onPress={() => router.back()} />
        {/* Sök om (brief 54): sökläget ERSÄTTER resultatet, och den nya sökningen
            ersätter i sin tur sökläget, så att tillbaka går dit man var före
            första sökningen. "Avbryt" i sökläget återställer detta resultat. */}
        <AskBar
          inline
          icon="search"
          value={term}
          style={styles.field}
          onPress={() =>
            router.replace({
              pathname: '/search',
              params: idea ? { q: term, fromIdea: idea.id } : { q: term, fromQ: term },
            })
          }
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
      >
        {all.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Inga träffar på ”{term}”</Text>
            <Button variant="secondary" icon="stars" onPress={() => openDialog(false)}>
              {`Fråga om ”${term}”`}
            </Button>
          </View>
        ) : (
          <>
            <Pressable
              onPress={() => openDialog(true)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.banner, pressed && styles.bannerPressed]}
            >
              <View style={styles.bannerIcon}>
                <Icon name="stars" color={colors.textPrimary} size={iconSize.md} />
              </View>
              <View style={styles.bannerText}>
                <Text style={styles.bannerTitle}>Osäker på vad du behöver?</Text>
                <Text style={styles.bannerSubtitle} numberOfLines={2}>
                  Få hjälp att välja till ”{term}”
                </Text>
              </View>
              <Icon name="chevron-right" color={colors.textSecondary} size={iconSize.chevron} />
            </Pressable>

            <FilteredProducts
              filters={filters}
              style={styles.list}
              above={
                dialogChips.length > 0 ? (
                  // Tillbaka till dialogen där man var (den ligger under i stacken).
                  <DialogChips chips={dialogChips} onPress={() => router.back()} />
                ) : undefined
              }
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.sm,
  },
  field: {
    flex: 1,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.screenMargin,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    backgroundColor: t.colors.surface,
  },
  bannerPressed: {
    backgroundColor: t.colors.pressed,
  },
  bannerIcon: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.full,
    backgroundColor: t.colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: {
    flex: 1,
    gap: 2, // lokal optisk luft: titel → undertext
  },
  bannerTitle: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  bannerSubtitle: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  list: {
    marginTop: filterList.rowTop,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxxl,
  },
  emptyTitle: {
    ...typography.headline,
    color: t.colors.textPrimary,
    textAlign: 'center',
  },
}));
