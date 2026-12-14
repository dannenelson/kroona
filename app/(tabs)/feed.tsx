// Följer (brief 59): ett Pinterest-flöde där det man följer och inspiration
// baserad på det blandas jämnt, i ny slumpad ordning när fliken öppnas och vid
// pull-to-refresh. Två vyer (masonry och en kolumn), pillar som filtrerar på
// riktigt och ett tomläge med områden när man inte följer något. Ingen text
// förklarar varför en produkt visas. Brief 96: flödet byggs i databasen
// (follow_feed) och hämtas sida för sida i den virtualiserade listan.
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, typography, spacing } from '../../theme';
import { tabBarSpace } from '../../components/CustomTabBar';
import { useScrollToTopOnTabPress } from '../../hooks/useScrollToTopOnTabPress';
import type { FlashListRef } from '@shopify/flash-list';
import type { CardItem } from '../../lib/db/list';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import ProductList from '../../components/ProductList';
import TabHeader from '../../components/TabHeader';
import { LoadError, ProductGridPlaceholder } from '../../components/LoadState';
import { useAreas } from '../../lib/db/hooks';
import { useFollowFeed, type FeedFilter } from '../../lib/db/home';
import EdgeFade from '../../components/EdgeFade';
import FilterPills from '../../components/FilterPills';
import SegmentedIcons from '../../components/SegmentedIcons';
import AreaGrid from '../../components/AreaGrid';
import Button from '../../components/Button';
import { VIEW_MODES, useSessionViewMode } from '../../hooks/useSessionViewMode';
import { filterOptionsWithAreas, type ProductFilter } from '../../lib/productFilters';
import { followsAnything, getFollowedAreas, newFeedSeed } from '../../lib/followFeed';

/** Pillen som filter i follow_feed. */
function feedFilter(filter: ProductFilter): FeedFilter {
  switch (filter.kind) {
    case 'category':
      return { kind: 'category', category: filter.category };
    case 'used':
      return { kind: 'used' };
    case 'area':
      return { kind: 'area', area: filter.areaId };
    default:
      return { kind: 'all' };
  }
}

export default function FeedScreen() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { followedCollectionIds } = useFollowedCollections();
  const { followedPeopleIds } = useFollowedPeople();

  const [viewMode, setViewMode] = useSessionViewMode();
  const [seed, setSeed] = useState(newFeedSeed);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState('Alla');
  // Tryck på Följer när Följer redan visas: listan till toppen (brief 126).
  const listRef = useRef<FlashListRef<CardItem>>(null);
  useScrollToTopOnTabPress(listRef);

  const follow = useMemo(
    () => ({ followedKeys: followedCollectionIds, followedPeopleIds }),
    [followedCollectionIds, followedPeopleIds],
  );
  const areas = useAreas().data;
  const options = useMemo(
    () => filterOptionsWithAreas(getFollowedAreas(followedCollectionIds, areas ?? [])),
    [followedCollectionIds, areas],
  );
  const option = options.find((o) => o.label === selected) ?? options[0];
  const empty = !followsAnything(follow);

  // Flödet sida för sida ur databasen (follow_feed, brief 96), i samma
  // blandning som förut för samma frö. Ingen gräns: fler laddas vid scroll.
  const params = useMemo(
    () => ({ keys: followedCollectionIds, people: followedPeopleIds, seed, filter: feedFilter(option.filter) }),
    [followedCollectionIds, followedPeopleIds, seed, option],
  );
  const feed = useFollowFeed(params, !empty);

  // Pull-to-refresh (som Pinterest): nytt frö, och flödet hämtas om från
  // databasen så att nyinlästa produkter kommer med i den nya blandningen.
  const refresh = () => {
    setRefreshing(true);
    setSeed(newFeedSeed());
  };
  useEffect(() => {
    if (refreshing && !feed.isPlaceholderData && !feed.isFetching) setRefreshing(false);
  }, [refreshing, feed.isPlaceholderData, feed.isFetching]);

  const header = (
    <View style={{ paddingTop: insets.top }}>
      {/* Rubrikraden på samma plats som de andra flikarna (brief 83). */}
      <TabHeader
        title="Följer"
        right={empty ? null : <SegmentedIcons items={VIEW_MODES} selected={viewMode} onSelect={setViewMode} />}
        style={styles.header}
      />
      {empty ? (
        <EmptyFollow onAllAreas={() => router.push('/areas')} />
      ) : (
        <FilterPills
          items={options.map((o) => o.label)}
          selected={option.label}
          onSelect={setSelected}
          style={styles.pills}
        />
      )}
    </View>
  );

  const listEmpty = empty ? null : feed.isPending ? (
    <ProductGridPlaceholder />
  ) : feed.isError && !feed.data ? (
    <LoadError onRetry={() => feed.refetch()} />
  ) : (
    <Text style={styles.noHits}>Inget här just nu.</Text>
  );

  return (
    <View style={styles.container}>
      <ProductList
        listRef={listRef}
        items={empty ? [] : (feed.items ?? [])}
        viewMode={viewMode}
        header={header}
        empty={listEmpty}
        // Pillbyte: föregående blandning tonas ned medan den nya hämtas (inte vid pull-to-refresh).
        refreshing={feed.isPlaceholderData && !refreshing}
        loadingMore={feed.isFetchingNextPage}
        fetchMore={feed.hasNextPage && !feed.isFetchingNextPage ? () => void feed.fetchNextPage() : undefined}
        contentBottom={tabBarSpace(insets.bottom)}
        refreshControl={
          empty ? undefined : <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.textSecondary} />
        }
      />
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
