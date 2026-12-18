// Produktlista med filter (brief 77, wireframes.md §10): filterrad,
// resultatrad och grid (masonry / en kolumn, valet delas med Följer), och
// tomläget "Inga produkter matchar" med Rensa filter. Tillståndet ligger i
// skärmens useProductFilters/useListFilters, så att rubriker kan visa antalet.
//
// Brief 95: listan är skärmens skrollande vy (ProductList, virtualiserad).
// Skärmens rubrik och intro skickas som `header` och skrollar med.
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, typography, spacing, filterList } from '../theme';
import FilterRow from './FilterRow';
import ResultBar from './ResultBar';
import ProductList, { type CardExtras } from './ProductList';
import Button from './Button';
import { LoadError, ProductGridPlaceholder } from './LoadState';
import { useFilterSheet } from './FilterSheet';
import { useSessionViewMode, type ViewMode } from '../hooks/useSessionViewMode';
import type { ProductFilters } from '../hooks/useProductFilters';
import { sortOptions } from '../lib/productFilters';

type Props = {
  filters: ProductFilters;
  /** Skärmens innehåll ovanför filterraden (rubrik, intro); skrollar med listan. */
  header?: ReactNode;
  /** Avstånd från `header` till filterraden. */
  headerGap?: number;
  /** Visas i stället för filterraden och listan (t.ex. "Inga träffar på …"). */
  replaceList?: ReactNode;
  /** Skärmens skrollhanterare (useScrollTitle). */
  onScroll?: ComponentProps<typeof ProductList>['onScroll'];
  /** Luft överst (under toppen) och nederst (hemindikatorn). */
  contentTop?: number;
  contentBottom?: number;
  /** Detaljvy med skärmövergång (Partner, Samling). */
  transitionAware?: boolean;
  /** Egen lista (brief 111): "Ta bort ur listan" på kort som inte längre säljs. */
  onRemoveItem?: (id: string) => void;
  /** Tillägg per kort (önskelistor, brief 137). */
  cardExtras?: CardExtras;
  /** Pillar först i filterraden (brief 137: Ledig). */
  leadingPills?: ComponentProps<typeof FilterRow>['leadingPills'];
  /** Eget vyval med det här förvalet, i stället för sessionens (brief 137: en kolumn i delade önskelistor). */
  ownViewMode?: ViewMode;
  /** Pull-to-refresh (brief 137: delad önskelista). */
  refreshControl?: ComponentProps<typeof ProductList>['refreshControl'];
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
  onRemoveItem,
  cardExtras,
  leadingPills,
  ownViewMode,
  refreshControl,
  style,
}: Props) {
  const styles = useStyles();
  const sessionViewMode = useSessionViewMode();
  const localViewMode = useState<ViewMode>(ownViewMode ?? 'masonry');
  const [viewMode, setViewMode] = ownViewMode ? localViewMode : sessionViewMode;
  const openFilterSheet = useFilterSheet();

  const listHeader = (
    <View style={{ paddingTop: contentTop }}>
      {header}
      {replaceList ?? (
        <View style={{ marginTop: header ? headerGap : 0 }}>
          <FilterRow filters={filters} onOpenFilter={() => openFilterSheet(filters)} leadingPills={leadingPills} />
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

  return (
    <ProductList
      items={replaceList ? [] : filters.items}
      viewMode={viewMode}
      header={listHeader}
      empty={empty}
      refreshing={filters.refreshing}
      loadingMore={filters.loadingMore}
      fetchMore={filters.fetchMore}
      onScroll={onScroll}
      contentBottom={contentBottom}
      transitionAware={transitionAware}
      onRemoveItem={onRemoveItem}
      cardExtras={cardExtras}
      refreshControl={refreshControl}
      style={style}
    />
  );
}

const useStyles = makeStyles((t) => ({
  resultBar: {
    marginTop: filterList.rowToResult,
  },
  resultToGrid: {
    height: filterList.resultToGrid,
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
