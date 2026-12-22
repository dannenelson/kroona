# Brief 145: rapportera, blockera, ordfilter, Kontakta oss och riktlinjer

*Från Claude (designtråden), 2026-12-22. Krav i App Store 1.2 för appar med innehåll från användare. Beslut Daniel 2026-12-21–22 (`spec-forslag.md` H5). Design i `wireframes.md` §4 (⋯ på andras profiler) och §9 (Integritet › Blockerade). Bygger på 144a–b. Fas 0.5, före release.*

**Mål:** en användare kan rapportera en profil eller samling och blockera en annan användare. Grova ord stoppas i det man skriver. Hjälp har Kontakta oss. Den som skaffar ett riktigt konto godkänner riktlinjerna. Kroona-admin går igenom rapporter i portalen och kan dölja innehåll.

## Läs först
- `docs/spec-forslag.md` H3–H5, `docs/wireframes.md` §4 och §9.
- `docs/briefs/144a-rapport.md` och `144b-rapport.md` (funktionen för profilsidan, policyerna för följare och samlingar, notistyperna).
- `supabase/migrations/20261218100000_shared_wishlists.sql` (mottagare, reservationer, `wishlist_join`, notiser), `20261215210000_display_name.sql` och `20261221140000_profile_top.sql` (triggrar som validerar text), `20261222090000_handle_rules.sql`.
- `app/profile/[id].tsx`, `app/collection/[id].tsx` (⋯ för andras samlingar), `components/profile/HelpPage.tsx`, inloggningsarket (`components/auth/`).
- `portal/` (Vite, `src/pages/`, `api.ts`, `auth.tsx`) och `docs/foretagsportal-ia.md`.

## Gör

### 1. Rapportera
- **Var:** ⋯ på andras profiler (ny meny: Rapportera · Blockera) och på andras samlingar (lägg till Rapportera i den befintliga menyn). Aldrig på egna, på Kroonas eller företagens samlingar.
- **Arket "Rapportera":** rubriken "Vad är fel?", fyra val: **Olämpligt innehåll · Spam eller bedrägeri · Utger sig för att vara någon annan · Annat**. Annat öppnar ett fält (högst 500 tecken, frivilligt för övriga val). Knappen Skicka. Därefter "Tack. Vi tittar på det." och arket stängs.
- **Databas:** tabellen `reports` (rapportör, typ `profile`/`collection`, mål-id, orsak, text, tid, status `open`/`dismissed`/`actioned`, hanterad av, hanterad tid). Unik per rapportör och mål medan den är öppen; en andra rapport på samma ger `already` och samma tack. Riktigt konto krävs. Ingen kan läsa andras rapporter; rapportören läser inte heller sina. Skrivs via en funktion.

### 2. Blockera
- **Var:** ⋯ på andras profiler. Bekräftelse: "Blockera @x? Ni slutar följa varandra, och @x kan inte se din profil eller be om att följa dig. @x får inte veta det." Knapparna Blockera (`danger`) och Avbryt.
- **Databas:** tabellen `blocks (blocker_id, blocked_id, created_at)`. Funktionen `block_user` gör i en transaktion:
  - tar bort följningar åt båda hållen och förfrågningar åt båda hållen (och deras notiser),
  - tar bort den blockerade som mottagare av blockerarens önskelistor och hens reservationer där (utan notis), och omvänt blockeraren från den blockerades listor,
  - tar bort följnotiser mellan dem.
- **Åt båda hållen, så länge blockeringen finns:** de ser inte varandras profiler (funktionen för profilsidan svarar som för en profil som inte finns) eller samlingar (policyerna), kan inte följa eller be om att följa, och `wishlist_join` med den andras länk svarar `invalid`. Blockerade syns inte i varandras listor över följare och förfrågningar.
- **Integritet › Blockerade:** raden (värdet antal, bara när det finns några) och en lista med avatar, namn, @handle och **Häv blockering** (bekräftelse "Häva blockeringen av @x? Ni följer inte varandra igen av er själva."). Funktionen `unblock_user`.
- Den blockerade får aldrig veta något: inga notiser, och för hen ser det ut som att profilen inte finns.

### 3. Ordfilter
- En ordlista i schemat `private` (svenska och engelska grova ord, slurs och sexuella ord; håll den kort och tydlig, Daniel går igenom den). Matchning på hela ord efter normalisering (gemener, å/ä/ö kvar, siffror som ofta ersätter bokstäver i grova ord får normaliseras om det är enkelt).
- Kontrollera i triggrarna som redan validerar text: visningsnamn, användarnamn, bio, samlingars och önskelistors namn och beskrivning, och kommentaren på önskelistrader. Felkoden 23514 med ett eget meddelande; appen visar **"Texten innehåller ord som inte är tillåtna."** under fältet.
- Gäller ändringar via API:t (inte seed eller service role), som övriga textkontroller.
- Användarnamn som innehåller ett ord ur listan räknas som reserverade (`handle_available` → `taken`).

