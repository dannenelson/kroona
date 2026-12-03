import { useMemo } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import MixCard from './MixCard';
import SectionTitle from './SectionTitle';
import { spacing, editorialCard } from '../theme';
import { useCollections, useProductsBySlugs } from '../lib/db/hooks';
import { useSignalSummaries, useTopSignals } from '../lib/db/home';
import { currentSlug } from '../data/productSlugs';
import { ShelfPlaceholder } from './LoadState';
import { useSavedProducts } from '../context/SavedProductsContext';
import { useFollowedCollections } from '../context/FollowedCollectionsContext';
import { type MixSignal, signalKey, getKnownSignals } from '../lib/personalizationSignals';

type Mix = {
  id: string;
  title: string;
  subtitle: string;
  images: string[];
};

// Statisk fallback-data — används ENDAST när den riktiga, personaliserade
// listan för en rad blir tom (t.ex. inget sparat/följt alls, eller — för
// rad 2 — allt i katalogen redan känt). Oförändrat innehåll/id:n.
// Bilderna anges som produkternas slugs och slås upp i katalogen (brief 87).
const MIXES: Mix[] = [
  {
    id: '1',
    title: 'Minimalistisk vardag',
    subtitle: '24 produkter',
    images: [
      '1',
      '13',
      '11',
      '5',
    ],
  },
  {
    id: '2',
    title: 'Höstens lager',
    subtitle: '18 produkter',
    images: [
      '15',
      '9',
      '4',
      '1',
    ],
  },
  {
    id: '3',
    title: 'Skandinavisk stil',
    subtitle: '31 produkter',
    images: [
      '5',
      '6',
      '2',
      '13',
    ],
  },
];

const MIXES_WEEKLY: Mix[] = [
  {
    id: '4',
    title: 'Lyxig finish',
    subtitle: '15 produkter',
    images: [
      '14',
      '3',
      '10',
      '15',
    ],
  },
  {
    id: '5',
    title: 'Sportig vardag',
    subtitle: '22 produkter',
    images: [
      '16',
      '7',
      '8',
      '6',
    ],
  },
  {
    id: '6',
    title: 'Vintage-fynd',
    subtitle: '9 produkter',
    images: [
      '12',
      '11',
      '15',
      '3',
    ],
  },
];

// Under den här gränsen har en signal (varumärke/stil) för få matchande
// produkter för att ge MixCard ett omslag — mixen hoppas då över. Omslaget
// är en 2 × 2-mosaik (brief 43); med 3 produkter blir det en stor och två små.
const MIN_PRODUCTS_FOR_MIX = 3;

/** Mixkortet för en signal: titel, antal och de fyra första bilderna (antal och bilder från databasen, brief 96). */
function mixFromSignal(signal: MixSignal, count: number, images: string[]): Mix {
  return {
    id: signalKey(signal),
    title: signal.type === 'style' ? `${signal.value} stil` : signal.value,
    subtitle: `${count} produkter`,
    images: images.slice(0, 4),
  };
}

function MixSection({
  title,
  subtitle,
  mixes,
}: {
  title: string;
  subtitle?: string;
  mixes: Mix[];
}) {
  return (
    <View style={styles.section}>
      <SectionTitle title={title} subheader={subtitle} style={styles.title} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {mixes.map((mix) => (
          <MixCard key={mix.id} {...mix} />
        ))}
      </ScrollView>
    </View>
  );
}

type Props = {
  /** Visa även "Veckans mix" (Hem visar bara "Skapat för dig" sedan brief 43). */
  weekly?: boolean;
};

export default function MixRow({ weekly = true }: Props) {
  const { savedProducts } = useSavedProducts();
  const { followedCollectionIds } = useFollowedCollections();
  const collectionsQuery = useCollections();
  const collections = useMemo(() => collectionsQuery.data?.collections ?? [], [collectionsQuery.data]);
  // Statiska mixar: slugs → produktbilder (saknade hoppas över). Gamla slugs leder vidare.
  const staticSlugs = useMemo(() => [...MIXES, ...MIXES_WEEKLY].flatMap((m) => m.images), []);
  const staticProducts = useProductsBySlugs(staticSlugs);
  const withImages = (mixes: Mix[]) =>
    mixes.map((m) => ({
      ...m,
      images: m.images.flatMap((id) => staticProducts.products.find((p) => p.id === currentSlug(id))?.imageUrl ?? []),
    }));

  const knownSignals = useMemo(
    () => getKnownSignals(followedCollectionIds, savedProducts, collections),
    [followedCollectionIds, savedProducts, collections]
  );
  // Antal och bilder per signal räknas i databasen (brief 96); signalerna är små och räknas här.
  const summaries = useSignalSummaries(knownSignals, 4);
  const top = useTopSignals(knownSignals, 4, MIN_PRODUCTS_FOR_MIX, weekly);

  // Rad 1 "Skapat för dig": en mix per känd signal (sparat/följt). Ingen
  // cap behövs — naturligt begränsad av antal följda samlingar + distinkta
  // sparade varumärken/stilar. Faller tillbaka till statisk MIXES om
  // användaren varken sparat eller följer något.
  const personalized = (knownSignals.length > 0 ? (summaries.data ?? []) : [])
    .filter((s) => s.count >= MIN_PRODUCTS_FOR_MIX)
    .map((s) => mixFromSignal(s, s.count, s.items.map((p) => p.imageUrl)));
  const row1Mixes = personalized.length > 0 ? personalized : withImages(MIXES);

  // Rad 2 "Veckans mix": hela katalogens varumärken/stilar minus redan
  // kända signaler, rankat på antal matchande produkter, topp 4. Faller
  // tillbaka till statisk MIXES_WEEKLY om upptäckt-listan blir tom.
  const discovered = (top.data ?? []).map((s) => mixFromSignal(s, s.count, s.images));
  const row2Mixes = discovered.length > 0 ? discovered : withImages(MIXES_WEEKLY);

  const loading =
    collectionsQuery.isPending ||
    (knownSignals.length > 0 && summaries.isPending) ||
    (weekly && top.isPending) ||
    (staticSlugs.length > 0 && staticProducts.isPending);
  if (loading) return <ShelfPlaceholder card={editorialCard.mix} />;
  return (
    <>
      <MixSection title="Skapat för dig" subtitle="Uppdateras varje vecka" mixes={row1Mixes} />
      {weekly ? <MixSection title="Veckans mix" mixes={row2Mixes} /> : null}
    </>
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
