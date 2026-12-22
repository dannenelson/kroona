# Brief 146b: senaste versionerna inom SDK 58, före första bygget

*Från Claude (tråden steg F), 2026-12-22. Fas 0.5, steg F. Fynd i `docs/briefs/146-rapport.md`.*

**Mål:** alla paket har de versioner som SDK 58 anger i dag, innan det första egna bygget görs.

**Varför nu och inte före TestFlight:** `expo`, `react-native` och `react-native-screens` är inbyggd kod. Uppgraderar vi efter utvecklingsversionen måste den byggas om och gesterna testas två gånger. De nya paketen från 146 är dessutom hämtade för ett nyare `expo` (58.1) än det som är installerat (58.0.26).

## Gör
1. `npx expo install --fix`. Bara inom SDK 58. Lista i rapporten vad som ändrades, från och till.
2. **`react` och `react-dom`** ska ha samma exakta version. Ändras react, ändra react-dom likadant.
3. **Patchen:** `react-native-screen-transitions` stannar på 4.2.0. Kontrollera att patchen läggs på och att koden den ändrar fortfarande fungerar ihop med nya `react-native-screens` och `react-native-worklets`. Läs ändringsloggen för `react-native-screens` 4.31 och skriv upp det som kan påverka oss.
4. **`app.json`:** `CFBundleLocalizations` har `"sv"` två gånger. Ta bort den ena. Kontrollera att `expo install --fix` inte lagt till andra dubbletter.
5. `plan.md`: 146b klar.

## Gör inte
- Ingen ny SDK-version, inga andra paket och ingen `npm audit fix`.
- Inga byggen, inget till Apple och ingen OTA.
- `version` i `app.json` höjs inte. Inget bygge finns än, så ingen OTA kan hamna fel.

## Klart när
- [ ] `npx expo-doctor` är helt grönt.
- [ ] `npm ci` går igenom utan flaggor i en ren kopia, och patchen läggs på.
- [ ] `npx tsc --noEmit`, `npm run check:no-expo` och `npx expo export --platform ios` är gröna.
- [ ] `npx expo config --type introspect` ger samma app-id, länkar och rättigheter som i 146, och `sv` en gång.

Går något inte att lösa inom SDK 58:s versioner: backa det paketet, behåll resten och beskriv varför.

## Rapport och commit
`docs/briefs/146b-rapport.md`: ändrade versioner, **egna beslut**, fynd och vad som bör testas extra på telefonen. Committa och pusha när allt är grönt, med den här briefen.
