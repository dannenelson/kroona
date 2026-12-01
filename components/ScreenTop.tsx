// Toppen på skärmar under flikarna (brief 84): samma mönster som Produktdetalj
// (app/product/[id].tsx). Kantblur överst (EdgeFade `clear` med statusTint,
// samma höjder), fast tillbaka-knapp (TopBar, glas) och eventuella knappar till
// höger. Allt innehåll skrollar bakom, även den stora rubriken; när den har
// passerat under toppen tonar en liten rubrik in centrerad mellan knapparna
// (samma stil, tröskel och toning som Produktdetaljs titel).
import { View } from 'react-native';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing, touchTarget, edgeBlur, screenHeader } from '../theme';
import EdgeFade from './EdgeFade';
import TopBar from './TopBar';

/** Toppbarens höjd (44 + 2 × 8), som på Produktdetalj. Innehållet börjar under den. */
export const TOP_BAR_HEIGHT = touchTarget + spacing.sm * 2;

/** Tröskeln för en ScreenHeader-rubrik överst i innehållet: när den har passerat under toppen. */
export const SCREEN_TITLE_THRESHOLD = screenHeader.titleTop + typography.screenTitle.lineHeight;

/** Skrollpositionen på UI-tråden, som Produktdetalj. Ge `onScroll` till en Reanimated.ScrollView. */
export function useScrollTitle() {
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  return { scrollY, onScroll };
}

type Props = {
  /** Den lilla rubriken som tonar in. */
  title: string;
  scrollY: SharedValue<number>;
  /** Skrollpositionen där den stora rubriken har passerat under toppen. */
  threshold?: number;
  right?: Parameters<typeof TopBar>[0]['right'];
};

export default function ScreenTop({ title, scrollY, threshold = SCREEN_TITLE_THRESHOLD, right }: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const fade = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [threshold - spacing.xl, threshold], [0, 1], Extrapolation.CLAMP),
  }));
  return (
    <>
      <EdgeFade
        variant="clear"
        statusTint
        position="top"
        height={insets.top + TOP_BAR_HEIGHT + spacing.lg}
        blurHeight={insets.top + edgeBlur.topExtra}
      />
      <View style={[styles.topChrome, { paddingTop: insets.top }]} pointerEvents="box-none">
        <Reanimated.Text numberOfLines={1} style={[styles.topTitle, { top: insets.top }, fade]}>
          {title}
        </Reanimated.Text>
        <TopBar
          tone="photo"
          left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: () => router.back() }}
          right={right}
        />
      </View>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  topChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  // Samma som Produktdetaljens titel.
  topTitle: {
    position: 'absolute',
    left: touchTarget + spacing.screenMargin + spacing.sm,
    right: touchTarget + spacing.screenMargin + spacing.sm,
    ...typography.body,
    fontFamily: typography.headline.fontFamily,
    lineHeight: TOP_BAR_HEIGHT,
    textAlign: 'center',
    color: t.colors.textPrimary,
  },
}));
