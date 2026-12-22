# Brief 146: eget bygge för iOS (TestFlight och utvecklingsversion)

*Från Claude (tråden steg F), 2026-12-22. Fas 0.5, steg F, del 1. iOS först: Android konfigureras men byggs inte.*

**Mål:** Kroona går att bygga som egen app för iOS, i en version för TestFlight och en för utveckling, med OTA på plats.

**Läs först:** `docs/plan.md` (steg F), `app.json`, `package.json`, `app/_layout.tsx`, `theme/ThemeProvider.tsx`, `components/SystemAppearance.tsx`. Skills: expo-dev-client, eas-app-stores, eas-update.

**Förutsättning:** Daniel har loggat in med `npx eas-cli@latest login`. Kontrollera med `npx eas-cli@latest whoami`. Är ingen inloggad: gör del 1, 3, 4 och 5, stanna och säg till.

## Beslut (Daniel 2026-12-22)
- App-id `com.kroona.app` för iOS och Android. Ändras aldrig efter första uppladdningen.
- OTA, notispaketet och utvecklingsversionen (`expo-dev-client`) med nu. `expo-audio` väntar.
- iOS först. Android byggs och testas före release.

## Gör

### 1. npm-konflikten
- Lägg `react-dom` **19.3.0** (exakt, utan ^) i `dependencies`. Det är versionen SDK 58 anger, och samma som portalen har. Claude har provat i en kopia: bara react-dom ändras i låsfilen, från 19.3.1.
- `npm ci` ska gå igenom utan `--force` och `--legacy-peer-deps`. EAS kör `npm ci`.
- `postinstall` (patch-package) ska fortfarande lägga på patchen.

### 2. Paket
Med `npx expo install`: `expo-updates`, `expo-notifications`, `expo-dev-client`.
- **`expo-notifications`:** bara paketet och pluginen. Ingen kod som frågar om lov, hämtar en push-token eller skickar något. Appen får inte visa någon fråga om notiser.
- `expo-web-browser` finns redan och ändras inte.
- `npm start` startar troligen i läget för utvecklingsversionen när `expo-dev-client` är installerat. Lägg till skriptet `start:go` (`expo start --go`) så länge Expo Go behövs, och skriv i rapporten vad som gäller.

### 3. `app.json`
- `ios.bundleIdentifier` och `android.package`: `com.kroona.app`.
- **Sign in with Apple:** `ios.usesAppleSignIn: true` och pluginen `expo-apple-authentication`.
- **Kryptering:** `ios.config.usesNonExemptEncryption: false` (appen använder bara vanlig HTTPS), så att TestFlight inte frågar vid varje bygge.
- **Länkar (förbereder brief 140):**
  - `ios.associatedDomains: ["applinks:kroona.com"]`
  - `android.intentFilters` för `https://kroona.com/o/…` med `autoVerify: true`
  - Inget mer. Filerna på kroona.com och mottagandet hör till brief 140.
- **iPad:** `ios.supportsTablet: false`. Layouten är ritad för telefon. Stöd går att lägga till senare men är svårt att ta bort efter release. Appen går ändå att köra på iPad i telefonformat.

### 4. Startbild och tema
I dag är `assets/splash-icon.png` Expos platshållare (rutnät och cirklar), och bakgrunden är alltid mörk.
- **Startbilden:** gör två PNG med transparent bakgrund ur `assets/logos/kroona.svg` (ordbilden utan ™, som `KroonaLogo`), med ett litet skript i `scripts/` (sharp finns): mörk (`ink900`) för ljust läge och ljus (`paper50`) för mörkt. Ta bort platshållaren.
- **`expo-splash-screen`:** ljust läge med bakgrunden `#F5F6F8`, `dark` med `#15171B`. `imageWidth` ungefär 160.
- **Håll kvar startbilden** (`preventAutoHideAsync`) tills typsnitten och temavalet är inlästa och första vyn är ritad. Tona sedan bort den. Laddsnurran i `FontLoading` ska inte synas vid en vanlig start. Går typsnitten inte att läsa in ska appen ändå starta, inte fastna på startbilden.
- **Rotens `backgroundColor`:** den är fast mörk och ska inte synas i ljust läge. Ta bort den om det inte ger ett vitt blink i mörkt läge. Annars behåll den och beskriv varför.
- **Förvalt tema blir System** (i dag mörkt), i `app/_layout.tsx` och i standardvärdet i `ThemeProvider`. Ett sparat val gäller som förut. Skäl: startbilden följer alltid telefonens läge, så ett mörkt förval ger ett blink på alla telefoner i ljust läge.
- **Känd begränsning:** den som väljer ett annat tema i appen än telefonens ser startbilden i telefonens läge och en kort övergång. Bygg inget runt det.

