# Brief 105 — Köpen från Awin (steg E3)

**Mål:** Kroona hämtar HomeRooms transaktioner från Awin flera gånger per dygn, matchar dem mot våra klick via `clickref` och visar dem som köp med Awins status och provision, på samma sätt som köpen från testbutiken.

**Fas:** 0.5, steg E3. E1 (klicket) och E2 (direktspåret) är klara. E4 (portalsidan) byggs inte här. Beslut Daniel 2026-12-04 i `fas05-datamodell.md` 1c (punkt 6) och nedan.

---

## Bakgrund

- **HomeRoom** säljs via Awin (`organizations.commercial_mode = 'network'`, källan `homeroom-awin` med `network = 'awin'`). Annonsörs-id 12846 (`m=12846` i länkarna). Kroonas publisher-id är 1326957.
- **Sedan E1** får varje HomeRoom-klick `clickref=kr_…` i Awins länk. Awin returnerar värdet i transaktionen (`clickRef`).
- **Secrets finns i Supabase:** `AWIN_API_TOKEN` (Personal Access Token, skapad 2026-12-04, går ut efter högst 365 dagar) och `AWIN_PUBLISHER_ID`.
- **Awins Publisher API:** `GET https://api.awin.com/publishers/{publisherId}/transactions/` med `startDate`, `endDate` (högst 31 dagar per anrop), `timezone=UTC`, `dateType` (`transaction` eller `validation`), `status` och `advertiserId`. Statusar: `pending`, `approved`, `declined`, `deleted`. Kontrollera fältnamnen (belopp, provision, clickRef, betald till publisher, ändrad transaktion) och gränsen för antal anrop mot dokumentationen på help.awin.com innan du skriver mappningen, och skriv vad du hittade i rapporten.
- **Beslut 1c punkt 6:** Awin avgör attributionen. Kroona avvisar inte ett köp från nätverket. Statusarna följer Awins:

  | Awin | Kroona |
  |---|---|
  | pending | Pending |
  | approved | Confirmed |
  | declined eller deleted | Cancelled |
  | utbetald till publisher | Paid |

  Provisionen är Awins belopp, och Kroona räknar den inte själv (Awins villkor: exkl. moms och frakt).
- **Beslut 2026-12-04, köp utan Kroona-klick:** en transaktion utan `clickref`, eller med ett `clickref` som inte finns hos oss, sparas ändå som ett köp, märkt "utan Kroona-klick". Pengarna kommer från Awin oavsett. Kroonas klickstatistik (konvertering per klick) räknar dem inte.
- **Inga riktiga köp** i 0.5. Awins historik är troligen tom. Allt provas med påhittade transaktioner genom samma kod som de riktiga går igenom.

## Läs först

