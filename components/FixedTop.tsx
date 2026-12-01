// Fast topp på skärmar under flikarna (brief 83): tillbaka och rubrik (och t.ex.
// Arkivets pillar) ligger fast, och innehållet skrollar in bakom kantblurren
// (design.md §0). Toppen har temats bakgrund, så att rubriken alltid är läsbar,
// och under den en mjuk toning med kantblur (EdgeFade), ingen hård kant.
// Skärmen lägger `useFixedTop().height` som marginal överst i sin lista.
import { useState, type ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, withAlpha, spacing, touchTarget, typography, screenHeader } from '../theme';
import EdgeFade from './EdgeFade';

/** Toppens höjd (med safe area). Startvärdet är en ScreenHeader med en rad rubrik. */
export function useFixedTop() {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(
    insets.top + spacing.sm * 2 + touchTarget + screenHeader.titleTop + typography.screenTitle.lineHeight + screenHeader.bottom,
  );
  return { height, setHeight };
}

export default function FixedTop({ children, onHeight }: { children: ReactNode; onHeight: (h: number) => void }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const [height, setHeight] = useState(0);
  return (
    <>
      {/* Blur under hela toppen och toningszonen; bakgrund bakom toppen; toning under den. */}
      <EdgeFade position="top" height={height + screenHeader.fade} />
      <View pointerEvents="none" style={[styles.backdrop, { height, backgroundColor: colors.bg }]} />
      <LinearGradient
        pointerEvents="none"
        colors={[colors.bg, withAlpha(colors.bg, 0)]}
        style={[styles.fade, { top: height }]}
      />
      <View
        style={[styles.top, { paddingTop: insets.top }]}
        pointerEvents="box-none"
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          setHeight(h);
          onHeight(h);
        }}
      >
        {children}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: screenHeader.fade,
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingBottom: screenHeader.bottom,
  },
});
