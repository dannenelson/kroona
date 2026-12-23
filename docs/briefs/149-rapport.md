# Brief 149: rapport

Pausa konto (App Store 1.2) och länkarna Integritet · Villkor · Riktlinjer. Byggd 2026-12-23. Två commits: `5ec9b99` del 1 (pausa konto) och del 2 (länkarna), med den här rapporten.

## Vad som gjordes

### Del 1, pausa ett konto
- **Databasen:** migrationen `supabase/migrations/20261223100000_account_pauses.sql` (inte körd). Den innehåller tabellen `private.account_pauses` med historik, hjälpfunktioner, alla regler om vem som ser vad och vem som får göra vad, två nya notistyper och portalens funktioner. Hela tabellen finns nedan.
- **Portalen** (`portal/src/pages/Reports.tsx`, `api.ts`, `styles.css`):
  - **Pausa kontot** på en profil, och för ägaren på en samling. Bekräftelsen säger: "Pausa kontot? Profilen och samlingarna döljs för andra och personen kan inte publicera. Personen får en notis. Dölj olämpliga bilder för sig." Den har ett frivilligt fält för en anteckning (högst 500 tecken).
  - **Häv pausen** finns på samma ställe. Raden "Kontot är pausat sedan … av …" visar också anteckningen.
  - Den nya fliken **Pausade** visar namn, @handle, sedan när, av vem, anteckning och Häv pausen.
  - "· pausad" visas i rapportlistan.
  - Kommentaren överst i `Reports.tsx` är uppdaterad.
  - Knappen visas inte för en Kroona-admin.
- **Appen:**
  - **Läget:** `lib/db/accountPause.ts` (`useAccountPause`, `isAccountPausedNow`) läses om när appen blir aktiv.
  - **Profilpanelen:** raden "Ditt konto är pausat. Andra ser inte din profil eller dina samlingar." med länkarna **Riktlinjer** · **Kontakta oss**. Kontakta oss öppnar mejlappen via `lib/contact.ts`.
  - **Notiserna:** `account_paused` och `account_resumed` med briefens texter och ikonen `warning`.
  - **"Ditt konto är pausat." i stället för nätverksfelet:**
    - Under fältet i Namn, Bio, Användarnamn och Kanaler, med Kontakta oss.
    - I arket Gör profilen publik.
    - På länksidan för en önskelista, med knappen Kontakta oss.
    - I snackbaren med knappen Kontakta oss (`components/usePausedSnackbar.ts`) för växeln Publik profil, profilbilden och omslagsbilden, publika samlingar och andra ändringar via userData, Följ (Profildetalj och kort), Godkänn (Följförfrågningar och Notiser), Dela och Byt länk, och Reservera.
    - Profilbilden och omslagsbilden kontrollerar pausen innan bildväljaren öppnas, så att ingen bild laddas upp i onödan.
- **`npm run db:verify`:** den nya delen "Pausa ett konto (brief 149)". Den hoppas över med ⚠️ tills migrationen är körd. Den testar allt i briefen och i Daniels fyra tillägg; listan står under Teststeg.
- **Dokumentationen:** `fas05-datamodell.md` (ny rad Pausa konto), `wireframes.md` §9, `designsystem.md` §32, `foretagsportal-ia.md` (Rapporter) och `plan.md` (App Store 1.2 avbockad, 149 i steg F, länkarna, och att sidorna för villkor och riktlinjer saknas).

### Del 2, länkarna
- Raden **Integritet · Villkor · Riktlinjer** ovanför versionen i profilpanelen, för gäster och konton:
  - `caption`, `textSecondary`, centrerad, " · " mellan länkarna.
  - Varje länk är en egen knapp med träffytan 44 och öppnas i appens webbläsare som Riktlinjer i Hjälp.
- Adresserna ligger i `lib/policyLinks.ts`, som inte drar in Expo:
  - `PRIVACY_URL`: `https://kroona.com/integritet/`
  - `TERMS_URL`: `https://kroona.com/villkor/`
  - `GUIDELINES_URL`: samma som förut. Den ligger kvar i `lib/guidelinesConfig.ts` och exporteras vidare härifrån.
- Riktlinjer ligger kvar i Hjälp.

