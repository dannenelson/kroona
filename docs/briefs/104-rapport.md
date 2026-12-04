# Rapport brief 104: köp, retur och provision (steg E2)

Klar 2026-12-04. Commiten `760a04e` (brief 104) pushades först. Bygget ligger i `60287b2` (databasen), `4ae524f` (Edge Function och kontroller) och `379b454` (Testbutiken).

**Kvar för dig:** publicera Testbutiken på Loopia och prova i telefonen (sist i rapporten).

## Vad som gjordes

### 1. Databasen
| Migration | Innehåll |
|---|---|
| `20261204145131_conversions.sql` | Avtalet, köpen, historiken, returerna, avvisningarna, reglerna, adminfunktionerna och pg_cron |
| `20261204151500_conversion_period_history.sql` | `admin_conversion_end_return_period` skriver en rad i historiken (se Egna beslut) |

- **`organization_agreements`:** organisation (PK), `commission_rate` (0–1), `return_period_days`, `is_test`, `key_hash` (SHA-256, unik), `key_prefix` (t.ex. `kr_test_3f9a`, för felsökning), `key_created_at`.
  - Testbutiken har 10 %, 14 dagar och `is_test = true`. Testmärket och HomeRoom har ingen rad.
- **Nyckeln:** `admin_agreement_new_key(organisation)` skapar `kr_test_` eller `kr_live_` + 48 hextecken (24 slumpade byte). Bara hashen sparas, och klartexten returneras en gång.
  - Testbutikens nyckel är skapad och ligger bara i `testbutik/.env` (gitignorerad).
- **`conversions`:** alla kolumner i briefen.
  - Unikt på (`seller_organization_id`, `order_id`).
  - `click_id` och säljaren har `restrict`, `user_id` har `set null`.
  - Check: belopp ≥ 0, `returned_minor ≤ value_minor`, `currency = 'SEK'`.
  - Index på `click_id`, `user_id` och `created_at`, plus ett partiellt index för cron-jobbet (`return_period_ends_at` där status är pending).
- **Provisionen:** en trigger räknar `commission_minor = round((value_minor − returned_minor) × commission_rate)` vid varje insert och update.
  - Den använder köpets **egen** `commission_rate`, som sparas från avtalet när köpet skapas, aldrig avtalets nuvarande sats. Det står som kommentar i migrationen.
  - Köpets sats går inte att ändra efteråt.
- **Statusbyten** kontrolleras av samma trigger: bara pending → confirmed/cancelled och confirmed → paid.
- **`conversion_status_history`:** en trigger skriver en rad när köpet skapas (null → pending) och vid varje statusbyte. Vem (`api`, `cron`, `admin:<user-id>`, `admin:service` för Studio och service role) och varför sätts av funktionerna.
- **`conversion_returns`:** en rad per retur. Samma retur-id två gånger på samma köp avvisas.
- **`conversion_rejections`:** organisation (null vid fel nyckel), `endpoint` (`conversion`/`return`), orsak (de tio i briefen, som check), inkommande kropp och tid. Nyckeln sparas aldrig.
- **Reglerna** ligger i `public.conversion_report(nyckel, kropp)` och `public.conversion_return(nyckel, kropp)`.
  - Båda är `security definer` och körbara bara för service role.
  - Ordning för köp: nyckel → kropp → klick finns → samma organisation → `valid_until` → dubblett. Dubbletten fångas med `on conflict do nothing`, så två samtidiga anrop kan inte båda gå igenom.
  - Ordning för retur: nyckel → kropp → order finns → samma retur-id → returbar (pending och inom returperioden) → inte större än det som är kvar. Köpet låses (`for update`) under returen.
  - Hel retur (returnerat = värdet) → cancelled. Delretur sänker provisionen, och statusen står kvar.
- **Confirmed:** `private.conversions_confirm_due()` körs av pg_cron (`conversions-confirm-due`, minut 7 varje timme). `admin_conversions_confirm_due()` kör samma sak direkt.
- **Paid:** `admin_conversions_mark_paid(ids)` ändrar bara köp som är confirmed och returnerar antalet.
- **Läsning:** `admin_conversions(limit)` och `admin_conversion(id)` (med historik, returer och klicket), för E4.
- **RLS** är påslaget på alla fem nya tabeller, utan policyer, och `revoke all` gäller för anon och authenticated. Adminfunktionerna kräver Kroona-admin, service role eller en direkt anslutning, annars `42501`.
- `db push` och `migration list` stämmer.

