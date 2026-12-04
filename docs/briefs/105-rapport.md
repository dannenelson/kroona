# Rapport brief 105: köpen från Awin (steg E3)

Klar 2026-12-04. Commitarna f20db3b och e4f6f73 pushades först. Bygget ligger i två commitar:
- `9569f53`: databasen.
- `3c6feb5`: Edge Function, kontrollerna och flytten av pg_net.

**Awin svarade 200 med 0 transaktioner** i båda fönstren (transaktionsdatum och valideringsdatum, 2026-11-03 till 2026-12-04). Det gällde alla fem körningar.

## Vad som gjordes

### 1. Databasen
| Migration | Innehåll |
|---|---|
| `20261204155625_network_transactions.sql` | Nya tabeller, ändringar i `conversions`, `network_transaction_upsert`, adminfunktionerna och pg_cron |
| `20261204160835_pg_net_extensions_schema.sql` | pg_net flyttas från `public` till `extensions` (advisors varnade) |

- **`network_transactions`:**
  - Alla fält i briefen. Unikt på (`network`, `transaction_id`).
  - Tillägg: `format_error`. Antingen är `format_error` satt, eller är alla obligatoriska fält satta (check).
  - `conversion_id` refererar köpet. Index finns på de främmande nycklarna och `last_synced_at`.
  - RLS på, inga policyer, `revoke all` från anon och authenticated.
- **`network_sync_runs`:**
  - `started_at`, `finished_at` och `windows` (dateType, start, slut, antal per fönster).
  - Antalen: `fetched_count`, `new_count`, `changed_count`, `unchanged_count`, `unknown_advertiser_count` och `failed_count`.
  - `error` är ett fel som stoppade körningen, och `errors` är fel per transaktion (högst 100).
  - Samma RLS som ovan.
- **`conversions`:**
  - `click_id`, `commission_rate` och `return_period_ends_at` får vara null.
  - En check per kanal:
    - Direkt kräver klick, sats och returperiod, och har inga nätverksfält.
    - Nätverk har ingen sats eller returperiod, och kräver `network_transaction_id` och `match_status`.
  - `currency`: direkt kräver SEK, och nätverk kräver valfri ISO-kod med tre bokstäver.
  - Nya kolumner: `network_transaction_id` (unik) och `match_status` (de fem värdena i briefen).
  - Ett nätverksköp har `order_id` = `awin-<transaktions-id>`, `shipping_minor` 0 och `user_id` från klicket (bara `matched` och `click_expired`).
- **Triggern** räknar provisionen bara för direktköp. Nätverkets belopp står kvar som Awin skickade det. Kanalen kan inte ändras.
- **Direktspårets automatik** (`conversions_confirm_due`, `admin_conversions_mark_paid` och `admin_conversion_end_return_period`) rör bara direktköp.
- **`admin_conversions`** returnerar dessutom `match_status` och `network_transaction_id`.
- **`network_transaction_upsert(network, kropp)`:**
  - `security definer`, och bara service role kan köra den.
  - Den låser och sparar raden, slår upp annonsören mot `sources.program_id` och matchar `clickref`.
  - Den skapar eller uppdaterar köpet. Historiken skrivs med `actor = 'awin'` och orsaken `Awin: <status>` (`, utbetald` när Awin betalat ut).
  - Svar: `new`, `changed`, `unchanged`, `unknown_advertiser`, `invalid_amount` (negativt belopp, inget köp), `paid_conflict` eller `format_error`.
  - En oförändrad transaktion uppdaterar bara `last_synced_at` och `raw`.
- **`click_expired`** jämför klickets `valid_until` med Awins **transaktionsdatum**, inte med när vi hämtar. Ett köp som hämtas sent räknas alltså inte som utgånget.
- **Admin:**
  - `admin_network_sync_runs(limit)` och `admin_network_sync_now()`. Den senare startar en körning via pg_net och returnerar request-id.
  - Båda kräver Kroona-admin och ger annars `42501`.

### 2. Edge Function `awin-sync` (deployad, `verify_jwt = false`)
- **`map.ts`** (ren, med enhetstester):
  - Awins transaktion blir kroppen till databasen.
  - Belopp räknas till ören via texten, så att det inte blir flyttalsfel.
  - Statusen normaliseras till gemener.
  - Datum utan tidszon tolkas som UTC.
  - Två fönster på 31 dagar minus 1 minut, och dubbletter slås ihop på `id`.
