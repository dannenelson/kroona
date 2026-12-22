# Rapport brief 146b: senaste versionerna inom SDK 58

*2026-12-22. Inga byggen, inget till Apple, ingen OTA. `version` i `app.json` är oförändrad (1.0.0).*

## Ändrade versioner (`npx expo install --fix`)

| Paket | Från | Till |
|---|---|---|
| `expo` | 58.0.26 | 58.1.4 |
| `expo-router` | 58.0.32 | 58.1.1 |
| `react-native` | 0.88.1 | 0.88.2 |
| `react-native-screens` | 4.30.1 | 4.31.0 |
| `react-native-worklets` | 0.13.0 | 0.13.3 |
| `expo-blur` | 58.0.6 | 58.0.7 |
| `expo-splash-screen` | 58.0.14 | 58.0.15 |
| `expo-status-bar` | 58.0.5 | 58.0.6 |

- Alla är inom SDK 58. Inga andra paket i `package.json` ändrades.
- **`react` och `react-dom`** är oförändrade, båda 19.3.0 exakt. `react-native` 0.88.2 kräver inget nyare react.
- **Låsfilen:** 138 paket fick ny version, alla som beroenden till de åtta ovan. Bland dem `@expo/cli` och `@expo/metro-config`, `expo-modules-core` 58.1.0 → 58.2.3, `expo-glass-effect` 58.0.5 → 58.0.6 och `@react-native/*` 0.88.2. `expo-web-browser` ligger kvar på 58.1.0; bara dess plats i låsfilen flyttades.
- **En enda kopia:** `npm ls` visar bara 4.31.0 av `react-native-screens`, 0.13.3 av `react-native-worklets`, 4.7.1 av `react-native-reanimated` och 3.3.0 av `react-native-gesture-handler`.

## Patchen
- `react-native-screen-transitions` är kvar på 4.2.0, och patchen läggs på (`react-native-screen-transitions@4.2.0 ✔`). Det gäller både i projektet och vid `npm ci` i en ren kopia.
- **Den patchade koden är oberoende av de uppgraderade paketen:**
  - Patchen ändrar två filer, `pan-activation-rules.ts` och `shared/targets.ts`. De är ren beräkning (avstånd, hastighet och 45°-regeln) och importerar bara bibliotekets egna typer och konstanter.
  - Biblioteket importerar inte `react-native-screens` någonstans i `src/`.
  - Worklets och reanimated används av biblioteket i övrigt. `react-native-worklets` gick bara upp en patchversion (0.13.0 → 0.13.3), och reanimated är oförändrad.
  - Typkontroll och Metro-bygget går igenom med patchen på. Gesterna måste ändå provas på telefonen (nedan).

## `react-native-screens` 4.31 (ändringsloggen på GitHub, släppt 4 december)
En minor release utan ändringar märkta som brytande. Det mesta gäller den inbyggda stacken (Stack v4), inbyggda flikar, SplitView och form sheets på iOS. Det använder vi inte: roten är `BlankStack` från `react-native-screen-transitions` (JS), och flikarna är expo-routers JS-flikar (`Tabs`). Det som kan röra oss:
- **Lägsta React Native är 0.86.** Vi har 0.88.2.
- **"fix(iOS): follow the gesture in interactive fade and fade_from_bottom pops":** gäller inbyggda pop-animationer, inte våra JS-övergångar. Nämns eftersom den rör gester.
- **Stöd för SPM (Swift Package Manager) på iOS:** byggsystemet, inte appens beteende. Värt att känna till om EAS-bygget ger fel om `RNScreens`.
- **Android:** biblioteken läses in med SoLoader, och Gradle/AGP har höjts i bibliotekets egna exempel. Märks först när Android byggs.

Inget i loggen kräver en ändring hos oss.

## `app.json`
- `CFBundleLocalizations` hade `"sv"` två gånger (EAS-kommandona i 146 dubblerade den, som länkarna). Nu en gång.
- Jag gick igenom alla listor i filen med ett skript: inga andra dubbletter. `expo install --fix` ändrade inte `app.json`.

## Kontroller
- `npx expo-doctor`: **20 av 20** ✅
- `npm ci` utan flaggor i en ren kopia (HEAD plus nya `package.json`, `package-lock.json` och `app.json`), och patchen läggs på ✅
- `npx tsc --noEmit` och Metro ✅
- `npm run check:no-expo` ✅
- `npx expo export --platform ios` ✅ (2616 moduler, hbc 7,2 MB)
- **`npx expo config --type introspect`:** samma som i 146 ✅
  - App-id `com.kroona.app` för iOS och Android.
  - `applinks:kroona.com` och ett intent-filter.
  - Rättigheterna `applesignin`, `associated-domains` och `aps-environment`.
  - `ITSAppUsesNonExemptEncryption = false`, och ingen `RCTRootViewBackgroundColor`.
  - `CFBundleLocalizations: ["sv"]`.

## Egna beslut
- **Ändringsloggen för `react-native-screens`** finns inte i paketet. Jag läste releasen 4.31.0 på GitHub.
- **Ingen `npm audit fix`**, enligt briefen. `expo install` skriver ut sitt vanliga förslag om `audit fix --force`; det är inte gjort.

## Fynd
- **Expo CLI läser in `.env.local`** när den körs lokalt (`env: load .env.local .env`, även `SUPABASE_SECRET_KEY`). Bara variabler som börjar med `EXPO_PUBLIC_` byggs in i appen, så det är ofarligt. `.env.local` följer inte heller med till EAS (146-rapporten).
- **Nästa gång `expo` uppdateras** inom SDK 58 efter första bygget: höj `version` i `app.json` (regeln i `CLAUDE.md`), eftersom `expo-modules-core` och `react-native` är inbyggd kod.

## Testa extra på telefonen (i utvecklingsversionen)
1. **Gesterna med patchen:**
   - Dra nedåt för att stänga Produktdetalj, och kontrollera att stängningen räknas på avstånd.
   - Dra snett (45°-regeln) och kontrollera att det aktiveras tidigt.
   - Avbryt ett drag så att skärmen fjädrar tillbaka.
   - Zooma, och öppna och stäng lightboxen.
   - Gör detsamma på Samling, Partner och Profil.
2. **Flikarna:** byt flik snabbt, och kontrollera att flikarna behåller sin bild bakom Produktdetalj ('pause').
3. **Startbilden** (`expo-splash-screen` 58.0.15): tonas bort utan blink i ljust och mörkt läge.
4. **Statusfältet** (`expo-status-bar` 58.0.6): rätt färg i ljust och mörkt tema, och när profilpanelen eller ett ark är öppet.
5. **Glas och blur** (`expo-blur`, `expo-glass-effect`): flikfältet, toppen på skärmarna och EdgeFade i arken.
6. **Animationer med Reanimated** (worklets 0.13.3): kontextmenyn, snackbaren och parallax i profilens topp.
