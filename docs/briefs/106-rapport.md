# Rapport brief 106: portalen, Köp och provision (steg E4)

Klar 2026-12-04. Commitarna 3e85bb7 och 1317a9f pushades först. Bygget ligger i två commitar:
- `fc90625`: migrationen och kontrollerna i `portal:verify`.
- `c49c9c7`: portalen (Köp och provision, Ett köp) och skärmbilderna.

**Kvar för dig:** publicera den nya versionen på Loopia och titta på sidan (sist i rapporten).

## Vad som gjordes

### 1. Databasen
Migration `20261204163027_portal_conversions.sql`. Alla nya funktioner är `security definer` med `search_path = ''`, anropar `private.require_kroona_admin()` först och har `revoke` från public och anon och `grant` till authenticated och service_role. De returnerar jsonb och aldrig `user_id`, `key_hash` eller `key_prefix`.

| Funktion | Returnerar |
|---|---|
| `admin_conversion_summary(p_days, p_organization, p_channel)` | klick, köp med och utan Kroona-klick, konvertering, ordervärde per valuta, provision per status och valuta (antal och belopp), valutorna |
| `admin_conversions_list(p_days, p_organization, p_channel, p_status, p_click, p_limit, p_offset)` | `{ total, rows }`: datum, butik, order, kanal, med/utan klick, `match_status`, värde, returnerat, provision, valuta, status |
| `admin_conversion(p_id)` | ersatt, samma signatur (se Egna beslut) |
| `admin_rejections(p_limit, p_organization)` | tid, organisation, endpoint, orsak, kroppen (över 2 kB: `{ truncated, preview }` med de första 2 000 tecknen) |
| `admin_clicks(p_days, p_organization, p_channel, p_limit)` | tid, säljare, produkt (namn och slug), kanal, var i appen, `logged_in`, `converted`. Högst 200. |
| `admin_network_transactions(p_limit, p_problems_only)` | transaktion, annonsör, status hos Awin, utbetald, belopp, provision, valuta, clickref, köpet (id, order, status), `problem`, `format_error`, `raw` |
| `admin_conversion_organizations()` | organisationerna i filtret: id, slug, namn, kanal, `is_test` |

- Två hjälpare i `private`: `conversions_in_period()` (köpen i perioden med köpdatum och filter, används av sammanställningen och listan) och `period_days()` (1–366, standard 30). Inga rättigheter för anon eller authenticated.
- `problem` räknas fram i den ordningen: `format` (format_error), `unknown_advertiser` (ingen säljare), `invalid_amount` (negativt belopp eller provision), `paid_conflict` (köpet är Paid men `network_kroona_status()` säger något annat).
- `db push` och `migration list` stämmer.
- **`supabase db advisors` är inte körd.** Utan `--linked` försökte den nå en lokal databas, och med `--linked` hängde den i över 8 minuter utan svar och stoppades. Kör den gärna från Studio (Advisors). Funktionerna följer samma mönster som 104 och 105, och behörigheten provas i `portal:verify`.

### 2. Portalen
- **Menyraden Köp och provision** (ikon `trending-up`) under Kategorimappning, väg `/kop`.
- **Filtren överst** ligger i adressen: `dagar` (7, 30 eller 90, 30 förvalt), `org` och `kanal`. Vyn är `vy`, statusfiltret `status` och sidan `sida`.
- **Varning överst** när den senaste Awin-körningen har `error`, med felet i klartext och länken "Till fliken Awin".
- **Sammanställning** som räknarkort: Klick, Köp (med "n med Kroona-klick" under), Köp utan Kroona-klick, Konvertering, Ordervärde exkl. moms och Provision Pending, Confirmed, Cancelled och Paid med antalet köp under. Under korten står reglerna på en rad, och "Även köp i <valuta>, visas inte i summan." när andra valutor finns.
- **Flikarna** Köp · Avvisade · Klick · Awin (`?vy=`).

**Köp**
- Tabell med datum, butik, order, kanal, klick, värde exkl. moms (med "retur −x" under när något returnerats), provision och status. 50 per sida med Föregående och Nästa.
- Statusfilter som piller (Alla, Pending, Confirmed, Cancelled, Paid).
- Kryssrutor bara på Confirmed direktköp, och en ruta i rubriken för alla på sidan. **Markera som betald (n)** frågar i en rad över tabellen ("Markera 1 köp som betalt? Ja, markera / Avbryt") och visar sedan "1 köp markerat som betalt."
- **Kör förfallna nu** visar "n köp flyttades till Confirmed." eller "Inga köp hade förfallit." Förklaringen står under knapparna.
- Raden öppnar Ett köp. Ordernumret är en länk, så att raden också går att nå med tangentbordet.