- **`awin.ts`:**
  - `GET https://api.awin.com/publishers/{id}/transactions/` med `Authorization: Bearer`, `timezone=UTC` och `advertiserId` som kommalista.
  - 401 och 403 ger felet "Awin-token ogiltig eller utgången".
  - 429: väntar enligt `Retry-After` (högst 30 s, annars 10 s) och försöker en gång till. Annars sparas ett fel i körningen.
- **`index.ts`:**
  - Bara POST. Rubriken `x-kroona-sync-secret` jämförs i konstant tid med `AWIN_SYNC_SECRET`. Fel eller saknad hemlighet ger 401, och ingen körning skapas.
  - Annonsörerna läses ur `sources` (`network = 'awin'`, aktiv, med `program_id`). I dag är det bara 12846.
  - Svaret är alltid 200 med körningens sammanställning. Fel från Awin står i `error`.
- **Ditt tillägg om okänt format:**
  - Saknas ett obligatoriskt fält, returnerar `map.ts` felet "okänt format: <fält>" och gissar inte.
  - Med id sparas raden i `network_transactions` med `raw` och felet, och inget köp skapas. Utan id hamnar ett utdrag i körningens `errors`.
  - Raden räknas som `failed`, och ett befintligt köp rörs inte.

### 3. Schemat
- **pg_cron-jobbet `awin-sync`** körs `13 */6 * * *` och anropar `private.network_sync_request()`, som anropar funktionen med `net.http_post`.
- **Vault** har `project_url` och `awin_sync_secret`. Samma hemlighet ligger som `AWIN_SYNC_SECRET` bland funktionens secrets.
  - Hemligheten är 32 slumpade byte (hex). Den skapades i ett skript och har aldrig skrivits ut eller sparats i repot.
  - Skriptet läser den ur Vault.

### 4. `npm run tracking:verify` (130 ✅)
- **E1 och E2 oförändrade.** Direktköpen påverkas inte.
- **Mappningen:**
  - pending, approved, declined och deleted
  - utbetald (`paidToPublisher` och `paymentId`), och inte utbetald vid `paymentId` 0
  - ändrat belopp, EUR, olika valutor (fel)
  - saknad, tom och platt clickRef
  - ören utan flyttalsfel, och UTC
  - okänt format för id, belopp, status och datum
  - fönster högst 31 dagar, dubbletter
- **Hämtningen med påhittad fetch:** 401 och 403 ger feltexten, 429 följt av 200 ger ett nytt försök, 429 två gånger ger fel, 500 ger statuskoden och ett svar som inte är en lista ger fel.
- **Fall 1–11 i briefen** går genom `mapTransaction` → `network_transaction_upsert` med service role, alltså samma väg som de riktiga.
  - Fall 1 med klick via GET mot `go`. Dessutom 1b: ett klick med gästens `user_id` ger köpet gästens `user_id`.
  - Extra kontroller:
    - Paid → declined ger `paid_conflict`.
    - Cancelled → Pending godtas.
    - Ändrat belopp ger ingen ny historikrad.
    - EUR fungerar.
    - Okänt format ger bara raden, och ett befintligt köp rörs inte.
    - Negativt belopp ger inget köp.
    - `mark_paid` och `confirm_due` rör inte nätverksköp.
    - Triggern stoppar Paid → Confirmed.
- **`awin-sync`:**
  - Utan och med fel hemlighet: 401 och ingen körning.
  - Med hemligheten: 200, en avslutad körning utan fel med två fönster.
  - `admin_network_sync_now()` (pg_net-vägen) ger en körning som går klart.
- **Behörighet:** anon och gästen når inte de två tabellerna och får `42501` på `network_transaction_upsert`, `admin_network_sync_runs` och `admin_network_sync_now`.
- **Städning:** skriptet tar bort sina `VERIFY-`-transaktioner, köpen och klicken. Körningarna står kvar, eftersom de var riktiga anrop mot Awin.

## Vad Awins API faktiskt skickar

