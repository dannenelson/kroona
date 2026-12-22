# Brief 140: länken till en önskelista öppnar appen, även efter installation (iOS)

*Från Claude (tråden steg F), 2026-12-22. Fas 0.5, steg F, del 2. Appens del. Sajtens del är `docs/briefs/09-universal-links.md` i kroona-site.*

**Mål:** `https://kroona.com/o/<token>` öppnar listan direkt i appen, och den som installerar appen från webbsidan landar i samma lista.

**Läs först:** `docs/wireframes.md` §11c, `docs/spec-forslag.md` K9, `app/o/[token].tsx`, `components/wishlist/PendingWishlistJoin.tsx`, `lib/wishlistLink.ts`, `lib/localData.ts`, `app/_layout.tsx`. Skill: expo-router.

**Läge:** `associatedDomains`, `expo-clipboard` och `scheme` finns redan i bygget på Daniels telefon. Briefen ska bara ändra JS, så inget nytt bygge behövs. Kräver något ändå inbyggd kod: stanna och säg till.

## Gör

### 1. Länken i appen
- Kontrollera att `https://kroona.com/o/<token>` leder till `app/o/[token].tsx`, både när appen är stängd och när den redan är öppen.
- **Appen stängd:** när länken är det första som öppnas ska **Tillbaka** från listan gå till Hem, och Hem ska ligga under när man drar för att stänga. Lös det i rotens navigation om det inte redan fungerar, inte med ett undantag i skärmen.
- **Appen öppen:** en ny länk ovanpå en öppen lista ska visa den nya listan. Samma länk två gånger ska inte lägga två skärmar på varandra.
- **Kontroll av token:** en funktion i `lib/wishlistLink.ts` som läser token ur en adress och bara godtar `https://kroona.com/o/<token>` och `kroona://o/<token>`, med 16–64 tecken ur `A–Z a–z 0–9 _ -` (samma regel som webbsidan). Allt annat ger null. Använd den i del 2.

### 2. Länken genom installationen (iOS, K9)
Webbsidan lägger länken i urklipp när man trycker på Hämta appen. Vid **första starten** efter installationen:
1. Öppnades appen med en länk: hoppa över resten.
2. `Clipboard.hasUrlAsync()`. Den frågar inte användaren om lov. Är svaret nej: klart. Läs aldrig urklipp på något annat villkor.
3. `Clipboard.getUrlAsync()`. Här frågar iOS själv om lov.
4. Är det en giltig länk enligt del 1: öppna listan. Annars händer ingenting, och innehållet sparas eller loggas aldrig.
- Körs en gång per installation, med en flagga i AsyncStorage som sätts **innan** urklipp läses. Nyckeln hör till enheten, så den ska inte ligga i `ACCOUNT_LOCAL_KEYS`.
- Körs när sessionen är klar och startbilden är borta, så att frågan inte ligger över startbilden.
- Nekar användaren: inget felmeddelande. Webbsidan säger redan "Öppna länken igen".
- Bara iOS. Lägg logiken så att Androids Play Install Referrer kan läggas till bredvid senare.
- Lägg den som en egen komponent bredvid `PendingWishlistJoin`. De två får inte öppna var sin lista: en väntande länk från en påbörjad inloggning går före.

### 3. Texter och kommentarer
- Kommentarer som säger "brief 138" eller "brief 139" om webbsidan och universal links pekar fel: webbsidan är 139 och universal links är 140. Rätta i `lib/wishlistLink.ts`, `app/o/[token].tsx` och `docs/wireframes.md` §11.
- Utvecklarlänkarna i Dela önskelista ligger kvar bakom `__DEV__`.

### 4. Docs
- `wireframes.md` §11c.1 och 11c.6: klart för iOS, Android kvar.
- `plan.md`: 140 klar för iOS.

## Gör inte
- Android: `assetlinks.json` och Play Install Referrer.
- Inga andra adresser än `/o/` öppnar appen.
- `appLive` på sajten slås inte på.
- Inga byggen, inget till Apple och ingen OTA.

## Klart när
- [ ] `npx tsc --noEmit`, Metro, `npm run check:no-expo` och `npx expo-doctor` är gröna.
- [ ] Ett litet test av token-funktionen i `scripts/` (som `verify-avatar.ts`): rätt länkar godtas, och fel domän, `http`, andra sökvägar, för kort token och extra delar nekas.
- [ ] `getUrlAsync` och `getStringAsync` anropas bara på det enda stället i del 2.
- [ ] `git diff` visar inga ändringar i `app.json`, `eas.json` (utöver Daniels, se nedan) eller `package.json`.

## Rapport och commit
`docs/briefs/140-rapport.md`: vad som gjordes, **egna beslut**, fynd och teststeg. Committa och pusha när allt är grönt, med den här briefen och de ändringar i `eas.json` och `docs/plan.md` som redan ligger ocommittade (App Store Connect-id och team-id).

## Teststeg (utvecklingsversionen på iPhone)
Länkfilen måste ligga på kroona.com först. iOS hämtar den när appen installeras, så **ta bort appen och installera den igen** från samma bygglänk innan du testar.
1. Skicka en delad önskelista till dig själv i Meddelanden eller Anteckningar. Tryck på länken: appen öppnas i listan. *Att skriva adressen i Safari räknas inte, då stannar iOS alltid på webben.*
2. Gör samma sak med appen helt stängd. Tillbaka går till Hem.
3. Tryck på en annan lista medan den första är öppen.
4. **Genom installationen:** öppna `kroona.com/o/<token>` i Safari och kopiera adressen ur adressfältet. Ta bort appen, installera och starta den. iOS frågar om att klistra in. Tillåt: listan öppnas i läsläge med "Logga in för att reservera".
5. Starta om appen: ingen ny fråga.
6. Ta bort och installera igen med vanlig text i urklipp: ingen fråga.

*I utvecklingsversionen måste Metro vara igång, och första starten visar Expos startskärm. Välj servern där, så körs appens första start efteråt.*
