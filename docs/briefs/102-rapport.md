# Rapport brief 102: portalen, del 1 (Källor och inläsningar, Kategorimappning)

Klar 2026-12-04. Commiten `4a7872e` (brief 102 och design.md §12) pushades först.

**Kvar för dig:** publiceringen på Loopia (se nedan). Adminflaggan sattes 2026-12-04 med en SQL-sats (ingen migration) på kontot daniel@kroona.com, när kontot fanns. Det är nu den enda Kroona-admin.

## Vad som gjordes

### Databasen
| Migration | Innehåll |
|---|---|
| `20261204085912_portal_admin.sql` | Admin-funktionerna, `import_run_events`, nya kolumner på `import_runs` och `category_mappings` |
| `20261204085913_portal_run_events.sql` | `import_apply`, `recompute_fields` och `import_finish` skriver händelser |

- **Läsfunktioner:** `admin_sources`, `admin_runs`, `admin_run`, `admin_run_events`, `admin_run_errors`, `admin_unmapped`, `admin_mappings` och `admin_category_tree`.
  - Alla är `security definer` och börjar med samma kontroll som matchningskön (Kroona-admin, service role eller en direkt anslutning som Studio). Annars ger de `42501`.
  - Anon har ingen rätt att köra dem, och `authenticated` får inga tabellrättigheter.
  - De returnerar bara säkra kolumner. Om källan hämtas från nätverket eller från Storage visas, men aldrig `url_secret` eller hemlighetens namn.
- **`admin_whoami`:** svarar bara på om den inloggade är admin.
- **Skrivfunktioner:**
  - `admin_mapping_set(källa, prefix, kategori)`: kategorin anges som slug, eller null för "hoppa över". Bara blad får väljas.
  - `admin_mapping_delete(id)`.
  - Vem och när sparas på regeln (`category_mappings.updated_by` och `updated_at`).
- **Körningens händelser (`import_run_events`):**
  - `import_apply` skriver nya produkter.
  - `recompute_fields` skriver ändrade synliga värden, med förut, nu och vinnande källa. Bilder räknas som ett fält, med antal före och efter.
  - `import_finish` skriver utgångna erbjudanden.
  - Högst 500 händelser per sort och körning. Den nya räknaren `import_runs.changed_values` räknar alla ändrade värden.
  - Bara framåt: äldre körningar visar "inga händelser".
- **`import_runs.updated_at`** (sätts av en trigger) visar om en körning står still.

### Kategorimappningen: databasen är master
- **`db:seed`** skriver mappningsfilens regler bara för en källa som saknar regler helt (din ändring). Det sker i `scripts/lib/seed-mappings.ts`.
- **Mappningsfilerna** har en kommentar överst om att de bara är startvärden. Rader som börjar med `#` hoppas över.
- **`fas05-datamodell.md`** (Kategoriträdet) är uppdaterad.

### `import-feed` (deployad)
- **CORS:** bara `https://portal.kroona.com`, `http://localhost:5173` och `http://127.0.0.1:5173`. Skripten berörs inte.
- **409** om källan redan har en körning som ändrats de senaste 15 minuterna.
- En körning som fallerat kan fortsättas där den stannade.

### Portalen (`portal/`)
- **Paket:** Vite 8, React 19.3, TypeScript, `@supabase/supabase-js` 2.120.0 (samma som appen), TanStack Query och `react-router` 7. Inget komponentbibliotek.
- **Inloggning:** e-postkod (`signInWithOtp` med `shouldCreateUser: false`, sedan `verifyOtp`). Ett konto som inte är admin ser "Du har inte åtkomst" med Logga ut.
- **Ram enligt §12:**
  - Logotyp, "Portal", rubriken Kroona-admin och två menyrader.
  - "Senare" med fyra gråa rader som inte är klickbara.
  - Temaväxlare (Ljust, Mörkt, System) sparad i `localStorage`, och inloggad användare med Logga ut.
  - Under 900 px ligger menyn ovanför innehållet.