## Ändrade funktioner, regler och triggrar

| Objekt | Ny eller ändrad | Vad som ändrades |
|---|---|---|
| `private.account_pauses` | Ny tabell | `user_id`, `paused_at`, `paused_by`, `note` (1–500), `lifted_at`, `lifted_by`. En aktiv paus per person (partiellt unikt index `account_pauses_active`). RLS är på och inga rättigheter finns. |
| `private.is_paused(uuid)` | Ny | Har personen en aktiv paus? |
| `private.paused_for_viewer(uuid)` | Ny | Pausad, och inte den som läser. Används där ägaren själv ska se allt. |
| `private.raise_account_paused()` | Ny | Felet `account_paused` (42501) med detaljen "Ditt konto är pausat." |
| `public.account_pause_state()` | Ny | `{paused, since}` för det egna kontot, utan anteckningen. |
| Policyn "Publika profiler, den egna och följda" (`profiles`) | Ändrad | Andras profil syns inte när den är pausad. |
| `private.can_see_profile` | Ändrad | Inte pausad. |
| `public.profile_view` | Ändrad | Svarar null för andras pausade profil. Följarsiffran räknar inte pausade följare. |
| `public.followers_list` | Ändrad | Pausade följare visas inte. |
| `public.follow_requests_list` | Ändrad | Förfrågningar från pausade visas inte. |
| `public.follow_requests_count` | Ändrad | Räknar som listan: utan pausade, och nu också utan blockerade (tillägg 2). |
| `public.collection_summaries` | Ändrad | Andras samlingar döljs när ägaren är pausad. Ägaren ser sina (tillägg 3). |
| `private.lp_select` (`list_products`) | Ändrad | En samlings produkter döljs när ägaren är pausad. Undantag för ägaren och mottagare av en önskelista (tillägg 3). |
| `public.follow_feed` | Ändrad | Pausade personer syns inte i Följer för andra. |
| `private.followable` | Ändrad | Ingen kan börja följa en pausad person. |
| Policyn "Följa person kräver publik profil" (`follows`) | Ändrad | Samma sak för direkta inserts. |
| `private.check_follow_paused()` och triggern `follows_check_paused` | Nya | `account_paused` när en pausad person själv följer (`new.user_id = auth.uid()`). Det som andra funktioner gör påverkas inte (tillägg 1). |
| `public.follow_person` | Ändrad | Svarar `paused` när den som följer är pausad. |
| `public.approve_follow_request` | Ändrad | Svarar `paused` när den som godkänner är pausad. Svarar `invalid` när den som bett om att följa är pausad, och förfrågan ligger kvar (tillägg 1). |
| `private.accept_requests_when_public` | Ändrad | Hoppar över förfrågningar från pausade; de ligger kvar (tillägg 1). |
| `private.check_profile_moderation` (`profiles_moderation`) | Ändrad | `account_paused` före riktlinjerna, när den pausade gör profilen publik eller ändrar namn, användarnamn, bio, kanaler, profilbild eller omslagsbild. |
| `private.check_collection_moderation` (`collections_moderation`) | Ändrad | `account_paused` när en samling skapas som publik eller görs publik. |
| `public.shared_wishlist` | Ändrad | Svarar null när ägaren är pausad. Mottagarna läser via RLS som förut. |
| `public.wishlist_join` | Ändrad | Svarar `invalid` när ägaren är pausad och `paused` när den som går med är pausad. |
| `public.wishlist_reserve` | Ändrad | Svarar `paused` för en pausad mottagare. |
| `public.wishlist_share_link`, `public.wishlist_rotate_link` | Ändrade | `account_paused` för en pausad ägare. |
| `notifications_type_check` | Ändrad | Nya typer: `account_paused`, `account_resumed`. |
| `private.report_target_summary` | Ändrad | `paused` för en profil och `owner_paused` för en samling. |
| `private.pause_summary(uuid)` | Ny | `{since, note, by_name, by_handle}` för portalen. |
| `public.admin_report` | Ändrad | Profilen får `is_admin` och `pause`. Samlingen får `owner_id`, `owner_is_admin` och `owner_pause`. |
| `public.admin_pause_account(user, note, report_type, report_target)` | Ny | `ok` eller `already`. Inte sig själv och inte en admin. Rapporterna blir åtgärdade och personen får en notis. |
| `public.admin_resume_account(user)` | Ny | `ok` (med notis) eller `not_paused`. |
| `public.admin_paused_accounts()` | Ny | Listan i fliken Pausade. |

