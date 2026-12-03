// Produktlista med filter (brief 77, wireframes.md §10): filterrad,
// resultatrad och grid (masonry / en kolumn, valet delas med Följer), och
// tomläget "Inga produkter matchar" med Rensa filter. Tillståndet ligger i
// skärmens useProductFilters/useListFilters, så att rubriker kan visa antalet.
//
// Brief 95: listan är skärmens skrollande vy (FlashList v2, virtualiserad) så
// att bara korten nära skärmen ritas. Skärmens rubrik och intro skickas som
// `header` och skrollar med; nästa sida hämtas när man närmar sig slutet.
// Masonry: FlashList lägger varje kort i den kolumn som är kortast.
import { createContext, memo, useCallback, useContext, useEffect, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import Reanimated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Transition from 'react-native-screen-transitions';
import { makeStyles, useTheme, typography, spacing, filterList, followFeed, motion } from '../theme';
import FilterRow from './FilterRow';
import ResultBar from './ResultBar';
import ProductCard from './ProductCard';
import Button from './Button';
import { LoadError, ProductGridPlaceholder } from './LoadState';
import { useFilterSheet } from './FilterSheet';
import { useSessionViewMode } from '../hooks/useSessionViewMode';
import type { ProductFilters } from '../hooks/useProductFilters';
import { sortOptions } from '../lib/productFilters';
import { masonryRatio } from '../lib/followFeed';
import type { CardItem } from '../lib/db/list';

const AnimatedFlashList = Reanimated.createAnimatedComponent(FlashList<CardItem>);
/** Samma lista i detaljvyer med skärmövergång (Partner, Samling): skrollen
 *  samarbetar med stäng-gesten som Transition.ScrollView. */
const TransitionFlashList = Transition.createTransitionAwareComponent(FlashList<CardItem>, { isScrollable: true });

/** Kortens opacitet (nedtonade medan ett nytt resultat hämtas). Ett delat
 *  värde, så att korten (memo) inte ritas om när det ändras. */
const DimContext = createContext<SharedValue<number> | null>(null);

/** Halva mellanrummet mellan kolumnerna: varje kort har det på båda sidor. */
const HALF_GUTTER = spacing.gutter / 2;
/** Listans sidomarginal, så att yttre kanten hamnar på skärmmarginalen. */
const LIST_SIDE = spacing.screenMargin - HALF_GUTTER;

type Props = {
  filters: ProductFilters;
  /** Skärmens innehåll ovanför filterraden (rubrik, intro); skrollar med listan. */
  header?: ReactNode;
  /** Avstånd från `header` till filterraden. */
  headerGap?: number;
  /** Visas i stället för filterraden och listan (t.ex. "Inga träffar på …"). */
  replaceList?: ReactNode;
  /** Skärmens skrollhanterare (useScrollTitle). */
  onScroll?: ComponentProps<typeof Reanimated.ScrollView>['onScroll'];
  /** Luft överst (under toppen) och nederst (hemindikatorn). */
  contentTop?: number;
  contentBottom?: number;
  /** Detaljvy med skärmövergång (se TransitionFlashList). */
  transitionAware?: boolean;
  style?: StyleProp<ViewStyle>;
};

export default function FilteredProducts({
  filters,
  header,
  headerGap = filterList.rowTop,
  replaceList,
  onScroll,
  contentTop = 0,
  contentBottom = 0,
  transitionAware = false,
  style,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [viewMode, setViewMode] = useSessionViewMode();
  const openFilterSheet = useFilterSheet();
  const single = viewMode === 'single';
  // Tona ned korten medan ett nytt resultat hämtas efter filter- eller sorteringsbyte.
  const dim = useSharedValue(1);
  useEffect(() => {
    dim.value = withTiming(filters.refreshing ? motion.refreshingOpacity : 1, { duration: motion.duration.fast });
  }, [dim, filters.refreshing]);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<CardItem>) => <ListCard item={item} single={single} />,
    [single],
  );

  const listHeader = (
    <View style={{ paddingTop: contentTop }}>
      {header}
      {replaceList ?? (
        <View style={{ marginTop: header ? headerGap : 0 }}>
          <FilterRow filters={filters} onOpenFilter={() => openFilterSheet(filters)} />
          <ResultBar
            count={filters.total}
            loading={filters.refreshing}
            options={sortOptions(filters.options.screen, filters.options.ownList)}
            sort={filters.sort}
            onSort={filters.setSort}
            viewMode={viewMode}
            onViewMode={setViewMode}
            style={styles.resultBar}
          />
          <View style={styles.resultToGrid} />
        </View>
      )}
    </View>
  );

  const empty = replaceList ? null : filters.loading ? (
    <ProductGridPlaceholder />
  ) : filters.error ? (
    <LoadError onRetry={filters.refetch} />
  ) : (
    <View style={styles.empty}>
      <View style={styles.emptyText}>
        <Text style={styles.emptyTitle}>Inga produkter matchar</Text>
        <Text style={styles.emptyHint}>Prova att ta bort något filter.</Text>
      </View>
      <Button variant="secondary" onPress={filters.clear}>
        Rensa filter
      </Button>
    </View>
  );

  const List = (transitionAware ? TransitionFlashList : AnimatedFlashList) as typeof AnimatedFlashList;
  return (
    <DimContext.Provider value={dim}>
    <List
      // Samma lista i båda vyerna: FlashList byter layout (masonry/en kolumn)
      // själv, så skrollen står kvar när vyn byts (ingen `key`, brief 95).
      data={replaceList ? [] : filters.items}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      numColumns={single ? 1 : 2}
      masonry={!single}
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      // Av (brief 95): på som standard förankrar FlashList listan vid den
      // första synliga produkten. När ett filter eller en sortering byter
      // resultatet och den produkten finns kvar längre ned skrollade listan
      // dit. Listan växer bara nedåt (nästa sida), så förankringen behövs inte.
      maintainVisibleContentPosition={{ disabled: true }}
      ListHeaderComponent={listHeader}
      ListHeaderComponentStyle={styles.fullWidth}
      ListEmptyComponent={empty ? <View style={styles.fullWidth}>{empty}</View> : null}
      ListFooterComponent={
        <View style={[styles.fullWidth, { paddingBottom: contentBottom }]}>
          {filters.loadingMore ? <ActivityIndicator color={colors.textSecondary} style={styles.more} /> : null}
        </View>
      }
      onEndReached={filters.fetchMore}
      onEndReachedThreshold={1}
      contentContainerStyle={styles.content}
      style={style}
    />
    </DimContext.Provider>
  );
}