- **Skärmarna:**
  - **Källor och inläsningar (`/`):**
    - Tabellen Källor med **Läs in nu** (primärknapp bara för en synlig källa) och **Visa körning**.
    - Fas och förlopp visas i raden, fel med **Försök igen**.
    - Senaste körningar med filter per källa, och förklaringen av Överhoppade.
  - **En inläsning (`/korning/:id`):**
    - Brödsmula, rubrik, status och format, **Läs in igen** och **Fortsätt körningen**.
    - Åtta räknarkort.
    - Nya produkter som rutnät.
    - Ändrade produktvärden och Utgångna (med antal som sparat produkten).
    - Fel per feltyp, med en mening om hur felet rättas, **Visa raderna** och **Mappa kategorin**.
    - Tomma lägen har en kort mening.
  - **Kategorimappning (`/kategorier?kalla=…&vy=…`):**
    - Källpillar med antal som saknar mappning.
    - Saknar mappning, med prefix som kan kortas, en sökbar väljare för trädet (bara blad, plus "Hoppa över") och Spara.
    - Alla regler och Överhoppade, med sök, Ny regel, Ändra och Ta bort. Ta bort bekräftas i raden, inte med en webbläsardialog.
- **Publicering:** `public/.htaccess` gör HTTPS-omdirigering, skickar alla vägar till `index.html`, sätter säkerhetsrubriker och cache.

### Testdata och kontroller
- **`testbutiken-v4.csv`** = v3 med tre ändringar:
  - en ny rad: Bricka Test
  - en borttagen rad: Ljuslykta Test (`TB-2001`)
  - en ändrad beskrivning: Matta Test

  Raderna med okänd kategori och saknat pris ligger kvar som fel. `feed:verify` förutsätter nu v1 → v3, Testmärket och sist v4, och alla tidigare kontroller går igenom.
- **Nytt `npm run portal:verify`:**
  - Anon och testgästen får inget ur de tio admin-funktionerna (`42501`).
  - `admin_whoami` svarar nej för en vanlig användare, och vanliga användare kan inte läsa tabellerna.
  - Ingen admin-funktion returnerar `url_secret` eller hemlighetens namn.
  - Körningen skrev nya, ändrade och utgångna, och räknarna stämmer med händelserna.
  - En mappning satt med `admin_mapping_set` används i nästa körning. Skriptet startar en egen körning till och med scan och tar sedan bort den, så att inga produkter ändras.
  - En regel som tagits bort i portalen kommer inte tillbaka efter seedens mappningssteg, och en ändrad regel skrivs inte över.
  - CORS ger bara svar till portalen och localhost.

## Verifiering
- `db push` och `migration list` stämmer, och `import-feed` är deployad.
- **Kontrollerna:** `portal:verify`, `feed:verify` och `db:verify` visar bara ✅.
- **Bygget:** tsc är rent i appen och i `portal/`, `npm run build` i `portal/` går utan fel och Metro startar.
- **Ingen hemlighet i bundeln:** service role-nyckeln och databaslösenordet finns inte i den byggda JavaScript-filen.
- **Webbläsarprovet** med ett tillfälligt testkonto i systemets Chrome (headless via playwright-core i scratchpad, inte i repot). Chrome-tillägget var inte anslutet.
  1. Testkontot utan adminflagga loggade in med e-postkod och såg "Du har inte åtkomst".
  2. Med flaggan startades **Läs in nu** för Testbutiken (v4) från portalen. Körningen gick klart på 6 s, och En inläsning visade 1 ny produkt (Bricka Test), 1 ändrat värde (Mattans beskrivning), 1 utgånget erbjudande (Ljuslyktan) och 2 fel (okänd kategori, pris saknas).
  3. Kategorimappning: regeln Leksaker sparades med väljaren via tangentbordet (pil och Enter). Raden visade "Mappad, gäller från nästa inläsning", och regeln togs sedan bort via Ta bort.
  4. **Fortsätt körningen:** en körning startades från ett skript och stannade efter första steget. Den fortsattes från portalen och gick klart.
  5. Ljust och mörkt läge, tangentbordsfokus (synlig ring) och ett fönster på 760 px provades.
