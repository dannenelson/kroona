// Länken genom installationen (brief 140, spec-forslag K9, wireframes.md §11c.6).
// Webbsidan lägger länken till listan i urklipp när man trycker på Hämta
// appen. Vid första starten efter installationen öppnas listan, i den här
// ordningen (första stopp avbryter):
// 1. Har kontrollen redan körts på enheten: klart. Annars sätts flaggan direkt,
//    innan urklipp läses, så att den körs högst en gång per installation.
// 2. Öppnades appen med en länk (sökvägen vid start är inte "/"): klart.
//    Sökvägen sparas när komponenten monteras, innan väntan på sessionen och
//    startbilden, så att en skärm man hinner öppna inte räknas som en länk.
// 3. Väntar en länk från en påbörjad inloggning (PendingWishlistJoin): den går före.
// 4. Plattformens källa: på iOS urklipp, men bara om hasUrlAsync() säger att
//    där finns en adress (den frågar inte om lov). Först då getUrlAsync(), där
//    iOS själv frågar. Nekar användaren händer ingenting; webbsidan säger redan
//    "Öppna länken igen". Innehållet sparas och loggas aldrig.
// 5. Är det en giltig länk (parseWishlistToken): öppna listan.
// Körs när sessionen är klar och startbilden är borta. Android (Play Install
// Referrer) läggs till som en egen källa i installLinkSource. Ritar inget.
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { useSession } from '../../lib/session';
import { splashGone } from '../../lib/splash';
import { parseWishlistToken } from '../../lib/wishlistLink';
import { PENDING_WISHLIST_KEY } from './PendingWishlistJoin';

/** Satt när kontrollen har körts. Hör till enheten, inte kontot (inte i ACCOUNT_LOCAL_KEYS). */
export const INSTALL_LINK_CHECKED_KEY = '@kroona/installLinkChecked';

/** Adressen som installationen lämnade efter sig, per plattform, eller null. */
async function installLinkSource(): Promise<string | null> {
  if (Platform.OS === 'ios') {
    // Det enda stället i appen som läser urklipp (brief 140).
    if (!(await Clipboard.hasUrlAsync())) return null;
    return Clipboard.getUrlAsync();
  }
  // Android: Play Install Referrer (senare, före release).
  return null;
}

async function findInstallToken(openedWithLink: boolean): Promise<string | null> {
  if (await AsyncStorage.getItem(INSTALL_LINK_CHECKED_KEY)) return null;
  await AsyncStorage.setItem(INSTALL_LINK_CHECKED_KEY, '1');
  if (openedWithLink) return null;
  if (await AsyncStorage.getItem(PENDING_WISHLIST_KEY)) return null;
  return parseWishlistToken(await installLinkSource());
}

export default function InstallWishlistLink() {
  const router = useRouter();
  const pathname = usePathname();
  const { ready } = useSession();
  // Sökvägen vid start, sparad vid monteringen (se 2 ovan).
  const startPath = useRef(pathname).current;
  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    splashGone
      .then(() => findInstallToken(startPath !== '/'))
      .then((token) => {
        if (token) router.push({ pathname: '/o/[token]', params: { token } });
      })
      // Nekad fråga eller fel: inget meddelande, och inget om innehållet loggas.
      .catch(() => {});
  }, [ready, startPath, router]);
  return null;
}
