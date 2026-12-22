# Rapport brief 145: rapportera, blockera, ordfilter, Kontakta oss och riktlinjer

*2026-12-22. Migrationen är skriven men inte körd.*

## Kör (Daniel)

```
npx supabase db push --remote --yes
npm run db:verify
```

Ladda sedan upp portalen till `portal.kroona.com` på Loopia: hela innehållet i `portal/dist/` (`index.html` och mappen `assets/`, med `index-*.js`, `index-*.css` och typsnitten). Den gamla `assets/index-*.js` och `index-*.css` kan tas bort.

## Vad som gjordes

### Databasen (`supabase/migrations/20261222150000_moderation.sql`)
- **Ordfilter:**
  - `private.banned_words (word, in_handles)` och `private.text_normalize` (gemener; 0→o 1→i 3→e 4→a 5→s 7→t @→a $→s; å/ä/ö kvar).
  - `private.has_banned_word` jämför hela ord.
  - Triggrarna `profiles_check_words` (namn, bio), `collections_check_words` (namn, beskrivning) och `collection_items_check_words` (anteckning) ger `banned_words` (23514), bara för `anon` och `authenticated`.
  - `handle_reserved` räknar också användarnamn med ett ord ur listan, så `handle_available` svarar `taken`.
- **Riktlinjer:**
  - `profiles.guidelines_accepted_at` och `guidelines_version`, satta via `accept_guidelines(version)`.
  - Triggern `profiles_moderation` stoppar publicering utan godkännande av den aktuella versionen (`guidelines_required`, 42501). Det gäller att göra profilen publik eller ändra namn, användarnamn, bio, kanaler eller bilder.
  - `collections_moderation` gör samma sak när en samling görs publik.
  - Användaren kan inte skriva kolumnerna för riktlinjerna eller dölj-flaggorna själv.
- **Blockera:**
  - Tabellen `blocks` och funktionerna `block_user`, `unblock_user` och `blocked_list`.
  - `private.blocked_between` gäller åt båda hållen i: policyn på `profiles`, `can_see_profile`, policyerna på `collections`, den restriktiva regeln på `follows`, `followable`, `follow_requests_list`, `followers_list`, `profile_view` (svarar null) och `wishlist_join` (`invalid`).
- **Rapportera:**
  - Tabellen `reports`. RLS är på utan regler, och `anon` och `authenticated` har inga rättigheter.
  - Partiellt unikt index: en öppen rapport per rapportör och mål.
  - Funktionen `report_content`.
- **Dölj:**
  - Flaggor per del på `profiles` och `collections`.
  - Det dolda flyttas till `private.hidden_content` och ägaren läser det med `own_hidden_content()`.
  - Notistypen `moderation_hidden`.
  - Portalens funktioner: `admin_reports`, `admin_report`, `admin_dismiss_reports`, `admin_hide_profile_part`, `admin_hide_collection` och `admin_show_collection`.
- **Funktioner som skrivits om:** `profile_view` (Daniels rättade version), `wishlist_join`, `can_see_profile`, `followable`, `follow_requests_list` och `followers_list`. Utöver blockeringen och dölj-flaggan är de oförändrade; jag har jämfört dem rad för rad med originalen.

### Appen
- **⋯ och Rapportera:**
  - ⋯ på andras profiler med Rapportera · Blockera (`components/moderation/useModerationMenu.ts`). Gäster får inloggningsarket först.
  - Rapportera sist i menyn på andras användarsamlingar. Samlingen får `dbId` och `ownerUserId` från `COLLECTION_SELECT`.
  - Arket "Vad är fel?" (`components/moderation/ReportStep.tsx`).
- **Blockera:**
  - Bekräftelse med Alert. Efter en blockering går man tillbaka.
  - Integritet › Blockerade (`components/profile/BlockedPage.tsx`) med Häv blockering.
- **Ordfiltret och riktlinjerna i fälten:**
  - Namn, Bio, Användarnamn och Kanaler visar felet under fältet.
  - Samlingar och anteckningar visar felet i snackbaren via `reportUserDataError`. Den optimistiska ändringen rullas tillbaka som förut.
- **Hjälp:** Kontakta oss (`mailto:info@kroona.com`), Riktlinjer och hjälptexten.
- **Riktlinjer:**
  - `lib/guidelines.ts` har `GUIDELINES_URL` och `GUIDELINES_VERSION`.
  - Raden med länk i inloggningsarket.
  - `accept_guidelines` anropas i `finish()` när kontot blir riktigt.
  - Arket "Kroonas riktlinjer" vid start (`components/auth/GuidelinesGate.tsx`).
- **Dolt innehåll:**
  - Ägaren ser originalet. Den egna profilen har en rad per dold del.
  - En dold samling får raden "Dold av Kroona. Den bröt mot riktlinjerna." i stället för bylinen.
  - Notistexten för `moderation_hidden`.

