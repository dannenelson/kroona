# Rapport brief 146: eget bygge för iOS

*2026-12-22. Inga byggen startade, inget skickat till Apple, ingen OTA publicerad.*

## Vad som gjordes

### 1. npm-konflikten
- `react-dom` **19.3.0** (exakt) i `dependencies`. Låsfilen ändrades bara för react-dom (19.3.1 → 19.3.0).
- **`npm ci` utan flaggor i en ren kopia** (`git archive` av HEAD plus nya `package.json` och `package-lock.json`): gick igenom, och `postinstall` lade på patchen (`react-native-screen-transitions@4.2.0 ✔`).
- I `CLAUDE.md` står nu `npm install <paket>` utan `--legacy-peer-deps`.

### 2. Paket
- `expo-updates` ~58.0.24, `expo-notifications` ~58.1.12 och `expo-dev-client` ~58.0.23, med `npx expo install`.
- **`expo-notifications`:** bara pluginen i `app.json`, ingen kod. `grep` efter `requestPermissionsAsync` och `PushToken` i `app/`, `components/`, `lib/` och `context/` ger inga träffar för notiser.
- **`npm start`** startar nu i läget för utvecklingsversionen; i terminalen växlar `s` till Expo Go. **`npm run start:go`** (`expo start --go`) startar direkt för Expo Go, så länge den behövs.

### 3. `app.json`
- **App-id:** `com.kroona.app` för iOS (`bundleIdentifier`) och Android (`package`).
- **Sign in with Apple:** `usesAppleSignIn: true` och pluginen `expo-apple-authentication`.
- **Kryptering:** `usesNonExemptEncryption: false`.
- **Länkar:** `associatedDomains: ["applinks:kroona.com"]` och ett intent-filter för `https://kroona.com/o/…` med `autoVerify`.
- **iPad:** `supportsTablet: false`.
- **EAS:** `owner`, `extra.eas.projectId`, `runtimeVersion` (`appVersion`) och `updates.url`, skrivna av EAS-kommandona.
- **Kontroll med `npx expo config --type introspect`:**
  - App-id `com.kroona.app` för iOS och Android.
  - Rättigheterna `applinks:kroona.com`, `com.apple.developer.applesignin` och `aps-environment` (notiser).
  - `ITSAppUsesNonExemptEncryption = false`, och ingen `RCTRootViewBackgroundColor`.
  - Androids intent-filter med `autoVerify`.

### 4. Startbild och tema
- **Startbilden:**
  - `scripts/make-splash.ts` gör två PNG ur `assets/logos/kroona.svg`: ordbilden utan ™, 960 px bred, transparent bakgrund.
  - `splash-logo-light.png` är mörk (`ink900`) för ljust läge, och `splash-logo-dark.png` är ljus (`paper50`) för mörkt.
  - Färgerna läses från `theme/colors.ts`.
  - Platshållaren `assets/splash-icon.png` är borttagen. `git grep splash-icon` ger inga träffar.
- **`expo-splash-screen`:** bakgrunden `#F5F6F8` i ljust läge och `#15171B` i `dark`, `imageWidth` 160.
- **Startbilden hålls kvar:**
  - `app/_layout.tsx` anropar `preventAutoHideAsync()` när appen startar.
  - Startbilden tonas bort (`fade`, `motion.duration.base`) när appens första vy är ritad (`onLayout`), alltså först när typsnitten och temavalet är inlästa.
  - Laddsnurran är borttagen; bakom startbilden visas bara bakgrunden.
  - Går typsnitten inte att läsa in startar appen ändå med systemtypsnittet: direkt vid ett fel, annars efter 4 s.