**Ett köp** (`/kop/:id`)
- Brödsmula, ordernumret som rubrik, status, butik, kanal och köpdatum.
- Belopp: värde exkl. moms, frakt (direkt), returnerat, provisionssats (direkt), provision och returperiodens slut (direkt). För nätverk: "Belopp och provision kommer från Awin."
- Klicket: tid, var i appen, produkt, inloggad eller gäst, mål-adressen. Utan klick: "Utan Kroona-klick" och orsaken i klartext (`match_status`).
- Historik: tid, från, till, orsak och vem (Butikens API, Automatiskt, Kroona-admin, Awin; aldrig användar-id).
- Returer (direkt) och Awin (nätverk): status hos Awin, utbetald, transaktions- och valideringsdatum, transaktion, clickref, senast hämtad och "Visa transaktionen".
- Åtgärder: **Markera som betald** (Confirmed och direkt, frågar i en rad) och **Avsluta returperioden nu** (testorganisation, Pending och direkt, med "Bara för test").

**Avvisade:** tid, butik, rapport (Köp eller Retur), orsaken i klartext med koden under, och kroppen bakom "Visa". Alla tio orsaker från rapport 104 har en text.

**Klick:** tid, butik, produkt, kanal, var i appen, inloggad eller gäst, och köp (ja/nej). Högst 200, nyaste först.

**Awin:** körningarna (start, längd, hämtade, nya, ändrade, oförändrade, okänd annonsör, fel, felet) och **Hämta nu**. Under dem: transaktioner med problem, med den råa transaktionen bakom "Visa". Tomma lägen: "Inga transaktioner från Awin än." och "Inga transaktioner med problem."

**Gemensamt**
- Belopp med två decimaler och mellanrum, `fmtMoney()` i `format.ts` ("1 234,50 kr", annan valuta "10,00 EUR").
- Tider i svensk tid (`timeZone: 'Europe/Stockholm'`).
- Statusar som text i portalens neutrala märke, ingen färg.
- Laddning, fel och tomma lägen som på portalens andra sidor. Ljust och mörkt läge.
- Nytt i `ui.tsx`: `Counter` (flyttad från En inläsning, nu med valfri undertext), `ConversionBadge` och `RawJson`. Nytt i CSS: varningsrutan, filterraderna, kryssrutor, frågeraden, faktarutorna i Ett köp och kodrutan.

### 3. Kontroller
`npm run portal:verify` har tre nya avsnitt (`scripts/lib/portal-conversion-checks.ts`):
- **Behörighet:** anon och testgästen får `42501` på alla sju funktionerna.
- **Inga hemligheter:** utdata från alla nya funktioner innehåller inte `key_hash`, `key_prefix`, något `key_prefix`-värde eller `user_id`. Provas på riktiga data och på provdata.
- **Sammanställning och filter:** i en transaktion som rullas tillbaka skapas en påhittad organisation med avtal och Awin-källa, fem klick (ett för 40 dagar sedan), fem direktköp (alla statusar, en delretur, ett för 40 dagar sedan), sju Awin-transaktioner via `network_transaction_upsert` (matchad, utan clickref, ogiltigt belopp, okänd annonsör, formatfel, paid_conflict, EUR) och två avvisningar (en över 2 kB). Siffrorna kontrolleras exakt för 7, 30 och 90 dagar, kanal direkt och nätverk, status, med och utan klick och sidvisningen. Efteråt kontrolleras att inga påhittade köp ligger kvar och att befintliga köp är orörda.

## Hur sammanställningen räknas
Dina regler 2026-12-04:
- **Period:** klick efter `clicks.created_at`. Köp efter köpdatum: `conversions.created_at` för direkt, Awins `transaction_date` för nätverk. Perioden är de senaste 7, 30 eller 90 dygnen från nu.
- **Klick** = alla klick i perioden, filtrerade på organisation och kanal (`clicks.channel`).
- **Köp** = alla köp i perioden, även Cancelled. **Utan Kroona-klick** = `click_id` är null. Köp via Awin med ett klick äldre än 30 dagar (`click_expired`) har `click_id` och räknas därför som med Kroona-klick.
- **Konvertering** = köp med Kroona-klick / klick i perioden. "–" om klicken är 0. Köpen och klicken räknas var för sig i perioden, så kvoten kan bli över 100 % (köp i perioden på klick från före perioden).
- **Ordervärde** = summan av (`value_minor` − `returned_minor`) för köp som inte är Cancelled.
- **Provision per status** = antal och summan av `commission_minor` per status.
- **Belopp per valuta.** Korten visar SEK. Finns andra valutor står en rad under korten.
- Testorganisationer räknas med. Filtret Butik väljer bort dem.

