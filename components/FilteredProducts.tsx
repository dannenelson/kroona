// Produktlista med filter (brief 77, wireframes.md §10): filterrad,
// resultatrad och grid (masonry / en kolumn, valet delas med Följer), och
// tomläget "Inga produkter matchar" med Rensa filter. Tillståndet ligger i
// skärmens useProductFilters, så att rubriker kan visa antalet.
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, typography, spacing, filterList } from '../theme';
import FilterRow from './FilterRow';
import ResultBar from './ResultBar';
import ProductListView from './ProductListView';
import Button from './Button';
import { useFilterSheet } from './FilterSheet';
import { useSessionViewMode } from '../hooks/useSessionViewMode';
import type { ProductFilters } from '../hooks/useProductFilters';
import { cardPriceFor, sortOptions } from '../lib/productFilters';

type Props = {
  filters: ProductFilters;
  /** Innehåll över filterraden (Sökresultat från dialogen: DialogChips). */
  above?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

export default function FilteredProducts({ filters, above, style }: Props) {
  const styles = useStyles();
  const [viewMode, setViewMode] = useSessionViewMode();
  const openFilterSheet = useFilterSheet();
  return (
    <View style={style}>
      {above ? <View style={styles.above}>{above}</View> : null}
      <FilterRow filters={filters} onOpenFilter={() => openFilterSheet(filters)} />
      <ResultBar
        count={filters.shown.length}
        options={sortOptions(filters.options.screen, filters.options.ownList)}
        sort={filters.sort}
        onSort={filters.setSort}
        viewMode={viewMode}
        onViewMode={setViewMode}
        style={styles.resultBar}
      />
      {filters.shown.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyText}>
            <Text style={styles.emptyTitle}>Inga produkter matchar</Text>
            <Text style={styles.emptyHint}>Prova att ta bort något filter.</Text>
          </View>
          <Button variant="secondary" onPress={filters.clear}>
            Rensa filter
          </Button>
        </View>
      ) : (
        <View style={styles.grid}>
          <ProductListView
            products={filters.shown}
            viewMode={viewMode}
            priceFor={(p) => cardPriceFor(p, filters.state, filters.offers)}
          />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  above: {
    marginBottom: filterList.dialogToRow,
  },
  resultBar: {
    marginTop: filterList.rowToResult,
  },
  grid: {
    marginTop: filterList.resultToGrid,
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