- **Testkontot och dess profil är borttagna.** `auth.users` och `profiles` har 0 rader för kontot, och koden och webbläsarprofilen i scratchpad är raderade.

**Rättat under provet:**
- Åtgärdsceller och titelceller hade `display: flex` direkt på `td`, vilket bröt tabellens linjer.
- "1 rader" ändrades till "1 rad".
- Tiden radbröts i smalt fönster.
- Fortsätt körningen var dold i 15 minuter efter att fliken stängts. Knappen visas nu alltid när körningen inte är klar, och 15-minutersregeln gäller bara spärren mot en ny körning.

## Mina beslut (godkända i planen, plus det som tillkom)
1. **Funktioner i stället för RLS** för allt portalen läser och skriver. RLS styr rader, inte kolumner, och `sources` har kolumnen med hemligheten.
2. **Händelsetabellen** har högst 500 händelser per sort och körning, och den nya räknaren `changed_values`. Ändringar på en produkt som körningen själv skapade loggas inte (den syns som ny).
3. **Färger, typsnitt och ikoner:**
   - Portalen importerar `theme/colors.ts`, `spacing.ts`, `radius.ts` och `typography.ts` direkt och skriver CSS-variabler för ljust och mörkt tema.
   - Typsnitten kommer ur expo-google-fonts-paketen i repots `node_modules` och kopieras in i `dist`, så inga externa anrop görs.
   - Ikonerna och logotypen läses som rå SVG ur `assets/`, och bara de 14 ikoner portalen använder kommer med.
   - Portalens egna mått enligt §12 (meny 236 px, rader 36 px, kontroller 44 px, ikoner 18 px, tabellradie 12) ligger samlade i `portal/src/theme.ts`.
4. **Router:** `react-router` 7, bibliotekläge.
5. **Avbruten körning:**
   - Körningen står kvar i sin fas och kan alltid fortsättas från En inläsning.
   - En ny körning spärras (409) bara medan en körning för källan har ändrats de senaste 15 minuterna.
   - Källor visar "Avbruten i fas …" för en körning som inte är klar och inte drivs från fliken.
6. **Kontot:** `shouldCreateUser: false`, så portalen skapar aldrig konton.
7. **Testbutiken v4** är testfilen för portalprovet.
8. **Antal produkter per regel** i Alla regler är källans produkter med aktiva erbjudanden i regelns kategori. Hur många rader i filen som matchar ett prefix sparas inte efter körningen.
9. **Miljövariabler:** `vite.config.ts` läser `VITE_SUPABASE_URL` och `VITE_SUPABASE_PUBLISHABLE_KEY` ur `portal/.env`. Saknas de används appens `EXPO_PUBLIC_SUPABASE_URL` och `EXPO_PUBLIC_SUPABASE_ANON_KEY` ur repots `.env`. Aldrig den hemliga nyckeln.
10. **Smalt fönster:** under 900 px döljs raderna under "Senare", för att spara plats ovanför innehållet.

## Publicering på Loopia
1. **Bygg** på datorn (Node 24):
   ```
   cd portal
   npm ci
   npm run build
   ```
   Resultatet hamnar i `portal/dist/`: `index.html`, mappen `assets/` och den dolda filen `.htaccess`.
