# Brief 104 — Köp, retur och provision mot testbutiken (steg E2)

**Mål:** Hela kedjan går att visa: klick i appen → köp i testbutiken → köpet hos Kroona som Pending → Confirmed när returperioden gått ut → Paid när Kroona-admin markerar det. Hel retur ger Cancelled och delretur ger lägre provision.

**Fas:** 0.5, steg E2. E1 (klicket, brief 103) är klart. E3 (Awin) och E4 (portalsidan Klick och köp) byggs inte här. Beslut Daniel 2026-12-04 i `fas05-datamodell.md` 1c.

---

## Bakgrund

- **Klicket finns:** `clicks` med `click_id`, säljare, kanal, `user_id` och `valid_until`. Testbutikens erbjudanden länkar till `https://testbutik.kroona.com/p/<id>?cid=kr_…` (v5).
- **Regler när ett köp godkänns (låsta, spec §6 och 1c):**
  - click_id finns och hör till samma organisation som rapporterar
  - klicket är högst 30 dagar gammalt (`valid_until`)
  - order-id är inte redan rapporterat för organisationen
  - anropet har organisationens egen nyckel

  Annars sparas rapporten som avvisad med orsak.
- **Attribution (spec §5):** senaste klick vinner. Hela ordervärdet räknas **exkl. moms och frakt** (beslut 2026-12-04, `spec-forslag.md` I). Delretur minskar provisionen proportionellt. Provisionssatsen sparas på köpet.
- **Statusar:** Pending (köpet rapporterat) → Confirmed (automatiskt när organisationens returperiod gått ut) → Paid (Kroona-admin, för hand). Cancelled vid hel retur. Varje ändring sparas i en historik med tid och orsak.
- **Testbutiken** är en statisk webbsida på Loopia (`testbutik.kroona.com`, beslut 2026-11-30). Dess nyckel ligger öppet i sidans JavaScript. Det godtas för en påhittad organisation, men en riktig butik rapporterar alltid server-side. Skriv det i koden.
- **Testbutikens priser** i filen är inklusive moms (25 %). Frakten är `49 SEK` inklusive moms.

## Läs först

