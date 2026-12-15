import { useEffect } from 'react';
import { Appearance } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { useTheme } from '../theme';

/**
 * Systemets egna ytor följer appens tema (brief 132): fönstret bakom appen,
 * tangentbord, systemdialoger och webbläsaren i appen. Annars är de ljusa när
 * telefonen är i ljust läge men Kroona är mörkt.
 * Ligger utanför `theme/`, som också läses av skripten i Node (utan Expo).
 */
export default function SystemAppearance() {
  const { preference, ready, colors } = useTheme();

  // `unspecified` = följ telefonen. Väntar på det sparade valet så att fel läge aldrig sätts vid start.
  useEffect(() => {
    if (ready) Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  }, [ready, preference]);

  // Ytan längst bak, bakom alla React-vyer.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch((error) => console.warn('Kunde inte sätta bakgrunden', error));
  }, [colors.bg]);

  return null;
}