/** Ett kort i listan: M i masonry, L i en kolumn (med bokmärke). */
const ListCard = memo(function ListCard({ item, single }: { item: CardItem; single: boolean }) {
  const styles = useStyles();
  const dim = useContext(DimContext);
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim ? dim.value : 1 }));
  if (single) {
    return (
      <Reanimated.View style={[styles.cell, styles.singleCell, dimStyle]}>
        <ProductCard {...item} size="L" aspectRatio={followFeed.singleRatio} saveButton />
      </Reanimated.View>
    );
  }
  // Bilden får kolumnens bredd och höjden ur proportionen; FlashList mäter kortet.
  return (
    <Reanimated.View style={[styles.cell, styles.masonryCell, dimStyle]}>
      <ProductCard {...item} aspectRatio={masonryRatio(item)} />
    </Reanimated.View>
  );
});

const useStyles = makeStyles((t) => ({
  content: {
    paddingHorizontal: LIST_SIDE,
  },
  // Rubrik, filterrad och tomlägen går kant i kant som förut (listan har
  // en halv kolumnspalt mindre marginal än skärmen).
  fullWidth: {
    marginHorizontal: -LIST_SIDE,
  },
  resultBar: {
    marginTop: filterList.rowToResult,
  },
  resultToGrid: {
    height: filterList.resultToGrid,
  },
  cell: {
    paddingHorizontal: HALF_GUTTER,
  },
  masonryCell: {
    paddingBottom: followFeed.masonryRowGap,
  },
  singleCell: {
    paddingBottom: followFeed.singleRowGap,
  },
  more: {
    paddingVertical: spacing.lg,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxl,
  },
  emptyText: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.title2,
    color: t.colors.textPrimary,
    textAlign: 'center',
  },
  emptyHint: {
    ...typography.body,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
}));