### 4. Kontakta oss i Hjälp
Ersätt platshållaren i `HelpPage`: en grupperad rad **Kontakta oss** med värdet `info@kroona.com` som öppnar mejlappen (`mailto:`), och under den raden **Riktlinjer** (öppnar länken i punkt 5). Hjälptext överst: "Har du frågor, eller vill du anmäla något? Mejla oss, så svarar vi så snart vi kan."

### 5. Godkänn riktlinjer
- **Länk:** en konstant `GUIDELINES_URL = 'https://kroona.com/riktlinjer/'` i appens konfiguration. Sidan finns inte än; den skrivs separat (`plan.md`). Öppnas i appens webbläsare.
- **Inloggningsarket:** under knapparna raden "Genom att skapa ett konto godkänner du Kroonas **riktlinjer**." med länk. Godkännandet sparas när kontot blir riktigt: `profiles.guidelines_accepted_at` och `guidelines_version` (text, i dag `'2026-12'`).
- **Befintliga riktiga konton** utan godkännande, eller med äldre version: ett ark en gång vid start, "Kroonas riktlinjer", kort text och knapparna **Godkänn** och **Läs riktlinjerna**. Tills det är godkänt kan kontot inte publicera något (göra profil eller samling publik, ändra bio, namn, användarnamn, bilder). Läsa och spara fungerar.
- `db:verify`: ett konto utan godkännande kan inte publicera.

### 6. Portalen: Kroona-admin › Rapporter
- Ny sida i `portal/` under Kroona-admin, i navigeringen efter Köp och provision. Bara Kroona-admin.
- **Listan:** öppna rapporter grupperade per mål, nyast först: typ, målets namn och @handle eller samlingens namn, antal rapporter, orsaker, senaste tid. Filter Öppna / Hanterade.
- **En rapport:** det rapporterade innehållet (namn, @handle, avatar, omslagsbild, bio, kanaler; för en samling namn, beskrivning, omslag och de första produkterna), alla rapporter med orsak och text, och åtgärderna:
  - **Avfärda** (status `dismissed` på målets öppna rapporter).
  - **Dölj**, per del: bio, profilbild, omslagsbild, visningsnamn (ersätts med "Användare"), eller hela samlingen. Status `actioned`.
- **Dölj i databasen:** en flagga per del med tid och admin (`profiles.bio_hidden_at` osv., `collections.hidden_by_kroona_at`). Dolt innehåll visas inte för någon annan än ägaren. Ägaren ser en rad vid det dolda: **"Dold av Kroona. Den bröt mot riktlinjerna."** med länk till riktlinjerna. Ändrar ägaren den dolda delen tas flaggan för den delen bort (den nya texten eller bilden går igenom ordfiltret och kan rapporteras igen). En dold samling blir kvar dold tills admin visar den igen (knappen **Visa igen** på rapporten).
- **Notis till ägaren:** ny typ `moderation_hidden`: "Kroona har dolt din <bio/profilbild/…> eftersom den bröt mot riktlinjerna."
- **Ingen avstängning av konton.** Skriv i rapporten och i `foretagsportal-ia.md` att pausat konto, varningar och permanent avstängning kommer senare (idébanken).

### 7. Docs
- `fas05-datamodell.md`: `reports`, `blocks`, ordlistan, riktlinjerna och dölj-flaggorna (rader i "Tillägg vid bygget").
- `foretagsportal-ia.md`: sidan Rapporter och vad som inte finns än.
- `designsystem.md`: Rapportera-arket, bekräftelsen för Blockera och raden "Dold av Kroona".
- `wireframes.md` §9: Hjälp med Kontakta oss och Riktlinjer, i stället för platshållaren.
- `plan.md`: 145 klar.

## Inte i den här briefen
- Själva texten i riktlinjerna och sidan på kroona.com.
- Pausat konto, varningar, permanent avstängning.
- Granskning av bilder i förväg.

## Verifiera
- `npx tsc --noEmit`, Metro-check, `npm run db:verify` (efter att Daniel kört migrationen) och portalens bygge.
- `db:verify`: rapportera (en gång, gäst nekas, ingen kan läsa andras), blockera (följningar, förfrågningar, mottagare och reservationer borta; profil och samlingar osynliga åt båda hållen; join med länk nekas; häv blockering), ordfiltret i varje fält, dölj (andra ser inte, ägaren ser, ändring tar bort flaggan för profildelar), riktlinjer (utan godkännande ingen publicering).
- Teststeg för Expo Go med två konton och för portalen.

## Rapport och commit
- Skriv migrationen men kör den inte. Daniel kör den själv, ett kommando per rad i rapporten.
- `docs/briefs/145-rapport.md`: vad som gjordes, **alla beslut du tog själv** (bl.a. ordlistan, hur dölj ser ut för ägaren, var arket för riktlinjerna visas), fynd, teststeg.
- Committa och pusha när tsc, Metro och portalens bygge är gröna. Ta med den här briefen och de ändrade `docs/plan.md`.
- Portalen publiceras på Loopia av Daniel; skriv vilka filer som ska upp.
