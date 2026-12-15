// Allt man följer av en typ (brief 127), från "Visa alla" i Sparat → Följer:
// samma rader, senast följd först.
import { Text, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing } from '../../theme';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../../components/ScreenTop';
import ScreenHeader from '../../components/ScreenHeader';
import { LoadError, ProductGridPlaceholder } from '../../components/LoadState';
import { FollowingRows } from '../../components/saved/FollowingList';
import { useFollowing } from '../../hooks/useFollowing';
import { FOLLOW_TYPES } from '../../lib/following';

export default function FollowingScreen() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  const { data, isError, refetch } = useFollowing();
  const section = FOLLOW_TYPES.find((t) => t.type === type) ?? FOLLOW_TYPES[0];

  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84). */}
      <Reanimated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT, paddingBottom: insets.bottom + spacing.xxl }}
      >
        <ScreenHeader title={section.listTitle} />
        <View style={styles.rows}>
          {!data ? (
            isError ? (
              <LoadError onRetry={refetch} />
            ) : (
              <ProductGridPlaceholder />
            )
          ) : data.byType[section.type].length === 0 ? (
            <Text style={styles.empty}>Det du följer samlas här.</Text>
          ) : (
            <FollowingRows type={section.type} data={data} />
          )}
        </View>
      </Reanimated.ScrollView>
      <ScreenTop title={section.listTitle} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  rows: {
    paddingTop: spacing.lg,
  },
  empty: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
}));