- `docs/fas05-datamodell.md` Del 1a (Klick och Konvertering) och Del 1c (hela, med beslut 2026-12-04)
- `docs/spec-forslag.md` avsnitt I, spec §5–6 (finns bara i Claude-projektet; det som gäller står här och i 1c)
- `docs/briefs/103-rapport.md`, `supabase/migrations/20261204142551_clicks.sql`, `supabase/functions/go/`
- `supabase/fixtures/feeds/testbutiken-v5.csv`, `portal/public/.htaccess` (mönster för Loopia)
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`

## Inventera först (Plan Mode)

1. **Var avtalet ligger** (provisionssats, returperiod och nyckel). `organizations` är läsbar för alla när organisationen är aktiv, så de fälten får inte ligga där. Förslag: en egen tabell `organization_agreements` (organisation, provisionssats, returperiod i dagar, nyckelns hash, när nyckeln skapades) med RLS utan policyer. Motivera om du väljer annat.
2. **pg_cron** används inte än i projektet. Kontrollera att tillägget går att slå på i projektet (EU, gratisnivå) och hur jobbet för Confirmed schemaläggs.
3. **Hur testbutiken byggs** utan server. Förslag: mappen `testbutik/` i repot med ett litet byggsteg (`npm run testbutik:build`) som läser `testbutiken-v5.csv` och skriver `products.json`, plus `index.html`, `product.html` och `orders.html`, och `.htaccess` som skickar `/p/<id>` till `product.html`. Inget ramverk behövs.
4. **Hur Confirmed går att prova** utan att vänta 14 dagar. Förslag: adminfunktionen `admin_conversions_confirm_due()` kör samma steg som cron-jobbet, och en adminfunktion sätter returperiodens slut till nu för ett köp. Kontrollskriptet gör samma sak med service role.

---

## Gör

### 1. Databasen
- **`organization_agreements`** enligt Inventera 1. Testbutiken får 10 % och 14 dagar. Testmärket och HomeRoom får ingen rad (HomeRoom kommer via nätverket i E3).
- **Nyckeln:** `admin_agreement_new_key(organisation)` skapar en slumpad nyckel (prefix `kr_live_` eller `kr_test_` för påhittade organisationer), sparar bara hashen (SHA-256) och returnerar nyckeln i klartext en gång. Bara för Kroona-admin och service role.
- **`conversions`:**
  - `click_id` → `clicks(click_id)`, `on delete restrict`
  - `seller_organization_id` (`restrict`), `user_id` (från klicket, `set null`)
  - `order_id`, `value_minor` (exkl. moms), `shipping_minor` (exkl. moms, räknas inte), `currency`
  - `commission_rate` (sparad vid köpet), `commission_minor`
  - `returned_minor` (summan av returer), `status` (`pending`, `confirmed`, `cancelled`, `paid`)
  - `return_period_ends_at`
  - `channel` (`direct` eller `network`); E3 fyller `network`
  - `created_at`, `updated_at`
  - Unikt på (`seller_organization_id`, `order_id`).
- **`conversion_status_history`:** köp, från, till, orsak, vem eller vad (`api`, `cron`, `admin:<user>`) och tid. En rad även när köpet skapas (null → pending).
- **`conversion_returns`:** varje retur för sig (köp, belopp exkl. moms, retur-id från butiken, tid). Samma retur-id två gånger avvisas.
- **`conversion_rejections`:** inkommande data (utan nyckeln), organisation om den gick att avgöra, orsak, tid. Orsaker: `bad_key`, `unknown_click`, `wrong_organization`, `click_expired`, `duplicate_order`, `invalid_payload`, `unknown_order`, `not_returnable`, `return_exceeds_value`, `duplicate_return`.
- **Provisionen** räknas i databasen: `commission_minor = round((value_minor − returned_minor) × commission_rate)`.
- **Retur:**
  - Hel retur (returnerat = värdet) → Cancelled.
  - Delretur → lägre provision, statusen står kvar.
  - Retur efter returperioden, eller på ett köp som är Confirmed, Cancelled eller Paid, avvisas med `not_returnable`.
- **Confirmed:** `private.conversions_confirm_due()` flyttar Pending med passerat `return_period_ends_at` till Confirmed och skriver historik. Schemaläggs med pg_cron en gång i timmen. `admin_conversions_confirm_due()` kör den direkt.
- **Paid:** `admin_conversions_mark_paid(ids)` flyttar bara från Confirmed.
- **Läsning för admin:** `admin_conversions(limit)` och `admin_conversion(id)` med historik, returer och klicket. Portalen använder dem i E4.
- **RLS** påslaget på alla nya tabeller, inga policyer för anon och authenticated. Allt går via funktioner som kontrollerar `is_kroona_admin()` eller via service role.

### 2. Edge Function `conversion`
- **`POST /conversion`** med `Authorization: Bearer <nyckel>` och kroppen `{ click_id, order_id, value_minor, shipping_minor, currency }`. Svar 201 med `{ status, commission_minor }`, eller 4xx med orsaken. En avvisning skrivs alltid till `conversion_rejections`.
- **`POST /conversion/return`** med samma nyckel och `{ order_id, return_id, amount_minor }`. Svar med köpets nya status och provision.
- Nyckeln jämförs som hash. Organisationen avgörs av nyckeln, aldrig av kroppen.
- Bara `SEK` godtas i 0.5. Belopp är heltal i ören och ≥ 0.
- `verify_jwt = false` (nyckeln är behörigheten).
- **CORS:** bara `https://testbutik.kroona.com`, `http://localhost:5174` och `http://127.0.0.1:5174`.
- Skriv logiken som en databasfunktion (`security definer`, bara service role) som Edge Functionen anropar, så att reglerna ligger på ett ställe och går att prova i SQL.

### 3. Testbutiken (`testbutik/`)
- **Sidor:**
  - Startsidan listar produkterna.
  - `/p/<id>` visar bild, namn, pris och Köp.
  - Kassan visar pris och frakt inklusive moms, och under dem "Rapporteras till Kroona: värde exkl. moms … kr" (pris / 1,25, avrundat till öre).
  - `orders.html` listar ordrar.
