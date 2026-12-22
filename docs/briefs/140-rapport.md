# Rapport brief 140: länken till en önskelista öppnar appen (iOS)

*2026-12-22. Bara JS. Inga byggen, inget till Apple, ingen OTA. `app.json` och `package.json` är oförändrade; `eas.json` har bara Daniels ändring (App Store Connect-id och team-id).*

## Vad som gjordes

### 1. Länken i appen
- **Appen stängd:** `export const unstable_settings = { anchor: '(tabs)' }` i `app/_layout.tsx`. Expo Router lägger då flikarna (Hem) först i roten när appen öppnas med en länk. Tillbaka och dra-för-att-stänga går till Hem. Ingen ändring i skärmen.
  - **Kontrollerat i koden att det gäller för `BlankStack`:** `react-native-screen-transitions/expo-router` skapar `BlankStack` med `integrateWithRouter(BlankStackNavigator, StackRouter, …)`, alltså Expo Routers egen `StackRouter`. Startläget byggs av Expo Router (`createSeededRootState` → `getRoutesToCreate` i `global-state/createSeededNavigationState.js`), som lägger anchor (`getValidInitialRouteName` → `unstable_settings.anchor` i `layoutAnchor.js`) först. Bibliotekets `createBlankStackProps` delar bara upp rutterna i aktiva och förladdade och tar inte bort någon.
- **Appen öppen:** Expo Router tar emot länken som NAVIGATE med pop.
  - Ligger en gästlista (`o/[token]`) överst återanvänds skärmen med det nya tokenet. Effekten läser in den nya listan, och samma länk igen gör ingenting.
  - För en medlem har `o/[token]` redan ersatts av `collection/[slug]`. En ny länk lägger den nya listan ovanpå. Samma länk igen hade gett två likadana listor på varandra. Därför går `o/[token]` nu tillbaka i stället för att ersätta sig själv, när samma `collection/[slug]` ligger direkt under.
- **`parseWishlistToken(url)`** i `lib/wishlistLink.ts` godtar bara `https://kroona.com/o/<token>` och `kroona://o/<token>`, med 16–64 tecken ur `A–Z a–z 0–9 _ -`. Allt annat ger null.

### 2. Länken genom installationen
- Ny komponent `components/wishlist/InstallWishlistLink.tsx`. Den ligger direkt efter `PendingWishlistJoin` i `app/_layout.tsx`.
- Ordningen, där första stopp avbryter:
  1. Finns flaggan `@kroona/installLinkChecked`: klart. Annars sätts flaggan, innan urklipp läses.
  2. Öppnades appen med en länk: klart.
  3. Väntar en länk från en påbörjad inloggning (`PENDING_WISHLIST_KEY`): klart, den går före.
  4. `hasUrlAsync()`, sedan `getUrlAsync()` och `parseWishlistToken`.
  5. Är länken giltig öppnas `/o/[token]`.
- Fel och nekad fråga fångas tyst. Innehållet sparas och loggas aldrig.
- Komponenten väntar på att sessionen är klar och på `splashGone`. Det är ett nytt promise i `lib/splash.ts` som löses när startbildens toning är klar. `hideSplash` flyttade dit från `app/_layout.tsx`.
- Sökvägen vid start sparas när komponenten monteras (`useRef(usePathname())`), före all väntan, som du bad om.
- Bara iOS. `installLinkSource()` har en gren per plattform, och Android returnerar null tills Play Install Referrer läggs till.
- `getUrlAsync` anropas bara i `installLinkSource()`. `getStringAsync` anropas ingenstans (grep i `app`, `components`, `lib`, `context` och `scripts`).

### 3. Texter och kommentarer
- Kommentarerna om brief 138 och 139 är rättade: webbsidan är 139 och universal links 140. Det gäller `lib/wishlistLink.ts`, `app/o/[token].tsx` och `docs/wireframes.md` §11 (raden under Avvikelser).
- Utvecklarlänkarna i Dela önskelista ligger kvar bakom `__DEV__`.

### 4. Docs
- `wireframes.md`: rubriken för §11c, §11c.1 och §11c.6 säger klart för iOS och att Android är kvar.
- `plan.md`: 140 ✅ för iOS. Din ändring (team-id och App Store Connect-id) följer med i committen.

### Test
- **`scripts/verify-wishlist-link.ts`** (körs av db:verify, eller för sig med `npx tsx scripts/verify-wishlist-link.ts`). Alla tre kontrollerna är gröna:
  - 6 giltiga länkar godtas.
  - 24 felaktiga nekas: fel domän (även `www.`, `kroona.com.evil.com`, `kroona.com@evil.com` och versaler), `http`, `exp://`, andra sökvägar, utan sökväg, 15 och 65 tecken, otillåtna och kodade tecken, extra delar, `?`, `#`, två snedstreck, mellanslag och radbrytning, vanlig text, bara token och tom sträng.
  - null och undefined ger null.
- **Övriga kontroller:**
  - `tsc --noEmit` och Metro är OK.
  - `npm run check:no-expo` är OK.
  - `npx expo-doctor` ger 20/20.
  - `git diff`: `app.json` och `package.json` är orörda, och i `eas.json` finns bara din ändring.