- **Förvalt tema System**, i `app/_layout.tsx` och i standardvärdet i `ThemeProvider`. Ett sparat val gäller som förut.
- **Rotens `backgroundColor` är borttagen.** Expos och React Natives kod visar att mörkt läge då inte ger vitt:
  - `node_modules/expo-system-ui/plugin/build/withIosRootViewBackgroundColor.js`: utan `backgroundColor` skrivs ingen `RCTRootViewBackgroundColor` i Info.plist.
  - `node_modules/expo-system-ui/ios/ExpoSystemUI/ExpoSystemUIModule.swift`, `setBackgroundColorAsync(nil)`: utan färg blir rotvyn `.black` när fönstret är i mörkt läge (`case .dark`) och `.white` i ljust.
  - `node_modules/react-native/Libraries/AppDelegate/RCTRootViewFactory.mm`: React Natives rotvy får `systemBackgroundColor`, som också är svart i mörkt läge och vit i ljust.
  - Sedan sätter `SystemAppearance` `colors.bg` som förut, och färgen sparas till nästa start (`UserDefaults` i samma modul).
  - **Enda skillnaden:** ett möjligt svart ögonblick (i stället för `#15171B`) i mörkt läge innan JS har satt färgen. Det mesta av den tiden täcks av startbilden.
  - Teststeg 1 kontrollerar båda lägena.

### 5. Hemligheter
- **Ingen `.easignore`.** `.gitignore` utesluter redan `.env` och `.env.*` utom `.env.example` (`git check-ignore -v .env .env.local` pekar på raderna 2 och 3).
- **Kontrollen:** jag gjorde samma kopia som `eas build` laddar upp, med EAS egen kod (`GitClient.makeShallowCopyAsync` i eas-cli 28.5.0, utan `requireCommit`), och listade alla `.env`-filer i den:
  ```
  easignore: false
  env-filer i kopian: .env.example, portal/.env.example, testbutik/.env.example
  ```
  Varken `.env` eller `.env.local` finns i kopian.

### 6. EAS-projektet
`npx eas-cli@latest whoami` gav `dannenelson` innan jag började.
1. **`eas init`:**
   - Skapade `@dannenelson/kroona` (id `38533201-74d5-4f25-90f5-d6c37566d140`) och skrev `owner` och `projectId`.
   - Den laddade också upp appikonen som projektets ikon på expo.dev.
2. **`build:configure -p all` och `update:configure`** skrev `eas.json`, `runtimeVersion` (`appVersion`) och `updates.url`.
3. **`eas.json`:**
   - `appVersionSource: "remote"`.
   - `development`: `developmentClient`, `internal`, kanal och miljö `development`.
   - `production`: `autoIncrement`, kanal och miljö `production`.