## Egna beslut
- **`admin_conversions_list` är en ny funktion.** `admin_conversions(integer)` finns kvar, eftersom `scripts/lib/conversion-checks.ts` använder den.
- **Sidvisning med offset**, inte keyset. Sorteringen är på det framräknade köpdatumet och köpen är få per period. `p_limit` är högst 200.
- **`admin_conversion(p_id)` är ersatt med samma signatur.** `user_id` är borttaget (inloggad eller gäst i stället, `logged_in`), och `is_test`, `purchased_at`, klickets `target_url`, produktnamn och slug samt Awins transaktion (`network`) är tillagda. `history`, `returns` och `click.click_id` är oförändrade, eftersom conversion-checks läser dem. Klickets `offer_id`, `product_id` och `user_id` finns inte längre i svaret.
- **Inloggad eller gäst** = `auth.users.is_anonymous` är false. Ett klick utan användare (webben) räknas som gäst.
- **`admin_clicks` har också `p_channel`**, så att fliken Klick följer kanalfiltret.
- **Organisationerna i filtret** = avtal, källa med nätverk, eller klick eller köp. Testmärket finns inte med (direktkälla utan avtal, inga klick).
- **Avvisade följer bara filtret Butik**, inte period och kanal. Avvisningar har ingen kanal, och fliken visar de senaste 200. Det står på sidan.
- **"Köp" i fliken Klick** = klicket är `click_id` på något köp.
- **Hämta nu:** id för den senaste körningen sparas, `admin_network_sync_now()` anropas, och körningarna läses om var 3:e sekund tills en ny körning med `finished_at` syns, högst 10 gånger (30 s). Den nya raden markeras och korten, köpen och transaktionerna laddas om. Efter 30 s: "Hämtningen har startat men är inte klar än. Ladda om sidan om en stund."
- **Svensk tid gäller alla portalens sidor**, eftersom formatterarna i `format.ts` är delade. Förut följde tiderna datorns tidszon.
- **Markeringen rensas** när filter, status eller sida ändras, så att man inte markerar köp man inte ser.

## Avvikelser från briefen
Inga wireframes fanns, så avvikelserna gäller briefens text:
- **Ett köp, Markera som betald:** frågar i en rad, som i listan. Briefen kräver det bara för listan.
- **Statusfiltret i Köp är piller**, som källfiltret på Källor och inläsningar.
- **Kort för Köp:** visar alla köp med "n med Kroona-klick" under, enligt din regel att Köp = alla köp.
- **Formatfel i Ett köp:** visas i Awin-blocket när transaktionen har ett, utöver briefens fält.

## Verifiering
- `db push` och `migration list` stämmer (`20261204163027`).
- `portal:verify`, `tracking:verify`, `feed:verify` och `db:verify` visar bara ✅.
- tsc är rent i appen och i `portal/`, och `npm run build` i `portal/` går utan fel.
- **Ingen hemlighet i bundeln:** secret key och databaslösenordet finns inte i `portal/dist/assets/*.js`. Ordet `sb_secret_` finns, men det är supabase-js egen kontroll av nyckelformat.
- **Webbläsarprovet** med ett tillfälligt adminkonto i systemets Chrome (headless via playwright-core i scratchpad, inte i repot). Chrome-tillägget var inte anslutet. Vite kördes på 5173 och stoppades efteråt. Webbläsaren hade tidszonen New York, så att svensk tid syns.
  - Provdata i Testbutiken: E4-PROV-1 (Confirmed), E4-PROV-2 (Pending med passerad returperiod), E4-PROV-3 (Pending), nätverksköpet awin-E4-PROV-N1 hos HomeRoom (Approved, utan clickref), en Awin-transaktion med negativt belopp och en avvisning.
  1. Inloggning med e-postkod, sidan och räknarkorten visas, menyraden är aktiv, nätverksköpet är märkt "utan Kroona-klick".
  2. Filtren kanal och period hamnar i adressen. Kanal Nätverk visar bara nätverksköpet.
  3. **Markera som betald** på E4-PROV-1: frågan i raden, sedan "1 köp markerat som betalt".
  4. **Kör förfallna nu:** "1 köp flyttades till Confirmed." (E4-PROV-2).
  5. **Ett köp, direkt** (E4-PROV-3): belopp, klicket, historik och "Inga returer.". **Avsluta returperioden nu** med "Bara för test" gav en ny historikrad.
  6. **Ett köp, Markera som betald** på E4-PROV-2: status Paid och raden "Markerad som betald" i historiken.
  7. **Ett köp, nätverk:** "Utan Kroona-klick", "Awin skickade ingen clickref", Awin-blocket och den råa transaktionen bakom "Visa transaktionen". Inga åtgärdsknappar.
  8. **Avvisade:** "Ordern är redan rapporterad" och kroppen bakom "Visa". **Klick:** kolumnerna och Inloggad/Gäst. **Awin:** transaktionen med "Ogiltigt belopp".
  9. **Hämta nu:** en ny körning syntes och markerades (Awin svarade med 0 transaktioner).
  10. Mörkt läge, ett fönster på 760 px (ingen sidledsskroll på sidan, tabellerna skrollar i sin ruta), synlig tangentbordsfokus och inga konsolfel eller webbläsardialoger.