- Jag körde inte hela db:verify. Brief 140 rör inte databasen, och testet är grönt när det körs för sig. Kopplingen i `verify-db.ts` är en import och två rader, och tsc godkänner den.

### Simulatorn (Expo Go, egen Metro på port 8090, iPhone 17 Pro)
- **Vanlig start:** Hem ser ut som förut. Det var första bygget av bundlen från min server, med anchor.
- **Länk med appen öppen** (`exp://…/--/o/<token>`, med ett påhittat token):
  - "Länken fungerar inte längre" visas.
  - En tillfällig logg (borttagen) visade stacken `[(tabs), o/[token]]` med index 1.
  - En ny länk ovanpå gav samma enda skärm med det nya tokenet.
  - Samma länk igen gav ingen ny skärm.
- **Kallstart gick inte att prova i Expo Go.** Med Expo Go avslutad landade appen på Hem, och inga loggar nådde min server. Det hände med och utan anchor, och med `ThemeGate` förbikopplad. Expo Go laddar troligen sitt sparade projekt och inte länken. Kallstarten bevisas alltså av koden ovan, och teststeg 2 nedan på telefonen avgör.
  - Fungerar det inte på telefonen är alternativet `app/+native-intent.tsx`. Dess `redirectSystemPath({ path, initial: true })` kan behålla sökvägen, och sedan kan en liten komponent lägga Hem under med `router.replace('/')` + `router.push(...)`. Det har jag inte byggt.
- **Navigering till samling, produkt och profil:** inte provat med tryck i simulatorn (det kräver att styra simulatorn för hand). Anchor påverkar bara det startläge Expo Router skapar när roten monteras, inte navigering i en redan monterad stack. Kontrollera det ändå på telefonen (teststeg 7).

## Egna beslut
- **Snedstreck sist godtas** (`…/o/<token>/`), eftersom webbsidans regel (`^/o/([A-Za-z0-9_-]{16,64})/?$`) gör det. Domänen ska vara exakt `kroona.com` med gemener, och `www.` nekas. Mellanslag runt adressen tas inte bort.
- **`wishlistAppUrl` flyttade** från `lib/wishlistLink.ts` till `components/wishlist/ShareWishlistStep.tsx`, som är den enda som använder den. Då drar `lib/wishlistLink.ts` inte in `expo-linking`, och testet kan läsa filen i Node (check:no-expo).
- **"Öppnades med en länk" betyder att sökvägen vid start inte är `/`**, i stället för `Linking.getInitialURL()`. Utvecklingsversionen startar med en egen adress från Expos startskärm och skulle annars alltid räknas som en länk. Det räcker också för universal links, eftersom en länk alltid öppnar en annan skärm än Hem.
- **Flaggan sätts även när appen öppnades med en länk** eller när en länk väntade. Första starten är då förbrukad, och urklipp läses inte vid nästa start.
- **En väntande inloggningslänk stoppar urklippet oavsett ålder.** Efter en ny installation finns den inte (iOS tömmer AsyncStorage), så det är bara ett skydd.
- **Samma lista två gånger löses i `app/o/[token].tsx`** (tillbaka till listan under), inte med `getId` på `collection/[id]`. Expo Routers REPLACE tittar inte på `getId`, och `getId` på samlingar hade ändrat all annan navigering till samlingar.
- **Väntan på startbilden** är ett promise i `lib/splash.ts`, som löses `motion.duration.base` efter `SplashScreen.hide()` (samma tid som toningen).

## Fynd
- **Varningen "navigation.getState() was called during render"** syns vid varje start. Den kommer från `react-native-screen-transitions` (flera `getState()`-anrop i biblioteket), inte från vår kod, och fanns före den här briefen. Jag har inte ändrat något.
- **Första gången Expo Go hämtade manifestet** från min server gav det ett 500-fel, när filen i `~/.expo/codesigning/` döptes om (ENOENT). Försöket efter gick bra. Troligen krockade min server med din på 8081. Det påverkar inte appen.

## Teststeg (utvecklingsversionen på iPhone)
Länkfilen måste ligga på kroona.com först. Ta bort appen och installera den igen från samma bygglänk innan du testar. I utvecklingsversionen: välj servern i Expos startskärm, så körs appens första start efteråt.
1. Skicka en delad önskelista till dig själv i Meddelanden eller Anteckningar och tryck på länken: appen öppnas i listan. Att skriva adressen i Safari räknas inte.
2. Stäng appen helt och tryck på länken igen. Tillbaka går till Hem, och när du drar för att stänga ligger Hem under.
3. Tryck på en annan lista medan den första är öppen: den nya listan visas.
4. Tryck på samma länk igen medan listan är öppen: ingen ny skärm, och Tillbaka går dit den gick förut.
5. **Genom installationen:** öppna `kroona.com/o/<token>` i Safari och kopiera adressen ur adressfältet. Ta bort appen, installera och starta den. iOS frågar om att klistra in. Tillåt: listan öppnas i läsläge med "Logga in för att reservera".
6. Starta om appen: ingen ny fråga. Ta bort och installera igen med vanlig text i urklipp: ingen fråga. Prova också Neka: inget felmeddelande.
7. Vanlig start och navigering: Hem öppnas som förut. Samling, produkt och profil öppnas och stängs med tryck och drag som förut.