### 2. Edge Function `conversion` (deployad, `verify_jwt = false`)
- **`POST /functions/v1/conversion`** → 201 `{ status, commission_minor }`.
- **`POST /functions/v1/conversion/return`** → 200 `{ status, commission_minor, returned_minor }`.
- Fel ger `{ error: <orsak> }`: 400 `invalid_payload`, 401 `bad_key`, 403 `wrong_organization`, 404 `unknown_click`/`unknown_order`, 409 `duplicate_order`/`duplicate_return`, 410 `click_expired` och 422 `not_returnable`/`return_exceeds_value`.
- Funktionen läser bara nyckeln ur `Authorization` och skickar den och kroppen till databasen. All logik ligger i databasen. Kroppar över 8 kB sparas som `{ truncated: true }`.
- **CORS (ditt förtydligande):**
  - Anrop utan `Origin` godtas alltid (en riktig butik rapporterar server-side).
  - `https://testbutik.kroona.com`, `http://localhost:5174` och `http://127.0.0.1:5174` får `Access-Control-Allow-Origin`.
  - En annan Origin får svaret utan den rubriken, och webbläsaren stoppar då läsningen.

### 3. Testbutiken (`testbutik/`)
- **`testbutik/src/`:** `index.html` (produkterna), `product.html` (`/p/<id>`: bild, namn, kassa och Köp), `orders.html`, `app.js`, `style.css` och `.htaccess`.
- **Kassan** visar pris och frakt inklusive moms, och raden "Rapporteras till Kroona: värde exkl. moms" (pris / 1,25, avrundat till öre). Frakten skickas som `shipping_minor` (49 kr / 1,25 = 39,20 kr).
- **Klicket:** `cid` ur adressen sparas i `localStorage` i 30 dagar, och ett nytt `cid` skriver över. Utan `cid` går köpet att göra, men sidan säger att inget rapporteras.
- **Köp** skapar `TB-<tid>`, skickar köpet och visar svaret i klartext (status och provision, eller orsaken).
- **Ordrar** (i `localStorage`): Hel retur (det som återstår), Delretur (kronor inkl. moms, räknas om till exkl.) och Skicka igen. Svaret visas vid ordern.
- **Utseende:** gul rad "Testbutik – påhittad butik för test av Kroona. Inga riktiga köp.", systemtypsnitt, ljust och mörkt efter systemet, ingen Kroona-logotyp. Sidan har `noindex`.
- **`npm run testbutik:build`** → `testbutik/dist/`:
  - `products.json` (11 rader med pris ur `testbutiken-v5.csv`; raden utan pris hoppas över).
  - `config.js` med funktionens adress och nyckeln ur `testbutik/.env`.
  - Bygget stoppar om nyckeln inte börjar med `kr_test_`, och tar bort `dist/` om något som liknar `sb_secret_`, `service_role` eller värdena i `.env.local` hamnar där.
  - Kommentaren i `app.js` och `config.js` säger att nyckeln bara får ligga öppet för en påhittad butik och att en riktig butik alltid rapporterar server-side.
- **`npm run testbutik:dev`** bygger och serverar `dist/` på http://localhost:5174, med `/p/<id>` → `product.html` som på Loopia.