- **Fel som provet hittade och som är rättat:** Hämta nu läste aldrig om körningarna i utvecklingsläge. React StrictMode kör effekterna två gånger, och flaggan "sidan är monterad" sattes aldrig tillbaka till true. Körningen i databasen gick klart på 2 s.
- **Andra omgången loggade in med en session** som skapades i provskriptet, eftersom Supabase inte skickade fler e-postkoder till kontot den timmen. Det gällde bara omtagningen av bilderna i mörkt läge och på 760 px.
- **Provdata och testkonto är borttagna:** 0 köp, transaktioner, klick, avvisningar och användare kvar, inga profiler utan användare. Dina tre köp från telefonprovet har samma id, status och `updated_at` som före provet.
- **Kvar efter provet:** två riktiga Awin-körningar (17:40 och 17:41, 0 transaktioner) från Hämta nu, och fyra från `tracking:verify` (17:33). De är inte provdata.

Skärmbilder i `docs/briefs/106-bilder/`:
- `01-kop-ljust.png`: Köp och provision i ljust läge
- `02-markera-fraga.png`: frågan i raden
- `03-efter-atgarder.png`: efter Markera som betald och Kör förfallna nu
- `04-ett-kop-direkt.png`, `05-ett-kop-betalt.png`, `06-ett-kop-natverk.png`: Ett köp
- `07-avvisade.png`, `08-klick.png`, `09-awin.png`: flikarna
- `10-kop-morkt.png`, `11-kop-760.png`, `12-awin-760-morkt.png`, `13-ett-kop-760.png`: mörkt läge och 760 px

## Publicering på Loopia
Samma steg som i rapport 102. Subdomänen och SSL finns redan.
1. **Bygg** (Node 24):
   ```
   cd portal
   npm ci
   npm run build
   ```
2. **Ladda upp innehållet i `portal/dist/`** till `portal.kroona.com/public_html` med FTP (Cyberduck eller FileZilla, "visa dolda filer" på) eller Loopias filhanterare. Ersätt `index.html`. Gamla filer i `assets/` kan tas bort; de har hash i namnet och skadar inte.
3. **Kontrollera att `.htaccess` finns kvar**, annars ger `/kop/<id>` 404 vid omladdning.

**Ingen ändring behövs i Supabase.** Funktionerna är redan pushade och sidan använder bara databasens RPC.

## Vad du ska titta på
- **`https://portal.kroona.com/kop`:** menyraden, filtren och korten. Med bara dina tre köp ska korten visa 5 klick, 3 köp, 0 utan Kroona-klick, 60,0 %, ordervärde 4 750,40 kr och provision Pending 19,12 kr (1), Cancelled 0,00 kr (1) och Paid 455,92 kr (1).
- **Öppna ett av dina köp** (raden eller ordernumret): historiken med fyra rader på det betalda köpet, och klickets produkt och adress.
- **Ladda om `/kop/<id>` direkt** för att se att `.htaccess` fungerar.
- **Fliken Awin:** körningarna och Hämta nu.
- **Ljust och mörkt läge** och ett smalt fönster.
- **Utseendet** i designtråden: statusar utan färg, räknarkorten, frågeraden och varningsrutan.

## Fynd utanför uppgiften (inte åtgärdade)
- **`admin_conversions(integer)` returnerar fortfarande `user_id`.** Portalen använder den inte, bara conversion-checks. Den kan tas bort eller ändras när skripten byts till `admin_conversions_list`.
- **Supabase skickar få e-postkoder per timme** med den inbyggda e-posten. Upprepade inloggningar i portalen (eller appen) kan stoppas en stund. Egen SMTP höjer gränsen.
- **Konverteringen kan bli över 100 %** med reglerna ovan (köp i perioden på klick från före perioden). Med provdata blev den 125 %. En kohort (köp på klick i perioden) vore ett alternativ.
- **Awin-tokenens utgång** syns nu som varning i portalen, men ingen larmas (från rapport 105).
- **Supabase CLI v3.5.0** finns (installerad v2.101.0).
