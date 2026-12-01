// Antalsmärke (brief 77, designsystem.md §26): cirkel 18 som växer till pill
// vid två siffror, `micro` 600, yta `bg` och siffra `textPrimary` (inverterad
// mot den valda pillen). Poppar när antalet ökar; Minska rörelse: ingen pop.
import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { makeStyles, typography, fonts, filterList, motion } from '../theme';
import { useReduceMotion } from '../hooks/useReduceMotion';

export default function CountBadge({ count }: { count: number }) {
  const styles = useStyles();
  const reduceMotion = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const previous = useRef(count);

  useEffect(() => {
    const grew = count > previous.current;
    previous.current = count;
    if (!grew || reduceMotion) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: motion.popScale, duration: motion.popIn, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, ...motion.popSpring, useNativeDriver: true }),
    ]).start();
  }, [count, reduceMotion, scale]);

  return (
    <Animated.View style={[styles.badge, { transform: [{ scale }] }]} importantForAccessibility="no-hide-descendants">
      <Animated.Text style={styles.text}>{count}</Animated.Text>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  badge: {
    minWidth: filterList.countBadge,
    height: filterList.countBadge,
    paddingHorizontal: filterList.countBadgePadding,
    borderRadius: filterList.countBadge / 2,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    ...typography.micro,
    fontFamily: fonts.ui600,
    color: t.colors.textPrimary,
  },
}));
