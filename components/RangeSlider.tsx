// Reglage med två handtag (brief 77, designsystem.md §26): spår 4 i
// `surfaceRaised`, valt spann `textPrimary`, handtag 28 i `textPrimary` med
// skugga `glassButton`, träffyta 44, steg (t.ex. 100 kr) och selection-haptik
// per steg. Värdena ändras direkt, utan animation.
import { useRef, useState } from 'react';
import { PanResponder, View, type LayoutChangeEvent } from 'react-native';
import { makeStyles, useTheme, filterList, touchTarget, radius } from '../theme';
import { haptic } from '../utils/haptic';
import { useSheetDragLock } from './Sheet';

type Props = {
  min: number;
  max: number;
  step: number;
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  accessibilityLabel: string;
};

const THUMB = filterList.sliderThumb;

export default function RangeSlider({ min, max, step, low, high, onChange, accessibilityLabel }: Props) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  // I en sheet: draget på reglaget får inte starta stängningsgesten (brief 79).
  const dragLock = useSheetDragLock();
  const lockRef = useRef(dragLock);
  lockRef.current = dragLock;
  const setLocked = (locked: boolean) => {
    if (lockRef.current) lockRef.current.value = locked;
  };
  // Senaste värden i refs: PanResponder skapas en gång.
  const latest = useRef({ low, high, width, min, max, step, onChange });
  latest.current = { low, high, width, min, max, step, onChange };

  const usable = Math.max(width - THUMB, 1);
  const toX = (v: number) => ((v - min) / Math.max(max - min, 1)) * usable;

  const makeResponder = (which: 'low' | 'high') => {
    let start = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        start = latest.current[which];
        setLocked(true);
      },
      onPanResponderRelease: () => setLocked(false),
      onPanResponderTerminate: () => setLocked(false),
      onPanResponderMove: (_, g) => {
        const s = latest.current;
        const span = Math.max(s.max - s.min, 1);
        const raw = start + (g.dx / Math.max(s.width - THUMB, 1)) * span;
        let v = Math.round((raw - s.min) / s.step) * s.step + s.min;
        v = Math.min(Math.max(v, s.min), s.max);
        if (which === 'low') v = Math.min(v, s.high);
        else v = Math.max(v, s.low);
        if (v === s[which]) return;
        haptic.selection();
        if (which === 'low') s.onChange(v, s.high);
        else s.onChange(s.low, v);
      },
    });
  };
  const lowResponder = useRef(makeResponder('low')).current;
  const highResponder = useRef(makeResponder('high')).current;

  const adjust = (which: 'low' | 'high', dir: 1 | -1) => {
    if (which === 'low') onChange(Math.min(Math.max(low + dir * step, min), high), high);
    else onChange(low, Math.max(Math.min(high + dir * step, max), low));
  };

  const lowX = toX(low);
  const highX = toX(high);
  const thumb = (which: 'low' | 'high', x: number) => (
    <View
      {...(which === 'low' ? lowResponder : highResponder).panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${accessibilityLabel}, ${which === 'low' ? 'från' : 'till'}`}
      accessibilityValue={{ text: `${which === 'low' ? low : high} kronor` }}
      onAccessibilityAction={(e) => adjust(which, e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      style={[styles.hit, { left: x - (touchTarget - THUMB) / 2 }]}
    >
      <View style={styles.thumb} />
    </View>
  );

  return (
    <View style={styles.root} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.track} />
      <View style={[styles.range, { left: lowX + THUMB / 2, width: Math.max(highX - lowX, 0) }]} />
      {width > 0 ? (
        <>
          {thumb('low', lowX)}
          {thumb('high', highX)}
        </>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    height: touchTarget,
    justifyContent: 'center',
  },
  track: {
    position: 'absolute',
    left: THUMB / 2,
    right: THUMB / 2,
    height: filterList.sliderTrack,
    borderRadius: radius.full,
    backgroundColor: t.colors.surfaceRaised,
  },
  range: {
    position: 'absolute',
    height: filterList.sliderTrack,
    borderRadius: radius.full,
    backgroundColor: t.colors.textPrimary,
  },
  hit: {
    position: 'absolute',
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.full,
    backgroundColor: t.colors.textPrimary,
    boxShadow: t.shadows.glassButton,
  },
}));
