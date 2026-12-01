import { View, ScrollView, StyleSheet } from 'react-native';
import PartnerCard from './PartnerCard';
import SectionTitle from './SectionTitle';
import { spacing } from '../theme';
import { getCollectionProducts, getCollectionNewCount, getRetailerIdForBrandCollection } from '../lib/collections';
import { useCatalog } from '../lib/db/hooks';

// Tryck på ett kort öppnar Samlingsdetalj (teman, brief 28) eller
// Partnerdetalj (varumärken, brief 29).
export default function CollectionsRow() {
  // Sortera på flest nytillkomna (isNew) produkter först — se
  // getCollectionNewCount i data/collections.ts för varför det är den bästa
  // tillgängliga proxyn för "senast påfylld samling". Spreadar till en ny
  // array; COLLECTIONS självt muteras aldrig.
  const catalog = useCatalog().data;
  if (!catalog) return null;
  const sortedCollections = [...catalog.collections].sort(
    (a, b) => getCollectionNewCount(b, catalog.products) - getCollectionNewCount(a, catalog.products)
  );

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
            itemCount={getCollectionProducts(collection, catalog.products).length}
            variant={collection.filter.type === 'brand' ? 'brand' : 'style'}
            partnerId={getRetailerIdForBrandCollection(collection, catalog.retailers)}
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