Varje omskriven funktion jämfördes rad för rad med den definition som ligger i databasen i dag (`pg_get_functiondef`). Bara de avsedda ändringarna skiljer. Migrationen gick igenom i PGlite: alla 52 satser, med plpgsql-kropparna kompilerade.

## Egna beslut
- **Pausade personer räknas inte** i andras följarlistor och följarsiffror. Följningen ligger kvar och syns igen när pausen hävs. Godkänt av Daniel.
- **Att byta namn eller beskrivning på en samling som redan är publik stoppas inte.** Bara att göra en samling publik stoppas. Samlingen syns ändå inte för andra under pausen. Godkänt av Daniel.
- **Den pausade kan fortfarande:** ta bort följare och neka förfrågningar, sluta följa, avreservera, sluta dela, gå ur en lista och göra profilen privat. Allt det minskar vad som syns.
- **En önskelista som redan är delad** syns som förut för mottagarna, med produkter och reservationer (tillägg 3). Länken svarar som en länk som inte finns (`invalid`) för nya.
- **Felet heter `account_paused` (42501),** i samma stil som `guidelines_required`. Funktioner som svarar med status svarar `paused`.
- **Anteckningen syns bara i portalen.** `account_pause_state()` ger den inte till appen.
- **Kontakta oss** öppnar mejlappen till info@kroona.com (samma adress som i Hjälp, nu i `lib/contact.ts`). Hjälp har kvar sin egen kopia; den byttes inte ut.
- **Bilderna:** pausen kontrolleras innan bildväljaren öppnas. Utan den kontrollen skulle bilden laddas upp och sedan nekas av databasen.
- **Portalen:** knappen Pausa kontot finns också på en samlingsrapport och gäller då ägaren. "Redan pausad" (`already`) åtgärdar ändå rapporterna och säger det. Häv pausen frågar först med "Profilen och samlingarna syns igen och personen kan publicera. Personen får en notis."
- **Länkraden** i del 2 och länkarna under pausraden använder samma lilla komponent, `InlineLinks` i `ProfileHome.tsx`. Den finns bara där, eftersom den inte används på någon annan skärm.

## Fynd
- **Bildfiler som någon redan har adressen till går att öppna under pausen.** Pausen tar bort profilen ur alla svar, men filen i `avatars` ligger kvar på sin publika adress. Olämpliga bilder måste därför döljas för sig med Dölj (brief 145b), som flyttar filen. Portalens bekräftelse säger det: "Dölj olämpliga bilder för sig." (tillägg 4)
- `follow_requests_count` räknade tidigare också blockerade personers förfrågningar, medan listan inte visade dem. Det är rättat i migrationen (tillägg 2).
- Sidorna `https://kroona.com/villkor/` och `https://kroona.com/riktlinjer/` finns inte än. Länkarna ger 404 tills de finns (står i `plan.md`).
- Nätet var ostadigt under arbetet med `db:verify`. Se Kontroller.

## Kontroller
- tsc: godkänd.
- Metro: godkänd.
- `npm run check:no-expo`: godkänd.
- Portalens bygge (`tsc --noEmit && vite build`): godkänt.
- Inget är provat i simulatorn, eftersom pausen kräver migrationen. Raden med länkarna i del 2 är bara kontrollerad med tsc och Metro och finns med i teststegen för telefonen.
- `npm run db:verify`: **inte en enda körning helt grön, på grund av nätet.** Fem körningar:
  - Körning 2, 3 och 4 avbröts av nätfel ("fetch failed" och ECONNRESET), på olika ställen. Körning 4 avbröts innan den nya delen började.
  - Körning 1 och 5 blev klara. Varje körning hade ett ❌ utan felkod (supabase-js ger tom felkod när själva anropet misslyckas): "kan inte skapa en samling åt någon annan" i körning 1 och "sociala kanaler: annat än ett objekt nekas" i körning 5.
  - Båda kontrollerna gick igenom i den andra körningen, så varje kontroll har gått igenom minst en gång.
  - Den nya delen hoppades över med ⚠️ som den ska före migrationen.
  - En anslutning mot databasen höll i två minuter utan avbrott i ett separat test.
  - Kör `npm run db:verify` igen efter migrationen. Ett ❌ utan felkod betyder nätet.

