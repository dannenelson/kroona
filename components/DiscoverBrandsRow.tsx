import { useMemo } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { spacing } from '../theme';
import { useCollections, useRetailers } from '../lib/db/hooks';
import { useStyleBrands } from '../lib/db/home';
import { ShelfPlaceholder } from './LoadState';
import { useFollowedCollections } from '../context/FollowedCollectionsContext';
import SectionTitle from './SectionTitle';
import ProfileCard, { PROFILE_CARD_SIZE } from './ProfileCard';

const TITLE = 'Fler varumärken i din stil';

// Kurerad cap, inte en hård databasgräns. Med alla 4 default-följda
// samlingar finns upp till 16 kandidatvarumärken totalt (11 för
// Skandinavisk stil + 5 för Urban stil). 6 valdes för att raden ska kännas
// kurerad snarare än en fullständig lista.
const MAX_TILES = 6;

export type BrandTile = { brand: string; count: number };

/**
 * Varumärken i användarens stil som användaren inte redan följer, flest
 * matchande produkter först. Används också av "Fler i din stil" på Hem (brief 43).
 */
export function useDiscoverBrandTiles(): { tiles: BrandTile[]; loading: boolean } {
  const { followedCollectionIds } = useFollowedCollections();
  const collectionsQuery = useCollections();
  const COLLECTIONS = useMemo(() => collectionsQuery.data?.collections ?? [], [collectionsQuery.data]);
  const followedStyleValues = useMemo(
    () =>
      COLLECTIONS.filter((c) => c.filter.type === 'style' && followedCollectionIds.includes(c.id)).map(
        (c) => (c.filter as { type: 'style'; value: string }).value,
      ),
    [COLLECTIONS, followedCollectionIds],
  );
  const followedBrandValues = useMemo(
    () =>
      COLLECTIONS.filter((c) => c.filter.type === 'brand' && followedCollectionIds.includes(c.id)).map(
        (c) => (c.filter as { type: 'brand'; value: string }).value,
      ),
    [COLLECTIONS, followedCollectionIds],
  );
  // Antal per varumärke räknas i databasen (brief 96), flest först.
  const query = useStyleBrands(followedStyleValues, followedBrandValues, MAX_TILES);
  const tiles = followedStyleValues.length === 0 ? [] : (query.data ?? []);
  return { tiles, loading: collectionsQuery.isPending || (followedStyleValues.length > 0 && query.isPending) };
}

export default function DiscoverBrandsRow() {
  const { tiles, loading } = useDiscoverBrandTiles();
  const RETAILERS = useRetailers().data ?? [];

  if (loading) return <ShelfPlaceholder card={{ width: PROFILE_CARD_SIZE, height: PROFILE_CARD_SIZE }} round count={4} />;
  if (tiles.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionTitle title={TITLE} style={styles.title} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {tiles.map((tile) => (
          // Tryck öppnar varumärkets Partnerdetalj (brief 29).
          <ProfileCard
            key={tile.brand}
            name={tile.brand}
            initial={tile.brand[0].toUpperCase()}
            partnerId={RETAILERS.find((r) => r.retailerType === 'brand' && r.brandName === tile.brand)?.id}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xxl,
  },
  title: {
    paddingHorizontal: spacing.screenMargin,
  },
  scroll: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.lg,
  },
});
