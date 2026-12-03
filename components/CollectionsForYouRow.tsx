import { useId } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, editorialCard } from '../theme';
import { getCurator } from '../lib/collections';
import { useCollections, usePeople, useRetailers } from '../lib/db/hooks';
import { useCollectionSummaries } from '../lib/db/home';
import { ShelfPlaceholder } from './LoadState';
import type { Collection } from '../types/catalog';
import { logoFromUrl } from './RemoteLogo';
import { COLLECTION_BOUNDARY_GROUP } from './product/productTransition';
import SectionTitle from './SectionTitle';
import EditorialCard from './EditorialCard';

const countLabel = (n: number) => `${n} ${n === 1 ? 'produkt' : 'produkter'}`;

// Kroonas egna samlingar först, sedan varumärkenas kollektioner (brief 43).
// Varumärkenas filtersamlingar (t.ex. "J.Lindeberg") är varumärken, inte
// samlingar, och visas som cirklar i "Fler i din stil" i stället.
/** "Samlingar för dig" (brief 43): stora stående kort, öppnar Samlingsdetalj med zoom.
 *  Antalen från databasen (collection_summaries, brief 96). */
export default function CollectionsForYouRow() {
  const collectionsQuery = useCollections();
  const summaries = useCollectionSummaries();
  const retailers = useRetailers().data ?? [];
  const people = usePeople().data ?? [];
  if (collectionsQuery.isPending || summaries.isPending) return <ShelfPlaceholder card={editorialCard.portraitLarge} />;
  if (!collectionsQuery.data || !summaries.data) return null;
  const count = (c: Collection) => summaries.data.get(c.id)?.count ?? 0;
  const ITEMS: Collection[] = [
    ...collectionsQuery.data.collections.filter((c) => c.curator.kind === 'kroona'),
    ...collectionsQuery.data.retailerCollections,
  ].filter((c) => count(c) > 0);
  if (ITEMS.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Samlingar för dig" style={styles.title} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {ITEMS.map((c) => (
          <CollectionItem key={c.id} collection={c} curator={getCurator(c, { retailers, people }).name} count={count(c)} />
        ))}
      </ScrollView>
    </View>
  );
}

function CollectionItem({ collection, curator, count }: { collection: Collection; curator: string; count: number }) {
  const router = useRouter();
  const boundaryId = `${collection.id}_${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <EditorialCard
      variant="portraitLarge"
      title={collection.name}
      subtitle={`Av ${curator} · ${countLabel(count)}`}
      imageUrl={collection.imageUrl}
      logo={logoFromUrl(collection.logoUrl)}
      prominentTitle
      boundary={{ id: boundaryId, group: COLLECTION_BOUNDARY_GROUP }}
      onPress={() => router.push({ pathname: '/collection/[id]', params: { id: collection.id, b: boundaryId } })}
    />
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
    gap: spacing.gutter,
  },
});