### 5. `.env.example` och hemligheter
Appen har bara `EXPO_PUBLIC_SUPABASE_URL` och `EXPO_PUBLIC_SUPABASE_ANON_KEY`. **`.env.local` (hemlig nyckel, databaslösenord, Awin) får aldrig till EAS.** Kontrollera att `.gitignore` gör att filen inte följer med i det som laddas upp, och skriv i rapporten hur du kontrollerade.

### 6. EAS-projektet
1. `npx eas-cli@latest init` (kopplar projektet till Daniels konto och skriver `projectId`).
2. `npx eas-cli@latest build:configure` och sedan `update:configure`. Låt kommandona skriva sina värden.
3. **`eas.json`:** `appVersionSource: "remote"` och två profiler:
   - `development`: `developmentClient: true`, `distribution: "internal"`, `channel: "development"`, `environment: "development"`.
   - `production` (TestFlight): `autoIncrement: true`, `channel: "production"`, `environment: "production"`.
4. **`runtimeVersion`:** policyn `appVersion`, Expos rekommendation. Regeln som följer: **höj `version` i `app.json` varje gång ett paket med inbyggd kod eller inbyggda inställningar ändras.** Annars kan en OTA nå ett bygge som saknar koden, och appen kan krascha. Skriv in regeln i `CLAUDE.md`.
5. **Miljövariabler:** lägg de två `EXPO_PUBLIC_`-variablerna i EAS för `development` och `production`. Bara de två.

Starta inga byggen, skicka inget till Apple och publicera ingen OTA. Det gör Daniel.

### 7. Docs
- `CLAUDE.md`: tech-stack (utvecklingsversion i stället för Expo Go när den är installerad) och regeln om `version`.
- `designsystem.md` §22: förvalt tema System, startbilden.
- `design.md` avsnittet "Ytan längst bak": startbilden per läge.
- `plan.md`: bocka av brief 146, npm-konflikten och startbakgrunden. Claude har redan lagt in ordningen för steg F.

## Gör inte
- Filerna i `/.well-known/`, länken genom installation och Play Install Referrer (brief 140).
- Apple-token vid radering (brief 147).
- Notiser om pris och lager.
- Egen variant av app-id för utvecklingsversionen. Samma id betyder att utvecklingsversionen och TestFlight-versionen ersätter varandra på telefonen, men också att Apple-inloggning och länkar bara behöver ställas in en gång.

## Klart när
- [ ] `npm ci` går igenom utan flaggor i en ren kopia.
- [ ] `npx tsc --noEmit`, `npx expo-doctor` och `npx expo export --platform ios` är gröna. Varningar från expo-doctor som får stå kvar förklaras.
- [ ] `npx expo config --type introspect` visar rätt app-id, `applinks:kroona.com`, Sign in with Apple och notisrättigheten.
- [ ] `npm run check:no-expo` är grönt.
- [ ] `git grep splash-icon` ger inga träffar på platshållaren.
- [ ] Ingen fråga om notiser finns i koden.

## Rapport och commit
`docs/briefs/146-rapport.md`: vad som gjordes, **egna beslut**, fynd och Daniels steg nedan (rättade om något blev annorlunda). Committa och pusha när allt är grönt, med den här briefen och ändringen i `plan.md`.

## Daniels steg efteråt (ett i taget)
1. **Supabase** › Authentication › Sign In / Providers › Apple › Client IDs: lägg till `com.kroona.app` efter `host.exp.Exponent`, med komma emellan. Behåll den gamla så länge Expo Go används.
2. **Registrera telefonen:** `npx eas-cli@latest device:create`
3. **Utvecklingsversionen:** `npx eas-cli@latest build -p ios --profile development`. Logga in med Apple när den frågar, och svara ja på att den skapar certifikat och push-nyckel.
4. **Prova** enligt teststegen.
5. **TestFlight:** `npx eas-cli@latest build -p ios --profile production --submit`. Appen skapas då i App Store Connect. Är namnet "Kroona" upptaget där: stanna och säg till. Lägg till dig själv som intern testare.

## Teststeg (egen app på iPhone)
1. Starta med telefonen i ljust läge och sedan i mörkt: rätt startbild, inget blink och ingen laddsnurra.
2. Välj Mörkt i appen med telefonen i ljust läge och starta om: appen är mörk.
3. Fortsätt med Apple: knappen är på svenska och inloggningen fungerar. **Ditt Apple-konto från Expo Go blir troligen inte igenkänt**, eftersom Apple ger olika id per utvecklarkonto. Notera om du hamnar i ditt gamla konto eller får ett nytt.
4. E-post med kod till ett befintligt konto.
5. Köp hos … öppnar butiken inne i appen.
6. Profilbild: kamera och bilder, med svenska frågor.
7. Gester på Produktdetalj: dra för att stänga, zoom och lightbox. Visar att patchen är med.
8. Ingen fråga om notiser under hela testet.
9. I TestFlight: samma sak som 1, 3 och 5, och att Komponenter (dev) inte syns.