4. **Regeln om `version`** står i `CLAUDE.md`.
5. **Miljövariabler** i EAS för `development` och `production`, inget i `preview`:
   - `EXPO_PUBLIC_SUPABASE_URL` (plaintext).
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` (sensitive).
   - Värdena lästes ur `.env` och skrevs aldrig ut.

Inget kommando ville skapa certifikat, starta ett bygge eller kontakta Apple.

### 7. Docs
- `CLAUDE.md`: tech-stack och regeln om `version`.
- `designsystem.md` §22: förval System och startbilden.
- `design.md` "Ytan längst bak": startbilden per läge, och varför `backgroundColor` togs bort.
- `plan.md`: brief 146, npm-konflikten och startbakgrunden avbockade.

## Kontroller
- `npm ci` utan flaggor i en ren kopia: ✅
- `npx tsc --noEmit` och Metro: ✅
- `npx expo export --platform ios`: ✅ (2608 moduler, en hbc-fil på 7,2 MB)
- `npx expo config --type introspect`: ✅ (se del 3)
- `npm run check:no-expo`: ✅ (`scripts/make-splash.ts` läser bara `theme/colors.ts`)
- `git grep splash-icon`: inga träffar ✅
- Ingen fråga om notiser i koden: ✅
- **`npx expo-doctor`: 19 av 20 kontroller gröna.** Den 20:e är versionskontrollen, som varnar för åtta paket:
  - `expo` 58.0.26 mot ~58.1.4, `expo-router` 58.0.32 mot ~58.1.1 och `react-native-screens` 4.30.1 mot ~4.31.0.
  - Patchversioner: `react-native` 0.88.1 mot 0.88.2, `react-native-worklets`, `expo-blur`, `expo-splash-screen` och `expo-status-bar`.
  - Varningen fanns före briefen, och de nya paketen har versionerna SDK 58 anger.
  - Jag lät dem vara, eftersom en uppgradering av `expo`, `react-native` och `react-native-screens` är ett eget steg och kan påverka patchen och gesterna.

## Egna beslut
- **`backgroundColor` borttagen**, med stöd i Expos och React Natives kod (del 4), enligt ditt villkor.
- **Tidsgräns 4 s för typsnitten**, så att appen inte kan fastna på startbilden om inläsningen hänger utan att ge fel.
- **Bilderna är 960 px breda** (160 pt @3x är 480 px), så att de är skarpa med marginal. Namnen är `splash-logo-light.png` och `splash-logo-dark.png`.
- **Profilen `preview` borttagen** ur `eas.json`; briefen vill ha två profiler. `submit.production` ligger kvar tom, som `build:configure` skrev den, för `--submit` i ditt steg 5.
- **Synlighet i EAS:** URL:en som plaintext och anon-nyckeln som sensitive (döljs i loggar; den hamnar ändå i appen).
- **Rättade EAS-kommandonas utskrift:** de dubblerade `associatedDomains` och intent-filtret i `app.json` och lade till `extra.router`, som pluginen expo-router ändå sätter. Jag tog bort dubbletterna och `extra.router`; den lästa konfigurationen är oförändrad.

## Fynd
- **`aps-environment` är `development`** i den lästa konfigurationen (pluginens standard). Vid export för App Store sätter Xcode rättigheten från provisioneringsprofilen, så TestFlight-bygget får `production`. Inget att göra nu, men kontrollera att notiser fungerar i TestFlight när de byggs.
- **Paketversionerna** (expo-doctor ovan): uppgradera helst till SDK 58:s senaste versioner i en egen brief före första TestFlight-bygget. Efter första bygget kräver det en ny `version`.
- **Expo Go och den nya pluginen:** `npm start` ger nu en QR-kod för utvecklingsversionen, som Expo Go inte kan öppna. Använd `npm run start:go` tills utvecklingsversionen är installerad.
- **Android** utan `backgroundColor`: fönstret följer appens tema (DayNight) i stället för att vara fast mörkt. Kontrollera när Android byggs.

## Daniels steg efteråt (ett i taget)
1. **Supabase** › Authentication › Sign In / Providers › Apple › Client IDs: lägg till `com.kroona.app` efter `host.exp.Exponent`, med komma emellan. Behåll den gamla så länge Expo Go används.
2. **Registrera telefonen:**
   ```
   npx eas-cli@latest device:create
   ```
3. **Utvecklingsversionen** (logga in med Apple när den frågar, och svara ja på att den skapar certifikat och push-nyckel):
   ```
   npx eas-cli@latest build -p ios --profile development
   ```
4. **Prova** enligt teststegen. Starta Metro för utvecklingsversionen med `npm start`.
5. **TestFlight:**
   ```
   npx eas-cli@latest build -p ios --profile production --submit
   ```
   Appen skapas då i App Store Connect. Är namnet "Kroona" upptaget där: stanna och säg till. Lägg till dig själv som intern testare.

## Teststeg (egen app på iPhone)
1. **Startbilden i båda lägena:**
   - Starta med telefonen i ljust läge: ljus startbild med mörk logga, inget mörkt blink och ingen laddsnurra.
   - Starta med telefonen i mörkt läge: mörk startbild med ljus logga, **inget vitt blink** och ingen laddsnurra.
   - Gör båda två gånger: första starten efter installationen och en vanlig start.
2. Välj Mörkt i appen med telefonen i ljust läge och starta om: appen är mörk. Startbilden är ljus, med en kort övergång (känd begränsning).
3. **Fortsätt med Apple:** knappen är på svenska och inloggningen fungerar. Ditt Apple-konto från Expo Go blir troligen inte igenkänt, eftersom Apple ger olika id per utvecklarkonto. Notera om du hamnar i ditt gamla konto eller får ett nytt.
4. E-post med kod till ett befintligt konto.
5. Köp hos … öppnar butiken inne i appen.
6. Profilbild: kamera och bilder, med svenska frågor.
7. Gester på Produktdetalj: dra för att stänga, zoom och lightbox. Visar att patchen är med.
8. Ingen fråga om notiser under hela testet.
9. I TestFlight: samma sak som 1, 3 och 5, och att Komponenter (dev) inte syns.
