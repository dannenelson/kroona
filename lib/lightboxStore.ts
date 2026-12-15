// Delat tillstånd mellan heron på Produktdetalj och lightboxen (brief 20).
// Shared values (UI-tråden) så att gesterna och herons scroll kan läsa dem
// utan JS-rundtur och utan att hela skärmen renderas om. Heron hoppar till
// den bild man lämnade i lightboxen, när lightboxen stängs (brief 20, 27).
import { AccessibilityInfo } from 'react-native';
import { makeMutable } from 'react-native-reanimated';

/** Index för bilden som visas i lightboxen. */
export const lightboxIndex = makeMutable(0);
/** Bilden heron ska visa. Följer `lightboxIndex` först när lightboxen börjar
 *  stängas, så att inget rör sig bakom den medan den är öppen (brief 27). */
export const lightboxHeroIndex = makeMutable(0);
/** Id för den hero som öppnade lightboxen (bara den följer indexet). */
export const lightboxHero = makeMutable('');
/** Heronens ram på skärmen, mätt vid trycket: dit flyger bilden vid swipe-stängning (brief 131). */
export const lightboxHeroFrame = makeMutable({ x: 0, y: 0, width: 0, height: 0 });
/** 1 medan bilden dras eller flyger tillbaka: heron är tom så länge, så att bilden aldrig syns dubbelt. */
export const lightboxHeroHidden = makeMutable(0);
/** 1 när lightboxbilden är inzoomad eller nyps: då är bibliotekets kantswipe av. */
export const lightboxGestureLock = makeMutable(0);
/** Bakgrundens synlighet (1 = full) under lightboxens egen swipe-stängning. */
export const lightboxBackdrop = makeMutable(1);

/** "Minska rörelse" som shared value, så att övergångarnas interpolatorer kan läsa den (UI-tråden). */
export const reduceMotionShared = makeMutable(false);

/** Håller `reduceMotionShared` i synk med systeminställningen. Anropas en gång från app/_layout. */
export function installReduceMotionSync(): () => void {
  AccessibilityInfo.isReduceMotionEnabled().then((v) => {
    reduceMotionShared.value = v;
  });
  const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
    reduceMotionShared.value = v;
  });
  return () => sub.remove();
}