- `docs/fas05-datamodell.md` 1c (hela, med beslut 2026-12-04)
- `docs/briefs/104-rapport.md`, `supabase/migrations/20261204145131_conversions.sql` och `20261204151500_conversion_period_history.sql`
- `supabase/functions/conversion/`, `supabase/functions/go/`
- `scripts/tracking-verify.ts`, `scripts/lib/conversion-checks.ts`
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`

## Inventera först (Plan Mode)

1. **Hur `conversions` tar emot köp via nätverk** när det i dag finns:
   - `click_id not null`
   - `commission_rate not null`, med en trigger som räknar provisionen
   - en trigger som bara tillåter statusbyten framåt

   Förslag:
   - `click_id` får vara null bara när `channel = 'network'` (check).
   - `commission_rate` är null för nätverk, och triggern räknar bara för direkt.
   - Statusreglerna för nätverk följer Awin, och fler byten tillåts, t.ex. Confirmed → Cancelled om Awin drar tillbaka en godkänd transaktion. Varje byte skrivs ändå till historiken.

   Visa exakt vilka byten du tillåter.
2. **Hur hämtningen schemaläggs.** Edge Function `awin-sync` måste anropas utifrån. Förslag: pg_cron + `pg_net` som anropar funktionen var sjätte timme med en delad hemlighet i en rubrik (hemligheten i Vault och som secret för funktionen), `verify_jwt = false`. Motivera om du väljer annat.
3. **Hämtningsfönstret.** Förslag per körning: senaste 31 dagarna efter transaktionsdatum, plus senaste 31 dagarna efter valideringsdatum (fångar statusbyten på äldre köp). Dubbletter slås ihop på Awins transaktions-id.
4. **Vilka fält Awin faktiskt skickar** (se Bakgrund), och vilket fält som visar att Awin betalat ut provisionen.
5. **Hur organisationen avgörs:** Awins `advertiserId` mot `sources.program_id` (för `network = 'awin'`) och sedan källans organisation. Kontrollera att `program_id` är satt till 12846 för `homeroom-awin`.

---

## Gör

### 1. Databasen
- **`network_transactions`:**
  - `network`, `transaction_id` (unik tillsammans med network), `advertiser_id`, `source_id`, `seller_organization_id`
  - `click_ref`, `network_status`, `paid_to_publisher`
  - `sale_amount_minor`, `commission_minor`, `currency`
  - `transaction_date`, `validation_date`, `amended`
  - `raw` (jsonb), `first_seen_at`, `last_synced_at`, `conversion_id`
  - RLS påslaget, inga policyer, `revoke all` från anon och authenticated.
- **`conversions` enligt Inventera 1**, plus:
  - `network_transaction_id` (unik), så att ett köp hör till exakt en transaktion
  - `match_status`: `matched`, `no_clickref`, `unknown_clickref`, `wrong_organization` eller `click_expired` (matchad men klicket äldre än 30 dagar). Null för direkt.

  Köp via nätverk får `channel = 'network'`, Awins belopp och provision, och `user_id` från klicket när det finns.
- **`network_transaction_upsert(network, payload jsonb)`** (`security definer`, bara service role). En transaktion in, och den gör följande:
  - sparar eller uppdaterar raden i `network_transactions`
  - skapar eller uppdaterar köpet
  - sätter status enligt tabellen i Bakgrund
  - matchar `clickref`
  - skriver historik med `actor = 'awin'` och Awins status som orsak

  En ändrad transaktion (belopp, status) uppdaterar köpet. En oförändrad ger ingen ny historikrad.
- **En okänd annonsör** (inget `program_id` som matchar) sparas i `network_transactions` utan köp och syns i rapporten från körningen.
- **`network_sync_runs`:** en rad per körning med start, slut, fönster, antal hämtade, nya, ändrade, okänd annonsör och fel. Läses av E4 senare.
- **Admin:** `admin_network_sync_runs(limit)`. Ingen skärm.

### 2. Edge Function `awin-sync`
- Hämtar de två fönstren från Awin med `AWIN_API_TOKEN` (som `Authorization: Bearer`, eller som dokumentationen kräver), filtrerat på de annonsörer som finns i `sources` med `network = 'awin'`.
- Skickar varje transaktion till `network_transaction_upsert` och skriver körningen till `network_sync_runs`.
- Mappningen från Awins svar till kroppen (belopp i ören, status, datum) ligger i en ren modul (`map.ts`) med enhetstester, som `go/link.ts`.
- **Behörighet:** den delade hemligheten från Inventera 2. Ett anrop utan rätt hemlighet ger 401 och gör inget.
- **401 eller 403 från Awin** (token utgången eller fel) sparas som fel i körningen med en tydlig text: "Awin-token ogiltig eller utgången".
- Respektera Awins gräns för antal anrop. Vid 429: vänta och försök en gång till, annars fel i körningen.

### 3. Schemat
- pg_cron var sjätte timme (minut 13), plus `admin_network_sync_now()` som startar en körning direkt (via `pg_net`).

### 4. Kontroller: utöka `npm run tracking:verify`
- **Mappningens enhetstester** med påhittade Awin-svar: pending, approved, declined, deleted, utbetald, ändrat belopp, valuta, saknad clickRef.
- **`network_transaction_upsert` med påhittade transaktioner** för HomeRoom:
  1. clickref som matchar ett klick (skapat med GET mot `go`) → Pending, `matched`, köpet har klickets `user_id`.
  2. Samma transaktion som approved → Confirmed, en ny historikrad.
  3. Samma transaktion igen oförändrad → ingen ny historikrad.
  4. Utbetald → Paid.
  5. En annan transaktion som declined → Cancelled, provision enligt Awin.
  6. Saknad clickref → köp med `no_clickref` och `click_id` null.
  7. Okänt clickref → `unknown_clickref`.
  8. Klick från Testbutiken som clickref → `wrong_organization`.
  9. Klick med `valid_until` i det förflutna → köpet sparas, `click_expired`.
  10. Okänd annonsör → bara i `network_transactions`.
  11. Approved som Awin sedan drar tillbaka → enligt reglerna från Inventera 1.
- **Ett riktigt anrop mot Awin** via `awin-sync` (med hemligheten): svar 200 och en körning i `network_sync_runs`. Riktiga transaktioner (troligen inga) rörs inte av kontrollerna.
- Anrop utan hemlighet ger 401. Anon och vanliga användare kommer inte åt de nya tabellerna eller funktionerna (`42501`).
- E1- och E2-kontrollerna går fortfarande igenom (direktköp påverkas inte av ändringarna i `conversions`).
- Skriptet tar bort sina påhittade transaktioner, köp och klick.

---

## Gör INTE

- Andra nätverk (Adtraction m.fl.). Strukturen förbereds med `network`, inget mer.
- Portalsidan Klick och köp (E4).
- Kroonas attributionslager (spec §7, Fas 1+).
- Riktiga köp hos HomeRoom.
- Ändringar i appen eller testbutiken.

## Klart när

- Migrationerna ligger i `supabase/migrations/`, `db push` och `migration list` stämmer, `awin-sync` är deployad, cron-jobbet är schemalagt och hemligheten ligger i Vault.
- `tracking:verify`, `feed:verify`, `db:verify` och `portal:verify` visar bara ✅.
- tsc är rent i appen och i `portal/`.
- En riktig körning mot Awin har gått klart. Rapporten säger hur många riktiga transaktioner som fanns (troligen 0).

## Rapportera

`docs/briefs/105-rapport.md`:
- Vad som gjordes, per avsnitt ovan.
- Vad Awins API faktiskt skickar (fält, statusar, utbetald) och gränsen för antal anrop.
- Egna beslut, särskilt statusbytena för nätverk.
- SQL för Daniel: se senaste körningarna, starta en körning nu, se köp via nätverk.
- Fynd utanför uppgiften, utan att åtgärda dem.
- Committa och pusha efter godkänd verifiering, enligt `CLAUDE.md`.
