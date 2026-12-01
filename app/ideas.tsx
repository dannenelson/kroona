// Idéer (brief 54): alla idékort i en kolumn, fulla bredden. Tryck öppnar
// Sökresultat. Nås via "Visa fler" på Idéer för dig (Hitta).
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, spacing } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../components/ScreenTop';
import Reanimated from 'react-native-reanimated';
import IdeaCard from '../components/IdeaCard';
import { IDEAS } from '../data/ideas';

export default function IdeasScreen() {
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84, som Produktdetalj). */}
      <Reanimated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT, paddingBottom: insets.bottom + spacing.xxl }}
      >
        <ScreenHeader title="Idéer för dig" />
        <View style={styles.list}>
          {IDEAS.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} width={width - spacing.screenMargin * 2} />
          ))}
        </View>
      </Reanimated.ScrollView>
      <ScreenTop title={'Idéer för dig'} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  list: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.md,
  },
}));
