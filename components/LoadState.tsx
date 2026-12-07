// Laddning och fel när katalogdata hämtas (brief 87). Lugna platshållare i
// kortens form (ingen spinner) och ett felläge med "Försök igen".
// Texterna går att byta här.
// Shimmer (brief 107): ett ljusare diagonalt band sveper över blocken, så att
// skärmen inte ser låst ut. En gemensam klocka på UI-tråden ger alla block samma
// fas, och bandet räknas i skärmkoordinater (varje block mäter sin plats), så att
// det ser ut som ett band över hela skärmen. Minska rörelse: blocken pulserar
// långsamt i opacitet i stället. Värden i `motion.shimmer`.
import { useEffect, useRef, type ComponentRef } from 'react';
import { Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Reanimated, {
  Easing,
  cancelAnimation,
  makeMutable,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { makeStyles, useTheme, withAlpha, typography, spacing, radius, editorialCard, motion } from '../theme';
import { useReduceMotion } from '../hooks/useReduceMotion';
import Button from './Button';

const SHIMMER = motion.shimmer;
const TAN = Math.tan((SHIMMER.angle * Math.PI) / 180);

/** En klocka (0 → 1) som går så länge minst ett block använder den. */
function createClock(start: (v: SharedValue<number>) => void) {
  const value = makeMutable(0);
  let users = 0;
  return {
    value,
    acquire() {
      users += 1;
      if (users === 1) start(value);
    },
    release() {
      users -= 1;
      if (users === 0) {
        cancelAnimation(value);
        value.value = 0;
      }
    },
  };
}

// Svepningen: 0 → 1 på `sweep` ms, paus, om igen.
const sweepClock = createClock((v) => {
  v.value = 0;
  v.value = withRepeat(
    withSequence(
      withTiming(1, { duration: SHIMMER.sweep, easing: Easing.inOut(Easing.quad) }),
      withTiming(1, { duration: SHIMMER.pause }),
      withTiming(0, { duration: 0 }),
    ),
    -1,
  );
});

// Minska rörelse: 0 → 1 → 0, långsamt.
const pulseClock = createClock((v) => {
  v.value = 0;
  v.value = withRepeat(withTiming(1, { duration: SHIMMER.pulse, easing: Easing.inOut(Easing.quad) }), -1, true);
});

// Klockornas värden för sig: en worklet får fånga ett delat värde, inte objektet runt det.
const sweep = sweepClock.value;
const pulse = pulseClock.value;

/** Ett block i skelettet: platshållarens yta med shimmer. */
function SkeletonBlock({ style }: { style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const ref = useRef<ComponentRef<typeof View>>(null);
  // Blockets plats i fönstret och dess höjd.
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const h = useSharedValue(0);
  const clock = reduceMotion ? pulseClock : sweepClock;

  useEffect(() => {
    clock.acquire();
    return () => clock.release();
  }, [clock]);

  const onLayout = () => {
    ref.current?.measureInWindow((wx, wy, _w, wh) => {
      x.value = wx;
      y.value = wy;
      h.value = wh;
    });
  };

  const pulseStyle = useAnimatedStyle(() =>
    reduceMotion ? { opacity: 1 - (1 - SHIMMER.pulseMinOpacity) * pulse.value } : { opacity: 1 },
  );

  const bandStyle = useAnimatedStyle(() => {
    // Bandets mitt i fönstret vid fönstrets topp: från vänster om skärmen till
    // höger om den, med lutningens extra väg så att även nederkanten passeras.
    const from = -SHIMMER.band;
    const to = screenW + screenH * TAN + SHIMMER.band;
    const atTop = from + (to - from) * sweep.value;
    // Medurs lutning: bandet ligger längre till vänster ju längre ned.
    const centerY = y.value + h.value / 2;
    const center = atTop - centerY * TAN - x.value;
    return {
      height: h.value + SHIMMER.band,
      transform: [{ translateX: center - SHIMMER.band / 2 }, { rotate: `${SHIMMER.angle}deg` }],
    };
  });

  const highlight = colors.placeholderShimmer;
  return (
    <Reanimated.View ref={ref} onLayout={onLayout} style={[styles.block, style, pulseStyle]}>
      {reduceMotion ? null : (
        <Reanimated.View style={[styles.band, bandStyle]} pointerEvents="none">
          <LinearGradient
            colors={[withRgbaAlpha(highlight, 0), highlight, withRgbaAlpha(highlight, 0)]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.fill}
          />
        </Reanimated.View>
      )}
    </Reanimated.View>
  );
}

/** Samma färg helt genomskinlig (för gradientens kanter), för både #RRGGBB och rgba(). */
function withRgbaAlpha(color: string, alpha: number): string {
  if (color.startsWith('#')) return withAlpha(color, alpha);
  return color.replace(/rgba?\(([^,]+),([^,]+),([^,)]+)(?:,[^)]+)?\)/, `rgba($1,$2,$3,${alpha})`);
}

export const LOAD_ERROR_TITLE = 'Det gick inte att hämta innehållet';
export const LOAD_ERROR_HINT = 'Kontrollera uppkopplingen och försök igen.';

/** Felläge: kort text och en knapp som hämtar om. */
export function LoadError({ onRetry, style }: { onRetry: () => void; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.error, style]} accessibilityLiveRegion="polite">
      <View style={styles.errorText}>
        <Text style={styles.errorTitle}>{LOAD_ERROR_TITLE}</Text>
        <Text style={styles.errorHint}>{LOAD_ERROR_HINT}</Text>
      </View>
      <Button variant="secondary" onPress={onRetry}>
        Försök igen
      </Button>
    </View>
  );
}