### Portalen
- **Rapporter** (`portal/src/pages/Reports.tsx`) ligger i menyn efter Köp och provision.
- **Listan:** grupperad per mål, med flikarna Öppna och Hanterade.
- **En rapport:** innehållet, rapporterna och åtgärderna Avfärda, Dölj per del eller hela samlingen, och Visa igen. Varje åtgärd bekräftas på en rad.

### Docs
- `fas05-datamodell.md`: fem rader i Tillägg vid bygget.
- `foretagsportal-ia.md`: Rapporter, och att avstängning inte finns än.
- `designsystem.md` §32.
- `wireframes.md` §9: Hjälp och Blockerade.
- `plan.md`.
- Två fynd i `144b-rapport.md`.

### `db:verify`
- `newPermanent` godkänner riktlinjerna, annars faller de befintliga kontrollerna som ändrar profiler. `{ guidelines: false }` ger ett konto utan godkännande.
- En ny del, `checkModerationInDb`, kontrollerar:
  - **Riktlinjer:** utan godkännande ingen publicering, men spara privat går. Godkännandet kan inte skrivas direkt. Fel version nekas. En gäst nekas.
  - **Ordfiltret:** varje fält, användarnamn, och att vanliga ord som liknar ord i listan går igenom.
  - **Rapportera:** en gång per mål, Annat kräver text, inte sig själv, inte Kroonas samlingar, inte som gäst. Ingen läser eller skriver rapporter direkt, och portalens lista kräver admin.
  - **Blockera:** följningar, mottagare och reservationer försvinner utan notis. Profil, profilsida och samlingar är osynliga åt båda hållen. Det går inte att följa, inte heller direkt i tabellen, och join nekas. Häv blockering fungerar.
  - **Dölj:** andra ser inte det dolda, ägaren ser det och får en notis per del, och rapporterna blir actioned. Ägaren kan inte visa en dold samling själv. En ändring tar bort flaggan för profildelen. Visa igen och Avfärda fungerar.
- Före migrationen hoppas delen över med en varning.

## Beslut jag tog själv
- **Ordlistan:**
  - 87 ord: svenska och engelska sexuella och grova ord samt slurs, med böjningar.
  - Jag tog inte med milda svordomar ("jävla", "fan", "shit") eller ord som också är vanliga ord: svenskans "slut", engelskans "chink" och "fag", "dick", "cock", "pussy" och "bög". "Bögjävel" är med.
  - Daniel går igenom listan: `insert`/`delete` i `private.banned_words`.
- **Användarnamn:** ett ord ur listan räknas om det är hela namnet. 16 entydiga ord (`in_handles`, t.ex. fuck, cunt, nigger, fitta, knulla) räknas också som del av namnet. Annars hade t.ex. "grapes" stoppats av "rape".
- **Hur dölj ser ut för ägaren:**
  - Ägaren ser sitt original som förut, inte "Användare" eller ett tomt fält, plus en rad per dold del på den egna profilen ("Bio: Dold av Kroona. Den bröt mot riktlinjerna. Riktlinjer").
  - Profilpanelen och fälten under Inställningar visar originalet utan raden.
  - En dold samling visar raden i stället för bylinen. Den syns inte för mottagare av en delad önskelista heller.
- **Dölj i databasen:** det dolda flyttas till en privat tabell och kolumnen töms. Briefen säger bara "flagga", men med bara en flagga hade texten fortfarande gått att läsa via API:t.
- **Var arket för riktlinjerna visas:**
  - En gång per start, över appen, för riktiga konton där profilen saknar godkännande eller har en äldre version.
  - Nya konton godkänner i inloggningsarket och ser det inte. Misslyckas godkännandet vid inloggningen visas arket vid nästa start.
  - Arket kan stängas; då kan man inte publicera förrän man har godkänt. Felet visas där man försöker.
- **Gräns för ⋯ och Rapportera:**
  - ⋯ på profilen finns för alla andras profiler, även de påhittade personerna.
  - Rapportera på samlingar finns bara när ägaren är en användare och inte man själv.
  - Blockera finns bara på profilen, som i briefen.
- **Snackbarer:** "Tack. Vi tittar på det." (`flag`), "@x är blockerad" och "Blockeringen av @x är hävd" (`slash`). Briefen säger "arket stängs", och jag visade tacket i snackbaren.
- **Hjälp:** raderna saknar ikon, som raderna under Inställningar.
- **Notisen om dölj** leder ingenstans när man trycker. Grammatik: "ditt visningsnamn … eftersom det", "din bio/profilbild/omslagsbild/samling <namn> … eftersom den".
- **Portalen:** Dölj per del finns bara för delar som har innehåll. Hela samlingen döljs med knappen i sidhuvudet. Avfärda finns bara när det finns öppna rapporter.