**Dokumentationen** (help.awin.com, läst 2026-12-04):
- [Transaktionslistan för publisher](https://help.awin.com/apidocs/returns-a-list-of-transactions-for-a-given-publisher): parametrar `startDate`/`endDate` (`yyyy-MM-ddThh:mm:ss`, **högst 31 dagar**), `timezone` (`UTC` m.fl.), `dateType` (`transaction`, `validation`, `amendment`), `status` (`pending`, `approved`, `declined`, `deleted`) och `advertiserId` (en eller en kommalista).
  - Svaret beskrivs bara som "200 OK", **utan schema och utan exempel**.
  - Sidan nämner fälten `clickRef`, `clickRef2`–`clickRef6`, `orderRef`, `customParameters`, `basketProducts`, `lapseTime` och `type`.
- [Behörighet](https://help.awin.com/apidocs/api-authentication): `Authorization: Bearer <token>` (PAT eller klassisk). Endpointen listar också `accessToken` som parameter. Jag använder rubriken, och Awin godtog den.
- [Gräns](https://help.awin.com/apidocs/introduction-to-awins-apis): **20 anrop per minut och användare** för Legacy APIs, som endpointen hör till. En körning gör 2 anrop, alltså 8 per dygn.
  - Svaren för Legacy APIs ([svarskoder](https://help.awin.com/apidocs/response-codes)) nämner inte 429. 429 med `Retry-After` dokumenteras bara för de nya API:erna. Vi hanterar 429 ändå.
- Jag hittade ingen OpenAPI-spec för endpointen.

**Det riktiga svaret:** `[]` i båda fönstren. Det bekräftar adressen, parametrarna och token, men inte fältnamnen.

**Fältnamnen i `map.ts` och varifrån de kommer:**

| Fält | Används till | Källa |
|---|---|---|
| `id` | `transaction_id` | Antagande (Awins kända svarsform) |
| `advertiserId` | annonsör → källa och säljare | Antagande (heter så som frågeparameter i dokumentationen) |
| `commissionStatus` | `network_status` | Antagande. Värdena `pending`, `approved`, `declined`, `deleted` kommer från dokumentationens `status`-filter. |
| `saleAmount.amount`, `saleAmount.currency` | `sale_amount_minor`, `currency` | Antagande. Formen `{ amount, currency }` finns i dokumentationen för transaktionsfrågor (`saleAmount`). |
| `commissionAmount.amount`, `.currency` | `commission_minor` | Antagande. `commissionAmount { amount, currency }` finns i dokumentationen för transaktionsfrågor (Legacy). |
| `clickRefs.clickRef`, eller platt `clickRef` | `click_ref` | `clickRef` finns i dokumentationen. Att den ligger i objektet `clickRefs` är ett antagande, så båda godtas. |
| `transactionDate` | `transaction_date` | Antagande (dateType `transaction`) |
| `validationDate` | `validation_date` | Antagande (dateType `validation`) |
| `amended` | `amended` | Antagande, valfritt (saknas = false) |
| `paidToPublisher`, `paymentId` | utbetald | Antagande, båda valfria. Utbetald = `paidToPublisher === true` eller `paymentId > 0`. Dokumentationen nämner `paymentId` bara för utbetalningslistan. |

Hela Awins rad sparas i `raw`. **Stäm av mot den första riktiga transaktionen:**

```sql
select raw from public.network_transactions order by first_seen_at limit 1;
```

Har Awin andra fältnamn syns det som `format_error` ("okänt format: <fält>"), inte som felaktiga köp.

## Egna beslut
- **Statusbyten för nätverk** (OK:ade i planen):

  | Från | Till |
  |---|---|
  | pending | confirmed, cancelled, paid |
  | confirmed | pending, cancelled, paid |
  | cancelled | pending, confirmed |
  | paid | inget (slutstatus) |

  - Säger Awin något annat om ett köp som är Paid, står köpet kvar och körningen får felet `paid_conflict`.
  - Cancelled → Paid direkt är inte tillåtet. Skulle Awin hoppa dit mellan två körningar, stoppar triggern ändringen och felet syns i körningen varje gång tills någon tittar.
  - Direktspåret är oförändrat.
- **Kroonas status avgörs i databasen** (`private.network_kroona_status`), inte i `map.ts`, så att den bara finns på ett ställe. `map.ts` levererar Awins status och utbetald.
- **`wrong_organization`** sparar köpet med `click_id` null. Klicket hör till en annan säljare, och en koppling till det vore missvisande. `clickref` finns kvar i `network_transactions`.
- **Ändring** räknas på köpets fält: status, belopp, provision, valuta, säljare, klick och `match_status`. Om bara `amended`, `validationDate` eller `raw` ändras uppdateras raden i `network_transactions`, men resultatet blir `unchanged`.
- **Negativa belopp** (justeringar) ger inget köp, eftersom `value_minor ≥ 0`. Raden sparas och syns som fel i körningen.
- **`awin-sync` svarar alltid 200** när hemligheten är rätt, även om Awin svarar med fel. Felet står i körningen, och pg_net behöver inte tolka något.
- **pg_net:s väntetid** är 120 s, så att anropet inte avbryts medan funktionen arbetar.
- **pg_net flyttades till `extensions`** i en egen migration, efter varningen från advisors. Funktionerna ligger kvar i `net`.

## Verifiering
- `db push` och `migration list` stämmer (47 migrationer, inga avvikelser).
- `awin-sync` är deployad, cron-jobbet är schemalagt och Vault har båda namnen.
- `tracking:verify` (130 ✅), `feed:verify` (30 ✅), `db:verify` (128 ✅) och `portal:verify` (15 ✅).
- tsc är rent i appen och i `portal/`.
- Advisors: inga nya varningar utöver de avsiktliga om att authenticated kan köra adminfunktionerna (samma mönster som i E2).
- **Läget efter körningarna:**
  - 5 körningar i `network_sync_runs`, alla utan fel och med 0 hämtade.
  - `network_transactions` är tom, och inga nätverksköp finns.
  - De 3 direktköpen från ditt telefonprov är orörda.

## SQL för Daniel (Studio)
```sql
-- De senaste körningarna
select started_at, finished_at, fetched_count, new_count, changed_count, unchanged_count,
       unknown_advertiser_count, failed_count, error, errors, windows
from public.network_sync_runs
order by started_at desc
limit 10;

-- Starta en körning nu (via pg_net, som cron-jobbet). Kör frågan ovan efter några sekunder.
select public.admin_network_sync_now();

-- Köp via nätverk
select c.order_id, c.status, c.match_status, c.value_minor, c.commission_minor, c.currency,
       c.click_id, c.user_id, n.network_status, n.paid_to_publisher, n.transaction_date, c.created_at
from public.conversions c
join public.network_transactions n on n.id = c.network_transaction_id
where c.channel = 'network'
order by c.created_at desc;

-- Alla transaktioner från Awin, även de utan köp (okänd annonsör, okänt format)
select transaction_id, advertiser_id, network_status, sale_amount_minor, commission_minor,
       click_ref, format_error, conversion_id, last_synced_at
from public.network_transactions
order by last_synced_at desc;

-- Historiken för ett köp
select from_status, to_status, reason, actor, created_at
from public.conversion_status_history
where conversion_id = '<id>'
order by created_at;

-- Cron-jobbet och dess senaste körningar, och pg_net-svaren
select jobname, schedule, active from cron.job where jobname = 'awin-sync';
select status, return_message, start_time from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'awin-sync')
order by start_time desc limit 5;
select id, status_code, error_msg, created from net._http_response order by created desc limit 5;
```

## Fynd utanför uppgiften (inte åtgärdade)
- **AWIN_API_TOKEN går ut senast 2026-12-04 + 365 dagar.** När den gått ut får körningarna felet "Awin-token ogiltig eller utgången", men ingen larmas. E4 eller en påminnelse behövs.
- **pg_net lägger den dekrypterade hemligheten i `net.http_request_queue`** tills anropet skickats (enligt Supabases dokumentation), så den kan läsas av roller som kan logga in i databasen. Den ger bara rätt att starta `awin-sync`.
- **Supabase CLI** varnar för att `--project-ref` försvinner i v4 (`--remote=<ref>` gäller i stället).
- **`admin_conversion_rejections` finns fortfarande inte** (från brief 104). E4 behöver troligen den och en läsning av `network_transactions`.
- **Kroonas klickstatistik** ska räkna bort köp utan Kroona-klick (beslut 9). Det görs inte än, eftersom ingen statistik finns. Filtret är `match_status in ('matched', 'click_expired')` eller `channel = 'direct'`.