## Daniels kommandon
```
npx supabase db push --remote --yes
npm run db:verify
cd portal && npm run build
```
Ladda sedan upp `portal/dist/` till `portal.kroona.com` på Loopia som förut.

## Teststeg

### Portalen
1. Rapportera en testprofil från appen och öppna rapporten i portalen. Välj **Pausa kontot**. Bekräftelsen ska ha texten med "Dölj olämpliga bilder för sig." och fältet för en anteckning. Skriv en anteckning och välj Ja.
2. Kontrollera att "Kontot är pausat …" visas med anteckningen, att knappen nu heter Häv pausen, att rapporterna är åtgärdade och att rapportlistan visar "· pausad".
3. Öppna fliken **Pausade**. Kontot ska stå där med sedan när, av vem och anteckningen.
4. Öppna en samlingsrapport från samma person. Raden "Ägarens konto är pausat …" och Häv pausen ska visas.
5. Välj Häv pausen i fliken Pausade. Kontot ska försvinna ur listan.
6. Öppna din egen profil, eller en annan admins. Knappen Pausa kontot ska inte visas.

### Telefonen
Pausa testkontot från portalen och använd två konton: den pausade (A) och en annan (B).

1. A: en notis med "Kroona har pausat ditt konto eftersom riktlinjerna inte följdes." och varningsikonen. I profilpanelen visas raden om pausen med Riktlinjer och Kontakta oss. Kontakta oss ska öppna mejlappen.
2. Lägg appen i bakgrunden, pausa eller häv i portalen och öppna appen igen. Raden ska komma eller försvinna utan omstart.
3. A: ändra namnet. Under fältet ska det stå "Ditt konto är pausat." med Kontakta oss. Gör samma sak med användarnamnet, bion och kanalerna.
4. A: slå på Publik profil, byt profilbild, gör en samling publik, följ någon, godkänn en förfrågan, dela en önskelista och reservera i någon annans lista. Varje gång ska snackbaren visa "Ditt konto är pausat." med Kontakta oss, och aldrig nätverksfelet.
5. A: spara en produkt, skapa en privat samling och lägg till en produkt. Det ska fungera. A:s egen Profildetalj och samlingar ska synas som förut.
6. B: A:s profil ska inte finnas, A:s samlingar ska inte synas, och länken till A:s önskelista ska säga "Länken fungerar inte längre". Har B redan A:s lista ska B se den med produkter och reservationer.
7. Häv pausen. A ska få notisen "Ditt konto är inte längre pausat.", och allt ovan ska fungera igen.
8. (Del 2) Gäst och konto: raden Integritet · Villkor · Riktlinjer ska stå ovanför versionen. Integritet ska öppna kroona.com/integritet/ i appens webbläsare. Villkor och Riktlinjer ska ge 404 tills sidorna finns.

### Det `db:verify` testar (efter migrationen)
- **Bara admin:**
  - Bara admin når portalens funktioner, och anon når inte `account_pause_state`.
  - Varken sig själv eller en annan admin kan pausas.
- **Pausa och notisen:**
  - En paus från en rapport åtgärdar rapporterna och ger en notis.
  - En andra paus svarar `already`.
  - Listan i portalen har anteckningen, men det egna läget har den inte.
- **Vad andra ser:**
  - Profilen, `profile_view` och samlingen är dolda för andra men inte för ägaren.
  - `list_products` och `collection_summaries` visar en samling för ägaren och ingen för andra.
  - `shared_wishlist` svarar null och `wishlist_join` svarar `invalid`.
- **Mottagare av en önskelista** behåller listan, raderna, sin reservation och `wishlists_shared_with_me`.
- **Följare och följningar:**
  - Följarsiffran och följarlistan räknar inte den pausade, men följningen ligger kvar.
  - Ingen kan följa den pausade, varken via `follow_person` eller en direkt insert.
