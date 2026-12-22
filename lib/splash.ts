// Startbilden (brief 146): app/_layout.tsx döljer den när första vyn är
// ritad. Det som inte får ligga över startbilden (frågan om att klistra in,
// brief 140) väntar på splashGone, som löses när toningen är klar.
import * as SplashScreen from 'expo-splash-screen';
import { motion } from '../theme';

let resolveGone: () => void = () => {};
let hidden = false;

/** Löses när startbilden är borta (toningen klar). */
export const splashGone = new Promise<void>((resolve) => {
  resolveGone = resolve;
});

/** Döljer startbilden med toningen (setOptions i app/_layout.tsx). Bara första anropet räknas. */
export function hideSplash(): void {
  if (hidden) return;
  hidden = true;
  SplashScreen.hide();
  setTimeout(resolveGone, motion.duration.base);
}