### 4. `npm run tracking:verify`
E1-kontrollerna finns kvar. E2 ligger i `scripts/lib/conversion-checks.ts` och provar mot den deployade funktionen:
- Avtalet (10 %, 14 dagar, nyckelns prefix), att HomeRoom och Testmärket saknar avtal, och cron-jobbet.
- **Testfall 1–6 i 1c**, där fall 1 har fyra rader i historiken.
- **Gäst via GET** (ditt förtydligande): klick via GET mot `go` → köp → godkänt med `user_id` null.
- **Gäst via insert:** klick med gästens `user_id` → köp → köpet har gästens `user_id`.
- `bad_key`, `wrong_organization` (klick från HomeRoom), `unknown_click`, `invalid_payload` (EUR, decimaltal, negativt), `not_returnable` (på confirmed), `return_exceeds_value`, `duplicate_return`, `unknown_order`, och att alla tio orsakerna sparas.
- CORS: preflight för de tre adresserna, ingen rubrik för en annan Origin, och **köp utan Origin godkänns**.
- Provisionssatsen ändras till 20 %: ett nytt köp får 20 %, det gamla behåller 10 % även när en retur räknar om provisionen, och köpets sats går inte att ändra. Satsen återställs alltid.
- Anon och en vanlig användare: inga rader i de fem tabellerna, ingen skrivning, och `42501` på alla adminfunktioner och på `conversion_report`/`conversion_return`.
- Skriptet tar bort sina köp (alla order-id börjar med `VERIFY-`), avvisningar och klick. Det använder nyckeln i `testbutik/.env` och skapar ingen ny.

## Egna beslut
- **`is_test` på avtalet styr nyckelns prefix.** `organizations` har ingen flagga för påhittad, och `hidden` betyder inte påhittad.
- **`admin_conversion_end_return_period(id)`** är en ny adminfunktion för provet. Den skriver en rad pending → pending ("Returperiodens slut satt till nu"). Därmed blir det fyra rader i fall 1, som briefen säger (skapad, returperioden avslutad, confirmed, paid). Utan den raden hade det blivit tre. Ändringen ligger i en egen migration, eftersom den första redan var pushad.
- **Delretur loggas inte i historiken**, eftersom statusen inte ändras. Returen finns i `conversion_returns`.
- **Egen enum `conversion_channel`** (`direct`, `network`) i stället för `commercial_mode`. Ett köp har aldrig kanalen `none`.
- **Retur med beloppet 0** avvisas som `invalid_payload`.
- **Hel retur i testbutiken** skickar det som återstår efter tidigare delreturer, så att knappen fungerar även efter en delretur.
- **CSS:en i testbutiken har egna hex-värden.** Den är en fristående sajt och inte en del av appen, så `theme/` gäller inte.
- **Statusbyten kontrolleras av en trigger.** Det skyddar också mot ändringar för hand i Studio.

## Avvikelser och noteringar
- **`list:verify` finns inte som npm-skript.** Listmotorn kontrolleras i `db:verify` (`verify-list.ts`), och den gick igenom. Jag lade inte till något skript.
- **Supabase-CLI:n är nu v3.5.0.** `db push` kräver `--remote` och `--yes` mot produktion. CLI:n hittar inte inloggningen i nyckelringen själv, så deploy och advisors kördes med `SUPABASE_ACCESS_TOKEN` hämtad ur nyckelringen (posten "Supabase CLI"). Den första deployen hängde utan felmeddelande.
- **Det lokala provet gjordes utan webbläsare**, eftersom Chrome-tillägget inte var anslutet. Sidorna, `config.js` och `products.json` hämtades från `localhost:5174`. Preflight och köp skickades med `Origin: http://localhost:5174` och nyckeln ur den serverade `config.js`, med samma belopp som kassan räknar fram (299 kr → 239,20 kr exkl. moms). Svaret var 201 pending med provision 23,92 kr, och köpet syntes i databasen med historikraden null → pending. Provet togs bort efteråt. `app.js` är syntaxkontrollerad. Klicken i sidan har inte provats i en webbläsare, så det sker i telefonen.
- **Advisors:** varningen "security definer kan köras av authenticated" gäller de sex nya adminfunktionerna, på samma sätt som portalens. Det är avsikten: portalen anropar dem som inloggad, och funktionen kontrollerar admin.

## Verifiering
- `tracking:verify` (E1 och E2), `feed:verify` (30 ✅), `db:verify` (128 ✅, med listmotorn) och `portal:verify` (15 ✅) visar bara ✅.
- tsc är rent i appen och i `portal/`.
- `npm run testbutik:build` går utan fel, och `dist/` innehåller ingen hemlig nyckel.
- `conversions` och `conversion_rejections` var tomma när jag slutade.

