# Brief 103 — Klicket: redirect och klicklogg (steg E1)

**Mål:** Varje tryck på "Köp hos …" går via Kroona. Klicket sparas med ett eget click_id, och användaren skickas vidare till butiken med id:t i länken: `cid` för direktbutiker och `clickref` för Awin.

**Fas:** 0.5, steg E1. Steg E är uppdelat i E1 (klicket, den här briefen), E2 (direktspåret: köp, retur och provision mot testbutiken), E3 (nätverksspåret: köpen hämtas från Awin) och E4 (portalen: Klick och köp). Beslut Daniel 2026-12-04, se `fas05-datamodell.md` 1c.

---

## Bakgrund

- **I dag** öppnar köp-knappen erbjudandets länk direkt (`Linking.openURL(offer.url)` i `app/product/[id].tsx`, märkt "TEMP steg E"). Inget loggas.
- **Spec §6 och 1c:** klickloggen ligger alltid server-side och är källan till sanning för klick. Redirecten är `kroona.com/go/[erbjudande_id]`. I 0.5 är det en Edge Function i Supabase; egen domän kommer i Fas 1.
- **Två spår, samma klick:**
  - **Direktavtal** (`organizations.commercial_mode = 'direct'`, t.ex. Testbutiken): `cid=<click_id>` läggs till på butikens länk.
  - **Nätverk** (`commercial_mode = 'network'`, HomeRoom via Awin): erbjudandets länk är Awins spårningslänk (`aw_deep_link`). `clickref=<click_id>` läggs till. Awin vill att clickref ligger **före** destinationsadressen (parametrarna `ued` i `cread.php` och `p` i `pclick.php`). Awin tillåter högst 250 tecken och inte tecknen `#&+`.
- **Utan inloggning:** man kan klicka vidare, och klicket loggas ändå. Appen har alltid ett anonymt konto sedan steg C, men GET-vägen (webben) har ingen JWT.
- **Testbutikens produkter är dolda** i appen (organisationen har `status = 'hidden'`, beslut i D2). För att kunna prova klicket ska en Kroona-admin nå dem. Vanliga användare ska inte se dem.
- **Testfilens länkar** pekar på `testbutiken.example`. Testbutiken blir `https://testbutik.kroona.com` i E2.

## Läs först

- `docs/fas05-datamodell.md` Del 1a (Klick och Konvertering) och Del 1c (hela, inklusive beslut 2026-12-04)
- `docs/spec-forslag.md` avsnitt I
- `app/product/[id].tsx` (`onOffer`), `lib/db/map.ts` (`OFFER_SELECT`, `external`), `lib/db/queries.ts`
- `data/feedSources.ts`, `supabase/fixtures/feeds/testbutiken-v4.csv`, `scripts/feed-verify.ts` (eller motsvarande för `feed:verify`)
- Migrationerna för `offers`, `sources`, `organizations`, `hidden_sellers` och listmotorn
- `supabase/functions/claude-proxy/` (hur JWT:n läses i en befintlig funktion)
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`

## Inventera först (Plan Mode)

1. **Var i appen ett erbjudande öppnas** (Produktdetalj, och om dialogen eller någon annan yta har en köp-knapp). Alla ska gå via `go`.
2. **Minsta ändringen så att en Kroona-admin når Testbutikens produkter och köp-knapp** utan att vanliga användare påverkas. Exempel: Produktdetalj och sökningen visar dolda säljare för admin. Kräver det ändringar i många listfunktioner, föreslå en enklare väg (t.ex. en rad på dev-sidan som listar Testbutikens produkter och öppnar Produktdetalj) och fråga Daniel innan du bygger.
3. **Hur appen får erbjudandets id.** `OFFER_SELECT` hämtar inte `id` i dag.
4. **Hur Awin-länkarna i HomeRoom-filen ser ut** (`cread.php` med `ued`, `pclick.php` med `p`, eller båda), så att clickref hamnar rätt.

---

## Gör

### 1. Databasen
- **Tabellen `clicks`:**
  - `click_id` text, unik, format `kr_` + 12 tecken (gemener och siffror, kryptografiskt slumpad)
  - `offer_id`, `product_id`, `variant_id` (kan vara null), `seller_organization_id`, `source_id`
  - `channel` (`direct` eller `network`, från organisationens `commercial_mode` vid klicket) och `network` (t.ex. `awin`, annars null)
  - `user_id` (null utan inloggning; `on delete set null`, som i Del 2 punkt 7)
  - `origin` (var i appen: `product_detail`, `dialog`, `web` …; kontrollerad lista)
  - `target_url` (adressen användaren skickades till, med cid eller clickref)
  - `created_at` och `valid_until` (= `created_at` + 30 dagar, spec §5)
  - **Inget IP och ingen user agent.**
  - Index på `click_id`, `offer_id`, `user_id`, `created_at`.
- **RLS påslaget utan policyer för anon och authenticated.** Bara funktionen `go` (service role) skriver. Ingen läser klick från appen i 0.5.
- **`organizations.commercial_mode`:** kontrollera att HomeRoom är `network` och Testbutiken samt Testmärket `direct` i databasen, inte bara i `data/feedSources.ts`.

### 2. Edge Function `go`
- **POST** `{ offer_id, origin }` från appen. Läser användaren ur JWT:n om den finns (tar aldrig emot ett user_id i kroppen). Svarar `{ url, click_id }`.
- **GET** `/go/<offer_id>?from=<origin>` svarar med 302 till samma adress (för webben och för test från datorn). `origin` blir `web` om `from` saknas.
- **Avvisa** med 404 om erbjudandet inte finns, inte är aktivt, saknar länk eller om säljaren inte är aktiv. Säljare som är dolda (`status = 'hidden'`) godtas bara när anroparen är Kroona-admin, eller när anropet är GET (så att Testbutiken kan provas från datorn).
- **Länken byggs så här:**
  - `direct`: `cid=<click_id>` läggs till på erbjudandets länk. Befintliga parametrar och `#` behålls.
  - `network` + `awin`: `clickref=<click_id>` läggs till före `ued`/`p`. Finns redan en clickref ersätts den.
  - Andra nätverk eller `none`: länken skickas oförändrad, klicket sparas ändå och funktionen loggar en varning.