/** Platshållare i produktkortens form: två kolumner med bildyta och textrader. */
export function ProductGridPlaceholder({ count = 4, style }: { count?: number; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const cardWidth = (width - spacing.screenMargin * 2 - spacing.gutter) / 2;
  return (
    <View style={[styles.grid, style]} accessibilityLabel="Laddar" accessible>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: cardWidth, gap: spacing.sm }}>
          <SkeletonBlock style={{ height: cardWidth * 1.25, borderRadius: radius.card }} />
          <SkeletonBlock style={[styles.line, { width: cardWidth * 0.5 }]} />
          <SkeletonBlock style={[styles.line, { width: cardWidth * 0.8 }]} />
        </View>
      ))}
    </View>
  );
}

/**
 * Platshållare för en hylla på Hem medan dess data hämtas (brief 96): rubrikrad
 * och en rad kort i hyllans kortstorlek, med samma block som övriga skelett.
 * Varje hylla laddar för sig, så ingen väntar på en gemensam hämtning.
 */
export function ShelfPlaceholder({
  card = editorialCard.portraitSmall,
  count = 3,
  round = false,
  title = true,
  gap = spacing.gutter,
  cardRadius = radius.card,
  style,
}: {
  card?: { width: number; height: number };
  count?: number;
  /** Runda kort (cirklarna i "Fler i din stil"). */
  round?: boolean;
  /** Rubrikraden (utan: bara korten, t.ex. Kategorivyns kortrad, brief 108). */
  title?: boolean;
  /** Avstånd mellan korten. */
  gap?: number;
  /** Kortens radie. */
  cardRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.shelf, style]} accessibilityLabel="Laddar" accessible>
      {title ? <SkeletonBlock style={[styles.titleLine, styles.shelfTitle]} /> : null}
      <View style={[styles.shelfRow, { gap }]}>
        {Array.from({ length: count }, (_, i) => (
          <SkeletonBlock key={i} style={{ width: card.width, height: card.height, borderRadius: round ? radius.full : cardRadius }} />
        ))}
      </View>
    </View>
  );
}

/** Platshållare för en hel skärm: en bildyta överst och några textrader. */
export function ScreenPlaceholder({ style }: { style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  return (
    <View style={style} accessibilityLabel="Laddar" accessible>
      <SkeletonBlock style={{ width, height: width }} />
      <View style={styles.lines}>
        <SkeletonBlock style={[styles.line, { width: width * 0.3 }]} />
        <SkeletonBlock style={[styles.titleLine, { width: width * 0.7 }]} />
        <SkeletonBlock style={[styles.line, { width: width * 0.4 }]} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  error: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxl,
  },
  errorText: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorTitle: {
    ...typography.title2,
    color: t.colors.textPrimary,
    textAlign: 'center',
  },
  errorHint: {
    ...typography.body,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.gutter,
    paddingHorizontal: spacing.screenMargin,
  },
  block: {
    backgroundColor: t.colors.placeholder,
    overflow: 'hidden',
  },
  band: {
    position: 'absolute',
    left: 0,
    top: -SHIMMER.band / 2,
    width: SHIMMER.band,
  },
  fill: {
    flex: 1,
  },
  shelf: {
    marginTop: spacing.xxl,
    gap: spacing.md,
    overflow: 'hidden',
  },
  shelfTitle: {
    width: editorialCard.portraitSmall.width,
    marginHorizontal: spacing.screenMargin,
  },
  shelfRow: {
    flexDirection: 'row',
    gap: spacing.gutter,
    paddingHorizontal: spacing.screenMargin,
  },
  line: {
    height: typography.label.lineHeight,
    borderRadius: radius.control,
  },
  titleLine: {
    height: typography.title2.lineHeight,
    borderRadius: radius.control,
  },
  lines: {
    gap: spacing.sm,
    padding: spacing.screenMargin,
  },
}));
