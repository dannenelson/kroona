# Rapport brief 148: tillbaka till Hem efter inloggning, utloggning och radering

*2026-12-22. Bara JS. Inga ändringar i Edge Functions, databasen, `app.json` eller `package.json`. Inga nya texter.*

## Gjort
- **`components/profile/useLeaveToHome.ts` (ny):** den gemensamma funktionen för Logga ut och Radera (punkt 5).
  1. Kör arbetet (`signOut` eller `deleteAccount`) medan panelen ligger kvar. Kastar det ett fel stängs ingenting.
  2. `router.dismissTo('/')` stänger skärmarna ovanpå flikarna och väljer Hem i samma åtgärd, medan panelen täcker.
  3. Låg något ovanpå flikarna (`router.canDismiss()`) väntar panelen `motion.duration.slow` (400 ms), se *Egna beslut*.
  4. `panel.leave(...)` stänger panelen. Snackbaren, eller dialogrutan vid `not_revoked`, visas när panelen är borta.
- **`DeleteAccountPage`:** använder funktionen. `panel.pop()` är borta. `deleting` står kvar som `true` när det lyckas, så knappen är avstängd tills panelen är stängd, och det är Radera-sidan, med sina låsta texter, som glider ut. Misslyckas det visas felet och sidan ligger kvar som förut (punkt 6).
- **`ProfileHome`:**
  - **Logga ut** använder samma funktion.
  - **Punkt 7:** när man bekräftar sparas det som visas: namn, bild, e-post, rader, räknare och siffran på Inställningar. Den bilden visas tills panelen är borta. Överdelen går inte att trycka på under tiden.
  - Misslyckas utloggningen släpps frysningen, och sidan visar läget som det är.
  - **Logga in från raden:** `makeLoginStep({ onDone })`, där `onDone` stänger arket och panelen samtidigt. Snackbaren visas som förut av `LoginStep`.
- **`ProfilePanel`:** `leave(then)` kör nu `then` även om panelen redan var på väg ut eller redan var stängd. Det gäller till exempel om man tryckt på bakgrunden medan raderingen väntade. Då försvinner aldrig snackbaren eller dialogrutan.
- **Dokumentation:** `wireframes.md` §9 har en ny punkt "När kontot byts", och `plan.md` markerar 148 som klar.
- **Oförändrat:** `useRequireAccount`, `usePublicGate` och `LoginStep`.

## Egna beslut
1. **Panelen väntar 400 ms när det fanns skärmar ovanpå flikarna.**
   - **Varför:** BlankStack animerar alltid ut skärmar som tas bort, och biblioteket har ingen händelse för när stängningen är klar. Utan väntan stängde panelen snabbare än stacken. I videon syns då den tomma profilskärmen i ett par bildrutor efter panelen, innan den tonar över till Hem: en egen rörelse.
   - **Med väntan:** panelen glider ut direkt över Hem. Under väntan syns bytet bara som en svag toning i den nedtonade remsan till höger (15 %).
   - **Utan skärmar ovanpå** (bara flikbyte) väntar panelen inte, eftersom flikbytet sker utan animation.
   - **Alternativ som jag inte byggde:** gör skärmarna osynliga direkt när de tas bort, via ett delat värde i alla skärmövergångar i `productTransition.ts`. Det är större och rör alla övergångar.
2. **Inloggning från panelen byter inte vy bakom panelen**, eftersom punkt 4 bara gäller radering och utloggning. Panelen stängs där man öppnade den, vanligtvis Hem.
3. **Misslyckad utloggning visar inget fel.** Det fanns inget fel förut heller, bara ett ohanterat avbrott, och briefen förbjuder nya texter. Nu fångas felet: panelen ligger kvar och sidan visar läget som det är.
4. **Bara `ProfileHome` fryses.** Radera-sidan hade redan låsta texter, och sidorna under den syns inte eftersom den täcker dem. Vid inloggning byts innehållet till det nya kontot medan panelen glider ut. Det är rätt innehåll, så jag fryser det inte.

## Provat i simulatorn
Provat i Expo Go på en egen port, 8090, i en tillfällig kopia av repot med automatiska steg och loggning. Kopian är borttagen, port 8081 är orörd och simulatorn är avstängd. Testkontot, ett riktigt e-postkonto, togs bort efteråt.
- **Utloggning med panelen öppnad över den egna profilen:**
  - Före: Hitta-fliken med `profile/[id]` ovanpå.
  - Efter: bara `(tabs)` med Hem vald, och ingen profil kvar.
  - Panelen visade "Anna Test" fryst i hela väntan, cirka 0,5–1,9 s, fast sessionen redan var gäst.
  - Videon visar bilderna ovan: med 400 ms väntan syns ingen egen rörelse, och snackbaren visas över Hem.
- **Misslyckad utloggning:** simulerad med ett fel efter den lokala utloggningen. Panelen låg kvar, frysningen släpptes, sidan visade det verkliga läget (Gäst), `dismissTo` kördes inte och stacken var oförändrad.
- **Radera mina data som gäst** med Sök ovanpå Hitta-fliken:
  - Efter: Hem och snackbaren "Din data är raderad".
  - Under väntan visade Radera-sidan sina texter och en avstängd knapp hela tiden.
- **Inte provat i simulatorn:**
  - Logga in från panelen (Apple och e-post), Radera konto för ett riktigt konto, och dialogrutan vid `not_revoked`.
  - Reservera på en delad lista (teststeg 6). `useRequireAccount` är oförändrad.
  - De här provas på telefonen.

## Kontroller
- `npx tsc --noEmit` och Metro: gröna.
- `npm run check:no-expo`: grön.

## Fynd
- **Mellanläge vid radering:** när sessionen byts har `useSession` en kort stund `isAnonymous: false`, eftersom tomläget saknar session. Det syns inte här, eftersom Radera-sidan har låsta texter och Profil är fryst. Andra skärmar som läser `isAnonymous` under bytet kan däremot blinka till som "konto".
- **"9 Följer" efter misslyckad utloggning:** i det testet visade gästen fortfarande 9 Följer, troligen kvar i appens följ-lista från kontot. Jag har inte undersökt det vidare.
- **Testrester:** simulatorn skapade några anonyma gästkonton i databasen. De rensas som andra gäster.

## Teststeg (telefon)
Som i briefen, punkt 1–6. Var extra uppmärksam på punkt 3: att ingen profilskärm syns efter att panelen har stängts.
