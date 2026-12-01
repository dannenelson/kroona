// Alla områden (brief 54): samma områdeskort som på Hitta i 2-kolumnsgrid,
// alla områden. Nås via "Visa fler" på Områden (Hem) och Områden och stilar (Hitta).
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, spacing } from '../theme';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../components/ScreenTop';
import Reanimated from 'react-native-reanimated';
import ScreenHeader from '../components/ScreenHeader';
import AreaGrid from '../components/AreaGrid';

export default function AreasScreen() {
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84, som Produktdetalj). */}
      <Reanimated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT, paddingBottom: insets.bottom + spacing.xxl }}
      >
        <ScreenHeader title="Områden och stilar" />
        <View style={styles.grid}>
          <AreaGrid />
        </View>
      </Reanimated.ScrollView>
      <ScreenTop title={'Områden och stilar'} scrollY={scrollY} />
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
  },
}));