- **Klicket:** `cid` ur adressen sparas i `localStorage` i 30 dagar. Senaste klick vinner, så ett nytt `cid` skriver över. Utan `cid` fungerar köpet ändå, men inget rapporteras och sidan säger det.
- **Köp** skapar ett order-id (`TB-` + tid), skickar köpet till `conversion` och visar svaret i klartext på sidan (godkänt med status och provision, eller avvisat med orsak).
- **Ordrar** (lagrade i `localStorage`): per order Hel retur, Delretur (belopp inkl. moms, räknas om till exkl.) och **Skicka igen** (provar dubblettregeln). Svaret visas vid ordern.
- **Utseende:** enkelt och tydligt märkt "Testbutik – påhittad butik för test av Kroona". Systemtypsnitt, ljust och mörkt efter systemet. Ingen Kroona-logotyp.
- **Bygget:** `npm run testbutik:build` → `testbutik/dist/` med `.htaccess` (HTTPS, `/p/<id>` → `product.html`, cache). Funktionens adress och Testbutikens nyckel läses ur `testbutik/.env` (`.env.example` i repot, den riktiga filen i `.gitignore`).
- **Lokalt:** `npm run testbutik:dev` på port 5174.

### 4. Kontroller: utöka `npm run tracking:verify`
Alla sex testfallen i 1c, mot den deployade funktionen:
1. Klick → köp → Pending → returperiodens slut sätts till nu → confirm_due → Confirmed → mark_paid → Paid, med fyra rader i historiken.
2. Klick → köp → hel retur → Cancelled, provision 0.
3. Klick → köp → delretur → provisionen räknas om proportionellt, statusen står kvar.
4. Samma order två gånger → den andra avvisas (`duplicate_order`).
5. Klick med `valid_until` i det förflutna → avvisas (`click_expired`).
6. Klick som gäst → köp → godkänt, och köpet har gästens `user_id`.

Dessutom:
- fel nyckel (`bad_key`)
- ett klick från en annan organisation (`wrong_organization`)
- retur på ett köp som redan är Confirmed (`not_returnable`)
- retur större än värdet
- samma retur-id två gånger
- CORS bara för testbutiken och localhost
- anon och vanliga användare kommer inte åt tabellerna eller adminfunktionerna (`42501`)
- en ändring av Testbutikens provisionssats påverkar inte ett gammalt köp

Skriptet tar bort sina köp, avvisningar och klick efteråt. Det använder Testbutikens nyckel ur `testbutik/.env` och skapar ingen ny, eftersom en ny nyckel ersätter den som är publicerad på sajten.

---

## Gör INTE

- Hämtning från Awin eller annat nätverk (E3). Kolumnen `channel` förbereds, inget mer.
- Portalsidan Klick och köp (E4). Adminfunktionerna för läsning byggs, inte skärmen.
- Fakturering, avtalshantering i portalen och butikens egen vy (Fas 1).
- Egen domän för API:t (`api.kroona.com`, Fas 1).
- Riktiga köp hos HomeRoom.
- Ändringar i appen. E2 ändrar inget i appen.

## Klart när

- Migrationerna ligger i `supabase/migrations/`, `db push` och `migration list` stämmer, `conversion` är deployad och cron-jobbet är schemalagt.
- `tracking:verify`, `feed:verify`, `db:verify`, `portal:verify` och `list:verify` visar bara ✅.
- tsc är rent i appen och i `portal/`, och `npm run testbutik:build` går utan fel.
- Ingen hemlig nyckel (service role, databaslösenord) finns i `testbutik/dist/`.
- **Prov lokalt** med `testbutik:dev`: ett klick skapat med GET mot `go` → köp → godkänt och Pending i databasen.
- **Daniel publicerar på Loopia** (instruktion i rapporten) och provar i telefonen: Köp hos Testbutiken i appen (som admin) → köp på sajten → Pending → `admin_conversions_confirm_due()` efter att returperiodens slut satts till nu → Confirmed → `admin_conversions_mark_paid` → Paid. Hel retur och delretur provas på två andra köp.

## Rapportera

`docs/briefs/104-rapport.md`:
- Vad som gjordes, per avsnitt ovan.
- Egna beslut.
- Instruktion för publicering på Loopia (underdomän, SSL, uppladdning, `.htaccess`), som i rapport 102.
- SQL för Daniels prov i Studio (sätta returperiodens slut till nu, köra confirm_due, markera Paid, läsa historiken).
- Fynd utanför uppgiften, utan att åtgärda dem.
- Committa och pusha efter godkänd verifiering, enligt `CLAUDE.md`.
