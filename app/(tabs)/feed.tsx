// Följer (brief 59): ett Pinterest-flöde där det man följer och inspiration
// baserad på det blandas jämnt, i ny slumpad ordning när fliken öppnas och vid
// pull-to-refresh. Två vyer (masonry och en kolumn), pillar som filtrerar på
// riktigt (lib/productFilters.ts) och ett tomläge med områden när man inte
// följer något. Ingen text förklarar varför en produkt visas.
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, typography, spacing, touchTarget } from '../../theme';
import { tabBarSpace } from '../../components/CustomTabBar';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import ProductListView from '../../components/ProductListView';
import TabHeader from '../../components/TabHeader';
import { LoadError, ProductGridPlaceholder } from '../../components/LoadState';
import { useCatalog } from '../../lib/db/hooks';
import EdgeFade from '../../components/EdgeFade';
import FilterPills from '../../components/FilterPills';
import SegmentedIcons from '../../components/SegmentedIcons';
import AreaGrid from '../../components/AreaGrid';
import Button from '../../components/Button';
import { VIEW_MODES, useSessionViewMode } from '../../hooks/useSessionViewMode';
import { filterOptionsWithAreas, filterProducts } from '../../lib/productFilters';
import { buildFollowFeed, followsAnything, getFollowedAreas, newFeedSeed } from '../../lib/followFeed';

export default function FeedScreen() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { followedCollectionIds } = useFollowedCollections();
  const { followedPeopleIds } = useFollowedPeople();

  // Vyvalet hålls under sessionen och delas med produktlistorna (brief 77).
  const [viewMode, setViewMode] = useSessionViewMode();
  // Ny blandning när fliken öppnas från ingenting (montering) och vid pull-to-refresh.
  const [seed, setSeed] = useState(newFeedSeed);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState('Alla');

  const follow = useMemo(
    () => ({ followedKeys: followedCollectionIds, followedPeopleIds }),
    [followedCollectionIds, followedPeopleIds],
  );
  // Katalogen från Supabase (brief 87): flödet blandar det följda med inspiration ur hela katalogen.
  const catalogQuery = useCatalog();
  const catalog = catalogQuery.data;
  const options = useMemo(
    () => filterOptionsWithAreas(getFollowedAreas(followedCollectionIds, catalog?.areas ?? [])),
    [followedCollectionIds, catalog],
  );
  // Slutar man följa området som är valt går pillen tillbaka till Alla.
  const option = options.find((o) => o.label === selected) ?? options[0];
  const feed = useMemo(() => (catalog ? buildFollowFeed(follow, seed, catalog) : []), [follow, seed, catalog]);
  const shown = useMemo(
    () => (catalog ? filterProducts(feed, option.filter, catalog.areas, catalog.offers) : []),
    [feed, option, catalog],
  );

  // Pull-to-refresh: hämtar katalogen på nytt (t.ex. ändrade priser) och blandar om.
  const refresh = async () => {
    setRefreshing(true);
    await catalogQuery.refetch();
    setSeed(newFeedSeed());
    setRefreshing(false);
  };

  const empty = !followsAnything(follow);

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: tabBarSpace(insets.bottom) }}
        refreshControl={
          empty ? undefined : (
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.textSecondary} />
          )
        }
      >
        {/* Rubrikraden på samma plats som de andra flikarna (brief 83). */}
        <TabHeader
          title="Följer"
          right={empty ? null : <SegmentedIcons items={VIEW_MODES} selected={viewMode} onSelect={setViewMode} />}
          style={styles.header}
        />

        {empty ? (
          <EmptyFollow onAllAreas={() => router.push('/areas')} />
        ) : catalogQuery.isLoading ? (
          <ProductGridPlaceholder />
        ) : catalogQuery.isError && !catalog ? (
          <LoadError onRetry={() => catalogQuery.refetch()} />
        ) : (
          <>
            <FilterPills
              items={options.map((o) => o.label)}
              selected={option.label}
              onSelect={setSelected}
              style={styles.pills}
            />
            {shown.length === 0 ? (
              <Text style={styles.noHits}>Inget här just nu.</Text>
            ) : (
              <ProductListView products={shown} viewMode={viewMode} />
            )}
          </>
        )}
      </ScrollView>
      {/* Mjuk kant mot statusfältet (brief 82). */}
      <EdgeFade position="top" />
    </View>
  );
}

/** Tomläget: följer inget. Fyra områdeskort och "Se alla områden". */
function EmptyFollow({ onAllAreas }: { onAllAreas: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <View style={styles.emptyText}>
        <Text style={styles.emptyTitle}>Följ något som du gillar</Text>
        <Text style={styles.emptyHint}>Här fylls det på med det du följer och sådant som liknar det.</Text>
      </View>
      <AreaGrid limit={4} />
      <Button onPress={onAllAreas} style={styles.emptyButton}>
        Se alla områden
      </Button>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  // Samma rad som Sparats rubrik (titel vänster, kontroll höger, 44 hög).
  header: {
    marginBottom: spacing.md,
  },
  title: {
    ...typography.title1,
    color: t.colors.textPrimary,
  },
  pills: {
    flexGrow: 0,
    marginBottom: spacing.lg,
  },
  noHits: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xl,
  },
  empty: {
    gap: spacing.xl,
    paddingTop: spacing.sm,
  },
  emptyText: {
    gap: spacing.sm,
    paddingHorizontal: spacing.screenMargin,
  },
  emptyTitle: {
    ...typography.title2,
    color: t.colors.textPrimary,
  },
  emptyHint: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  emptyButton: {
    alignSelf: 'center',
  },
}));
