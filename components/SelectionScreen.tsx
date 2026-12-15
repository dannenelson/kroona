// Listvy för ett urval i listmotorn med stor rubrik, filter, sortering och
// sticky tillbaka: "Mer som <namn>" (brief 127) och "Liknande <namn>" (brief 131).
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing } from '../theme';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from './ScreenTop';
import ScreenHeader from './ScreenHeader';
import FilteredProducts from './FilteredProducts';
import { LoadError, ProductGridPlaceholder } from './LoadState';
import { useListFilters } from '../hooks/useProductFilters';
import type { ListSelection } from '../lib/db/list';

const NOTHING: ListSelection = { like_products: [] };

type Props = {
  title: string;
  /** Saknas medan urvalet hämtas: platshållaren visas. */
  selection: ListSelection | undefined;
  /** Texten när urvalet är tomt utan filter. */
  emptyText: string;
  /** Urvalet gick inte att hämta: felläge med Försök igen. */
  onRetry?: () => void;
};

export default function SelectionScreen({ title, selection, emptyText, onRetry }: Props) {
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  const filters = useListFilters(selection ?? NOTHING, { screen: 'collection' }, !!selection);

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
          onRetry ? (
            <LoadError onRetry={onRetry} />
          ) : !selection ? (
            <ProductGridPlaceholder style={styles.loading} />
          ) : filters.baseTotal === 0 ? (
            <Text style={styles.empty}>{emptyText}</Text>
          ) : undefined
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
