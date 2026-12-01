// Skriver-indikatorn i dialogen (brief 81, iMessage-mönstret): tre punkter som
// hoppar i tur och ordning (cykel ca 1 s, förskjutning en tredjedel per punkt,
// ca 4 px, mjuk easing) på UI-tråden. Minska rörelse: punkterna pulserar i
// opacitet i stället. Raden är en textrad hög, så att bubblan har samma höjd.
import { useEffect } from 'react';
import { View } from 'react-native';
import Reanimated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { makeStyles, typography, typingDots } from '../theme';
import { useReduceMotion } from '../hooks/useReduceMotion';

export default function TypingDots() {
  const styles = useStyles();
  return (
    <View style={styles.row} accessible accessibilityLabel="Svarar" accessibilityLiveRegion="polite">
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} />
      ))}
    </View>
  );
}

function Dot({ index }: { index: number }) {
  const styles = useStyles();
  const reduceMotion = useReduceMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    const half = typingDots.cycle / 4;
    const ease = Easing.inOut(Easing.quad);
    t.value = 0;
    t.value = withDelay(
      (typingDots.cycle / 3) * index,
      withRepeat(
        withSequence(
          withTiming(1, { duration: half, easing: ease }),
          withTiming(0, { duration: half, easing: ease }),
          withTiming(0, { duration: typingDots.cycle - half * 2 }),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(t);
  }, [index, t]);

  const style = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: typingDots.dimOpacity + (1 - typingDots.dimOpacity) * t.value }
      : { transform: [{ translateY: -typingDots.jump * t.value }] },
  );

  return <Reanimated.View style={[styles.dot, style]} />;
}

const useStyles = makeStyles((t) => ({
  row: {
    height: typography.body.lineHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: typingDots.gap,
  },
  dot: {
    width: typingDots.size,
    height: typingDots.size,
    borderRadius: typingDots.size / 2,
    backgroundColor: t.colors.textSecondary,
  },
}));
