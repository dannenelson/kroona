// Alla kategorier (brief 54, rutnät sedan uppföljningen av brief 66): alla
// kategorier i ett rutnät med 3 kolumner, i bokstavsordning (svensk sortering:
// Å, Ä, Ö sist). Korten är som kategorikorten på Hitta (samma bildformat och
// titelstil, bredden delad på tre inom skärmmarginalen). Nås via "Visa fler"
// på Kategorier (Hitta).
import { View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, spacing, radius, findCards } from '../theme';
import { useCategoryCardList } from '../lib/db/hooks';
import { LoadError } from '../components/LoadState';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../components/ScreenTop';
import Reanimated from 'react-native-reanimated';
import ScreenHeader from '../components/ScreenHeader';
import EditorialCard from '../components/EditorialCard';

const COLUMNS = 3;

export default function CategoriesScreen() {
  // Kategorikorten från Supabase (brief 87), i bokstavsordning.
  const cardsQuery = useCategoryCardList();
  const SORTED = [...(cardsQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  // Samma bildformat som på Hitta (findCards.category), bredden delad på tre.
  const cardWidth = (width - spacing.screenMargin * 2 - spacing.gutter * (COLUMNS - 1)) / COLUMNS;
  const cardHeight = (cardWidth * findCards.category.height) / findCards.category.width;
  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84, som Produktdetalj). */}
      <Reanimated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT, paddingBottom: insets.bottom + spacing.xxl }}
      >
        <ScreenHeader title="Kategorier" />
        <View style={styles.grid}>
          {cardsQuery.isError && !cardsQuery.data ? <LoadError onRetry={() => cardsQuery.refetch()} /> : null}
          {SORTED.map((c) => (
            <EditorialCard
              key={c.id}
              variant="portraitSmall"
              size={{ width: cardWidth, height: cardHeight, radius: radius.editorialSmall }}
              title={c.name}
              imageUrl={c.image}
              onPress={() => router.push({ pathname: '/category/[id]', params: { id: c.id } })}
            />
          ))}
        </View>
      </Reanimated.ScrollView>
      <ScreenTop title={'Kategorier'} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  grid: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.gutter,
  },
}));