- Bygg länkfunktionen som en ren funktion med egna enhetstester (se Klart när).
- **CORS behövs inte** för appen. Lägg inte till fler ursprung än nödvändigt.
- Deploya med `verify_jwt = false` (GET har ingen JWT). Läs JWT:n själv i POST, som i `claude-proxy`.

### 3. Appen
- `onOffer` anropar `go` (POST) via en funktion i `lib/db/` och öppnar svarets `url` med `Linking.openURL`. Ta bort TEMP-kommentaren.
- Fel eller nätverksfel: snackbar "Det gick inte att öppna butiken. Försök igen." Ingen fallback till erbjudandets länk utan klick (då försvinner spårningen).
- Seedens dummyerbjudanden (utan källa) gör som i dag (snackbaren "Du skulle nu gå till …").
- Haptiken och känslan ska vara som i dag. Visa ingen spinner om svaret kommer inom cirka 300 ms.
- Appen behöver inte längre `url` för att öppna butiken. Behåll fältet om något annat använder det; annars ta bort det ur `OFFER_SELECT`.

### 4. Testbutiken och testfilen
- **`testbutiken-v5.csv`** = v4 med `aw_deep_link` och `merchant_deep_link` ändrade till `https://testbutik.kroona.com/p/<merchant_product_id>`. Inget annat ändras.
- `feed:verify` slutar nu på v5. Lägg till en kontroll att länkarna bytts (`offer_changed` för fältet länk).
- Kör v5 mot databasen så att Testbutikens erbjudanden har de nya länkarna.
- Adressen svarar inte förrän Daniel lagt upp testbutiken i E2. Det är väntat.

### 5. Kontroller: `npm run tracking:verify`
- Anon och en vanlig användare kan inte läsa eller skriva `clicks`.
- POST med gästens JWT skapar ett klick med rätt `user_id`, `channel`, `origin` och `valid_until` = +30 dagar.
- GET utan JWT ger 302 och ett klick med `user_id` null och `origin = 'web'`.
- Ett HomeRoom-erbjudande får `clickref` på rätt plats. Ett Testbutiken-erbjudande får `cid`.
- Utgånget erbjudande, okänt id och dold säljare via POST som icke-admin ger 404.
- Länkfunktionens enhetstester: `cread.php?...&ued=…`, `pclick.php?...&p=…`, en länk som redan har clickref, en direktlänk med och utan `?` och `#`.
- Skriptet tar bort sina egna klick efteråt.

---

## Gör INTE

- Konverteringar, retur, provision, statusar eller konverterings-API:t (E2).
- Testbutikens webbsida (E2).
- Hämtning från Awins API (E3).
- Portalsidan Klick och köp (E4).
- Egen domän (`kroona.com/go/…`). Det är Fas 1.
- IP, user agent, fingeravtryck eller cookies i klickloggen.
- Riktiga köp hos HomeRoom (beslut Daniel 2026-12-04: senare).

## Klart när

- Migrationen ligger i `supabase/migrations/`, `db push` och `migration list` stämmer, och `go` är deployad.
- `tracking:verify`, `feed:verify`, `db:verify` och `portal:verify` visar bara ✅.
- tsc är rent i appen och i `portal/`, och Metro startar.
- `grep -n "TEMP steg E"` ger inga träffar.
- **Prov i telefonen (Daniel):**
  1. Köp hos Homeroom på en HomeRoom-produkt öppnar HomeRoom via Awin. Raden i `clicks` har `channel = network` och `target_url` med `clickref=kr_…`.
  2. Inloggad som admin: köp på en Testbutiken-produkt öppnar `testbutik.kroona.com/p/…?cid=kr_…` (sidan svarar inte än). Raden i `clicks` har `channel = direct`.
  3. Utloggad (gäst): ett klick sparas med gästens `user_id`.

## Rapportera

`docs/briefs/103-rapport.md`:
- Vad som gjordes, per avsnitt ovan.
- Egna beslut, särskilt hur admin når Testbutiken och hur Awin-länkarna såg ut.
- Fynd utanför uppgiften, utan att åtgärda dem.
- Committa efter godkänd verifiering, enligt `CLAUDE.md`.