- **Förfrågningar från den pausade:**
  - De döljs i listan och i siffran.
  - Godkänn svarar `invalid` och förfrågan ligger kvar.
  - Gör mottagaren sin profil publik blir det inget fel, och förfrågan ligger kvar.
- **Vad den pausade inte kan:**
  - Profilfälten, publik profil och publika samlingar ger `account_paused`.
  - Följ ger `paused`, och en direkt insert i follows ger `account_paused`.
  - Godkänn ger `paused`.
  - Dela och byta länk nekas.
  - Gå med och reservera ger `paused`.
- **Vad den pausade kan:** spara produkter, ha en privat lista, lägga till produkter, avreservera, bläddra och läsa sin profil.
- **Häv pausen:** notisen, raden i historiken, allt tillbaka, förfrågan syns igen, personen kan publicera och dela, och andra kan följa.

## Efter migrationen: db:verify tåligt mot nätet (2026-12-23)

Daniel körde migrationen. `db:verify` gav då fyra ❌. Ändringarna nedan gäller bara skripten. Ingen migration är ändrad, och inget som en kontroll kräver för att bli godkänd är ändrat.

**Ändrat i skripten:**
- **`scripts/lib/retry-fetch.ts` (ny):**
  - En gemensam fetch för testets Supabase-klienter (`noSession`, med `global.fetch`).
  - Används i `verify-db.ts`, `verify-fields.ts`, `verify-home.ts`, `verify-images.ts`, `verify-list.ts`, `verify-match.ts`, `verify-wishlists.ts` och `lib/test-guest.ts`.
  - Fetch försöker igen högst tre gånger, med 0,4, 0,8 och 1,2 sekunders väntan, och bara när själva anropet kastar ett nätfel (till exempel "fetch failed" eller ECONNRESET). Ett svar från servern försöks aldrig igen, inte heller ett felsvar.
  - Varje omförsök ger en ⚠️-rad, och antalet omförsök skrivs ut i slutet.
  - Provat mot påhittade nätfel: två nätfel följda av ett svar, ett felsvar (inget omförsök), ett annat fel (kastas direkt) och fyra nätfel (ger upp efter tre).
- **Förberedelserna** i delarna om följförfrågningar, dolda bilder och pausa konto kontrolleras nu:
  - Ett steg som misslyckas ger ett eget ❌ ("förberedelse: …") med felets text. Ett steg som går igenom skrivs inte ut.
  - "Finns redan" (23505, eller 409 från Storage) räknas som gjort, eftersom ett omförsök kan ge det när det första anropet ändå gick fram.
  - `wishlist_join` får svara `joined` eller `already`, och `follow_person` `ok` eller `already` där ett omförsök kan ge det.

**De fyra ❌:**
- **Neka** och **byter ägaren bilden:** gick igenom i nästa körning, utan omförsök. Det var tappade anrop i förberedelserna (troligen `follow_person` före Neka).
- **Pausa: samlingens produkter** och **häv pausen: … som förut:** ett **riktigt fel, i testet och inte i migrationen.**
  - Pausdelen valde produkter med `products … limit(1)` utan ordning, och fick två produkter från Testbutiken. Appen döljer dem (brief 95), så de finns inte i `private.product_list`.
  - Därför räknade `list_products` och `collection_summaries` 0 för samlingen, för alla och även utan paus.
  - Rättat: testet väljer två produkter ur `private.product_list`. Kravet är oförändrat: ägaren ser 1 och andra 0 under pausen, och alla ser 1 efter.

**Resultat:**
- `npm run db:verify` är helt grön (exit 0), med "Alla kontroller gick igenom." och "Inga omförsök vid nätfel.".
- Alla 25 kontroller för pausen går igenom.
- Den enda ⚠️-raden är "länk som service role: INTE KONTROLLERAT (ingen önskelista utan aktiv länk)". Den hoppas över på samma sätt som före den här ändringen.

**Kvar:** pg-anslutningen (`ECONNRESET` på `Client`) har inga omförsök. Den avbröt två körningar före migrationen. Det ingick inte i uppdraget och är inte ändrat.