## Publicering på Loopia
1. **Bygg** på datorn (Node 24). `testbutik/.env` finns redan med rätt nyckel.
   ```
   npm run testbutik:build
   ```
   Resultatet hamnar i `testbutik/dist/`: `index.html`, `product.html`, `orders.html`, `app.js`, `style.css`, `config.js`, `products.json` och den dolda filen `.htaccess`.
2. **Subdomänen** i Loopia Kundzon:
   - Lägg till `testbutik.kroona.com` under domänen kroona.com och koppla den till webbhotellet. Loopia skapar mappen, oftast `testbutik.kroona.com/public_html`.
   - Slå på SSL för subdomänen (Loopias gratis Let's Encrypt). `.htaccess` skickar sedan all trafik till https.
3. **Ladda upp innehållet i `dist/`**, inte mappen själv, till subdomänens `public_html`:
   - **FTP** (t.ex. Cyberduck eller FileZilla) med FTP-kontot från Kundzon. Slå på "visa dolda filer", så att `.htaccess` kommer med.
   - **Eller Loopias filhanterare** i Kundzon. Kontrollera efteråt att `.htaccess` finns.

   Vid nästa uppladdning skriver du över alla filer. Filnamnen har ingen hash, och css/js cachas i en timme.
4. **Prova:** öppna `https://testbutik.kroona.com/p/TB-1001` direkt. Produktsidan ska visas (inte 404), med texten "Inget klick från Kroona". `http://` ska leda till `https://`.

**I Supabase behövs ingen ändring:** `conversion` är deployad och tillåter redan `https://testbutik.kroona.com`.

**Ny nyckel** behövs bara om den läckt utanför testbutiken. Kör då `select public.admin_agreement_new_key(id) from organizations where slug = 'testbutiken';` i Studio, lägg in den i `testbutik/.env`, bygg och ladda upp `config.js` igen. Den gamla nyckeln slutar gälla direkt.

## SQL för ditt prov i Studio
Studio (SQL Editor) räknas som admin. Byt `<id>` mot köpets id från steg 1.

```sql
-- 1. De senaste köpen
select id, order_id, status, value_minor, commission_minor, returned_minor,
       commission_rate, return_period_ends_at, user_id, click_id, created_at
from public.conversions
order by created_at desc
limit 10;

-- 2. Sätt returperiodens slut till nu (bara pending)
select public.admin_conversion_end_return_period('<id>');

-- 3. Kör samma steg som cron-jobbet: pending med passerad returperiod → confirmed
select public.admin_conversions_confirm_due();

-- 4. Markera som betald (bara från confirmed)
select public.admin_conversions_mark_paid(array['<id>']::uuid[]);

-- 5. Historiken
select from_status, to_status, reason, actor, created_at
from public.conversion_status_history
where conversion_id = '<id>'
order by created_at;

-- Allt om köpet på en gång (historik, returer och klicket)
select public.admin_conversion('<id>');

-- Returerna och avvisningarna
select r.return_id, r.amount_minor, r.created_at, c.order_id, c.status, c.commission_minor
from public.conversion_returns r join public.conversions c on c.id = r.conversion_id
order by r.created_at desc;

select reason, endpoint, payload, created_at
from public.conversion_rejections
order by created_at desc
limit 20;

-- Cron-jobbet och dess senaste körningar
select jobname, schedule, active from cron.job;
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
```

## Fynd utanför uppgiften (inte åtgärdade)
- **Gäster når inte Testbutiken i appen**, eftersom den är dold för alla utom Kroona-admin. I praktiken har gästköp i Testbutiken därför `user_id` null via GET. Fall 6 (köp med gästens `user_id`) provas bara i skriptet, med ett klick som skrivs direkt i tabellen.
- **Ordrarna i testbutiken ligger i webbläsarens `localStorage`.** Ett köp i Safari syns inte i en annan webbläsare.
- **`admin_conversion_rejections`** (läsning av avvisningar för portalen) finns inte. E4 behöver den troligen.
- **`conversions.click_id` är `not null`.** E3 (Awin) behöver kanske ta emot köp där `clickref` saknas.
- **`go` och `conversion` saknar en spärr mot många anrop.** Vem som helst med Testbutikens öppna nyckel kan skapa köp för Testbutiken. Det godtas för en påhittad butik.
