// Alla områden (brief 54): samma områdeskort som på Hitta i 2-kolumnsgrid,
// alla områden. Nås via "Visa fler" på Områden (Hem) och Områden och stilar (Hitta).
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, spacing } from '../theme';
import FixedTop, { useFixedTop } from '../components/FixedTop';
import ScreenHeader from '../components/ScreenHeader';
import AreaGrid from '../components/AreaGrid';

export default function AreasScreen() {
  const insets = useSafeAreaInsets();
  // Fast tillbaka och rubrik (brief 83).
  const top = useFixedTop();
  const styles = useStyles();
  return (
    <View style={styles.container}>
      {/* Innehållet skrollar in bakom den fasta toppen (brief 83). */}
      <ScrollView contentContainerStyle={{ paddingTop: top.height, paddingBottom: insets.bottom + spacing.xxl }}>
        <View style={styles.grid}>
          <AreaGrid />
        </View>
      </ScrollView>
      <FixedTop onHeight={top.setHeight}>
        <ScreenHeader title="Områden och stilar" />
      </FixedTop>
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
