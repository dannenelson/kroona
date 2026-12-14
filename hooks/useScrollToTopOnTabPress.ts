// Tryck på den aktiva fliken (brief 126): flikens startsida skrollar mjukt
// till toppen, utan animation med Minska rörelse. Står sidan redan överst
// händer ingenting (skrollen är redan 0). Tryck på en annan flik byter flik
// som förut: lyssnaren gör bara något när skärmen redan var fokuserad.
//
// Fallet "fliken står längre in" (till exempel en produkt öppnad från Hem)
// finns inte i appen i dag: detaljskärmarna ligger i rotstacken ovanpå
// flikarna och täcker flikraden, så den går inte att trycka på då.
import { useEffect, type RefObject } from 'react';
import { useNavigation } from 'expo-router';
import { useReduceMotion } from './useReduceMotion';

/** Det som en flik-startsida skrollar med: ScrollView eller FlashList. */
type TabScrollable = {
  scrollTo?: (options: { x?: number; y?: number; animated?: boolean }) => void;
  scrollToOffset?: (options: { offset: number; animated?: boolean }) => void;
};

/** Skrollar `ref` till toppen när skärmens flik trycks medan den redan är aktiv. */
export function useScrollToTopOnTabPress(ref: RefObject<object | null>) {
  const navigation = useNavigation();
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    // `tabPress` skickas av flikraden (CustomTabBar) till flikens skärm innan
    // fliken byts, så `isFocused()` är sant bara om fliken redan var aktiv.
    const unsubscribe = navigation.addListener('tabPress' as never, () => {
      if (!navigation.isFocused()) return;
      const list = ref.current as TabScrollable | null;
      if (!list) return;
      const animated = !reduceMotion;
      if (list.scrollToOffset) list.scrollToOffset({ offset: 0, animated });
      else list.scrollTo?.({ y: 0, animated });
    });
    return unsubscribe;
  }, [navigation, ref, reduceMotion]);
}
