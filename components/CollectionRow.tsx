import { View, ScrollView, StyleSheet } from 'react-native';
import PartnerCard from './PartnerCard';
import SectionTitle from './SectionTitle';
import { spacing } from '../theme';
import { getRetailerIdForBrandCollection } from '../lib/collections';
import { useCollections, useRetailers } from '../lib/db/hooks';
import { useCollectionSummaries } from '../lib/db/home';
import { ShelfPlaceholder } from './LoadState';

// Tryck på ett kort öppnar Samlingsdetalj (teman, brief 28) eller
// Partnerdetalj (varumärken, brief 29).
export default function CollectionsRow() {
  // Sortera på flest nytillkomna (Nyhet) produkter först: den bästa
  // tillgängliga proxyn för "senast påfylld samling". Antal och nyheter per
  // samling från databasen (collection_summaries, brief 96).
  const collectionsQuery = useCollections();
  const retailers = useRetailers().data ?? [];
  const summaries = useCollectionSummaries();
  if (collectionsQuery.isPending || summaries.isPending) return <ShelfPlaceholder />;
  if (!collectionsQuery.data || !summaries.data) return null;
  const summary = summaries.data;
  const newCount = (id: string) => summary.get(id)?.newCount ?? 0;
  const sortedCollections = [...collectionsQuery.data.collections].sort((a, b) => newCount(b.id) - newCount(a.id));

  return (
    <View style={styles.section}>
      <SectionTitle title="Du följer" style={styles.title} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {sortedCollections.map((collection) => (
          <PartnerCard
            key={collection.id}
            id={collection.id}
            name={collection.name}
            tag={collection.tag}
            imageUrl={collection.imageUrl}
            itemCount={summary.get(collection.id)?.count ?? 0}
            variant={collection.filter.type === 'brand' ? 'brand' : 'style'}
            partnerId={getRetailerIdForBrandCollection(collection, retailers)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xl,
  },
  title: {
    paddingHorizontal: spacing.screenMargin,
  },
  scroll: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.gutter,
  },
});
