import { StyleSheet } from 'react-native';
import Reanimated, { useAnimatedStyle } from 'react-native-reanimated';
import type { ScreenBackdropComponentProps } from 'react-native-screen-transitions';
import { overlay } from '../../theme';
import { lightboxBackdrop } from '../../lib/lightboxStore';

/**
 * Lightboxens mörka lager (brief 132). `styles` är bibliotekets opacitet för
 * öppning och stängning. `lightboxBackdrop` (egen swipe och flygning tillbaka)
 * läses här och inte i interpolatorn: biblioteket räknar bara om den när dess
 * egna värden ändras, så lagret stod stilla under flygningen och försvann med
 * ett hopp när lightboxen stängdes.
 */
export default function LightboxBackdrop({ styles: transitionStyle, pointerEvents }: ScreenBackdropComponentProps) {
  const dragStyle = useAnimatedStyle(() => ({ opacity: lightboxBackdrop.value }));
  return (
    <Reanimated.View style={transitionStyle} pointerEvents={pointerEvents}>
      <Reanimated.View style={[styles.fill, dragStyle]} />
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: overlay.lightboxBg,
  },
});