## Fynd
- **Bildfilen ligger kvar** i lagringen när profilbilden eller omslagsbilden döljs. Bara adressen tas bort ur profilen, så den som redan har adressen kan fortfarande öppna bilden. Den tas bort när ägaren byter bild eller raderar kontot. *Åtgärdat i brief 145b (`145b-rapport.md`).*
- **Publik profil-växeln:** när riktlinjerna saknas visar den nätverksfelet ("Det gick inte …") i stället för texten om riktlinjerna. Det händer bara om man har stängt arket vid start. *Åtgärdat i brief 145b.*
- **Fel i min kod, rättat av Daniel: `db:verify` kraschade på `__DEV__`.** `scripts/verify-db.ts` importerade `GUIDELINES_VERSION` från `lib/guidelines.ts`, som drar in `expo-web-browser`, och Expo kräver Metro. Daniel flyttade adressen och versionen till `lib/guidelinesConfig.ts` (utan beroenden), och `lib/guidelines.ts` exporterar dem därifrån. I brief 145b kom `npm run check:no-expo` (`scripts/check-no-expo.ts`) till: den följer alla importer från `scripts/` och stannar om någon fil drar in Expo. Inga skript gör det i dag. Committat med brief 145b.
- **Fel i mina kontroller, rättat av Daniel i `scripts/verify-db.ts`:**
  - Testkontot i den äldre kontrollen "kan ändra sin profil" (skapat med lösenord, inte med `newPermanent`) hade inte godkänt riktlinjerna, så profiländringen nekades. Kontot godkänner nu riktlinjerna efter inloggningen.
  - I blockera-kontrollen castades bara summornas sista term till `int`, så summan kom tillbaka som text ("5"), och jämförelsen med 5 föll. Nu castas hela summan.
  - Committat med brief 145b.
- **Fel i ordfiltret, rättat av Daniel (`20261222160000_text_normalize_invisible`):** osynliga tecken (mjukt bindestreck, nollbreddstecken) delade ett ord i två, så "Hora­zio" med ett mjukt bindestreck stoppades som "hora". Omvänt kunde ett grovt ord smugglas förbi med ett osynligt tecken i mitten. `text_normalize` tar nu bort tecknen före kontrollen. Committat med brief 145b.
- **Testat lokalt:** migrationen kördes i PGlite i minnet mot ett förenklat schema, med funktionstester för riktlinjerna, ordfiltret, rapporter, blockering och dölj. Alla gav rätt svar. Det ersätter inte `db:verify` mot Supabase.
- **Utanför briefen:** för rapporter om samlingar som Kroona-admin har hanterat visas samlingens nuvarande namn, inte namnet när den rapporterades.

## Teststeg

**Expo Go, två riktiga konton A och B, efter migrationen**
1. A loggar in på nytt. Inloggningsarket har raden om riktlinjerna, och länken öppnar kroona.com/riktlinjer/ (sidan finns inte än).
2. Ett befintligt konto som inte har godkänt: vid start visas arket "Kroonas riktlinjer". Tryck Godkänn. Arket visas inte vid nästa start.
3. Bio "Jag är en h0ra" ger "Texten innehåller ord som inte är tillåtna." under fältet. Visningsnamnet "Fuck" ger samma fel. Användarnamnet "fuckyou1" ger Upptaget.
4. Skapa en samling som heter "Kuk". Snackbaren visar felet och samlingen försvinner.
5. B öppnar A:s profil › ⋯ › Rapportera › Spam › Skicka. Snackbaren säger "Tack. Vi tittar på det.". Gör samma sak en gång till: samma tack.
6. B öppnar en av A:s publika samlingar › ⋯. Rapportera står sist.
7. A och B följer varandra. B › ⋯ › Blockera på A:s profil, och bekräfta. B kommer tillbaka och A:s profil finns inte längre för B. A ser inte B:s profil heller, och ingen av dem följer den andra. A har ingen notis.
8. B › Inställningar › Integritet: raden Blockerade har värdet 1. Häv blockering och bekräfta. Profilen syns igen, men följningen kommer inte tillbaka.
9. Hjälp: Kontakta oss öppnar mejlappen till info@kroona.com, och Riktlinjer öppnar webbläsaren.

**Portalen (lokalt med `npm run dev` i `portal/`, eller efter uppladdning)**
1. Kroona-admin › Rapporter visar B:s rapport om A under Öppna.
2. Öppna rapporten. Dölj bion och bekräfta. A får notisen "Kroona har dolt din bio eftersom den bröt mot riktlinjerna." och ser raden "Bio: Dold av Kroona …" på sin profil. B ser ingen bio. Rapporten ligger under Hanterade.
3. A ändrar bion. Raden försvinner och B ser den nya bion.
4. Rapportera en samling, öppna rapporten i portalen och tryck Dölj samlingen. A ser raden "Dold av Kroona …" på samlingen, och B ser inte samlingen. Visa igen gör den synlig.
5. Avfärda på en annan rapport flyttar den till Hanterade, med statusen Avfärdad.