2. **Subdomänen** i Loopia Kundzon:
   - Lägg till `portal.kroona.com` under domänen kroona.com och koppla den till webbhotellet. Loopia skapar mappen, oftast `portal.kroona.com/public_html`.
   - Slå på SSL för subdomänen (Loopias gratis Let's Encrypt). `.htaccess` skickar sedan all trafik till https.
3. **Ladda upp innehållet i `dist/`**, inte mappen själv, till subdomänens `public_html`:
   - **FTP** (t.ex. Cyberduck eller FileZilla) med ditt FTP-konto från Kundzon. Slå på "visa dolda filer", så att `.htaccess` kommer med.
   - **Eller Loopias filhanterare** i Kundzon. Kontrollera efteråt att `.htaccess` finns.

   Ta bort gamla filer i `assets/` vid nästa uppladdning, eller ladda upp allt på nytt. Filnamnen har hash, så gamla filer skadar inte, men de tar plats.
4. **Prova:** öppna `https://portal.kroona.com/kategorier` direkt. Sidan ska laddas, inte ge 404, och `http://` ska leda till `https://`.

**I Supabase behövs ingen ändring för koden:**
- Inloggningen sker med kod och inte med länk, så inga omdirigeringsadresser behövs i Auth.
- CORS för `import-feed` är redan deployad.
- Databasens REST-API och Auth tillåter alla ursprung som standard.
- E-postmallen för engångskod är densamma som appen redan använder (koden, `{{ .Token }}`).

**Lokalt:** `cd portal && npm install && npm run dev` öppnar portalen på http://localhost:5173 med samma Supabase-projekt.

## Fynd utanför uppgiften (inte åtgärdade)
- **Testkontots kod skickades till en adress som inte finns** (`kroona-test.invalid`) via projektets SMTP, och Supabase begränsar utskick till en kod per minut och adress. Det gör inget, men det syns som studsade mejl i SMTP-loggen.
- **Mappningsregeln "Kläder" pekar på Mode › Kläder**, som inte är ett blad (Testbutikens startvärden från tidigare). Portalen låter bara blad väljas för nya regler, men gamla regler som inte är blad ligger kvar.
- **Kategorisökningen matchar inuti ord:** "lek" hittar Elektronik › Teknik. Sökning från ordets början vore tydligare.
- **Bundeln är cirka 620 kB** (180 kB gzip), mest supabase-js och React. Det går bra för ett adminverktyg, men kan delas upp per sida senare.

## Uppföljning 2026-12-04: erbjudanden som faktiskt ändrats

- **Migration `20261204122012_offer_changes.sql`:**
  - `import_apply` läser erbjudandet före uppdateringen och jämför pris, ordinarie pris, lager, frakt, länk och status.
  - **`updated_offers`** räknar bara erbjudanden där något ändrats.
  - **`seen_offers`** (ny räknare) räknar dem som fanns kvar oförändrade. Rader i filen minus fel och överhoppade = nya + ändrade + sedda igen.
  - **Händelsen `offer_changed`:** en per ändrat fält (erbjudande, produkt, fält, förut och nu), högst 500 per körning.
  - `admin_run` returnerar `seen_offers` och antal `offer_changed`. `admin_run_events` har sorten `offer_changed`.
  - Gamla körningar ändras inte.
- **En inläsning:**
  - Räknarkorten heter "Ändrade erbjudanden" och "Sedda igen".
  - Ny lista "Ändrade erbjudanden" med produkt, säljarens id, fält, förut och nu. Priserna visas i kr (`1 599 kr`), och lager och status i klartext.
  - För en äldre körning står att den inte sparade vilka erbjudanden som ändrades.
- **Källor och inläsningar:** kolumnen i Senaste körningar heter "Ändrade erbjudanden". För körningar före uppföljningen visar den fortfarande alla omskrivna.
- **Mitt beslut:** ett utgånget erbjudande som kommer tillbaka räknas som ändrat (fältet Status, Utgånget → Aktivt). Valutan och butikens egen länk (`merchant_url`) jämförs inte, eftersom de inte fanns i listan.
- **Prov:**
  - **`portal:verify`** kör `import_apply` för Testbutikens Pall Test (Svart) i en transaktion som rullas tillbaka:
    - Ett ändrat pris ger 1 `offer_changed` (349 → 359 kr) och `updated_offers` = 1.
    - Samma rad igen ger 0 ändrade och `seen_offers` = 1.
  - **En riktig Testbutiken-körning via `import-feed`** (filen oförändrad) gav 0 ändrade och 10 sedda igen.
  - **Kontrollerna:** `db:verify`, `feed:verify` och `portal:verify` visar bara ✅.
  - **Bygget:** tsc är rent i appen och i `portal/`, och `npm run build` går utan fel.
