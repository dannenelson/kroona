# Rapport brief 103: klicket, redirect och klicklogg (steg E1)

Klar 2026-12-04. Commiten `7079ba8` (steg E beslutat, brief 103) pushades först. Bygget ligger i `a597f78`.

**Kvar för dig:** proven i telefonen (sist i rapporten). Adressen `testbutik.kroona.com` svarar inte förrän testbutiken finns (E2), och det är väntat.

## Vad som gjordes

### 1. Databasen
| Migration | Innehåll |
|---|---|
| `20261204142551_clicks.sql` | Tabellen `clicks`, enumen `click_origin` och admin-policyerna för dolda säljare |
| `20261204142647_clicks_channel_mode.sql` | `clicks.channel` får typen `commercial_mode` (se Avvikelser) |

- **`clicks`:**
  - `click_id` är unik och har en check på formen (`^kr_[a-z0-9]{12}$`).
  - Tabellen har `offer_id`, `product_id`, `variant_id`, `seller_organization_id`, `source_id`, `channel`, `network`, `user_id`, `origin` (`product_detail`, `dialog`, `web`), `target_url`, `created_at` och `valid_until`.
  - `created_at` har default `now()`, och `valid_until` har default `now() + interval '30 days'`. Ingen kolumn är genererad.
  - Inget IP och ingen user agent sparas.
- **Klick försvinner aldrig via cascade:**
  - `offer_id`, `product_id`, `variant_id`, `source_id` och `user_id` har `on delete set null`.
  - `seller_organization_id` har `on delete restrict`.
- **Index:**
  - `click_id` har ett unikt index (via villkoret).
  - Briefens index finns på `offer_id`, `user_id` och `created_at`.
  - Dessutom index på `product_id`, `variant_id`, `seller_organization_id` och `source_id`, så att borttagning i föräldern inte söker igenom alla klick.
- **RLS** är påslaget utan policyer, och `revoke all` gäller för anon och authenticated. Bara `go` (service role) skriver.
- **`commercial_mode`** är kontrollerat i databasen: HomeRoom har `network`, Testbutiken och Testmärket har `direct`. Det kontrolleras också i `tracking:verify`.
- `db push` och `migration list` stämmer.

### 2. Edge Function `go` (deployad, `verify_jwt = false`)
- **`supabase/functions/go/link.ts`:** ren länkfunktion och `newClickId`.
  - **direct:** `cid=<click_id>` läggs sist i frågesträngen, före `#`. En befintlig `cid` ersätts.
  - **awin:** `clickref` läggs direkt före `ued` (cread.php) eller `p` (pclick.php). En befintlig `clickref` tas bort. Från och med `ued=` lämnas allt orört, eftersom destinationen kan ha egna parametrar.
  - **Annat nätverk eller `none`:** länken skickas oförändrad och funktionen loggar en varning.
  - **`click_id`:** `crypto.getRandomValues` med rejection sampling (värden ≥ 252 kastas), så att alla 36 tecken är lika troliga.
- **`index.ts`:**
  - **POST `{ offer_id, origin }`:** svarar `{ url, click_id }`. Användaren läses ur JWT:n med `auth.getUser`, och adminflaggan ur `profiles.is_kroona_admin`. Ett `user_id` i kroppen tas aldrig emot.
  - **GET `/functions/v1/go/<offer_id>?from=<origin>`:** svarar 302. En okänd eller saknad `from` blir `web`.
  - **404** om erbjudandet saknas, inte är `active`, saknar länk, eller om säljaren inte är aktiv. En dold säljare godtas bara för admin (POST) eller via GET. Avvisade anrop sparar inget klick.
  - **400** om POST har en okänd `origin`.
  - Ingen CORS och inga cookies.

### 3. Appen
- **`lib/db/clicks.ts`:** `clickOffer(offerId, origin)` gör POST till `go` med sessionens token (gästen eller den inloggade).
- **`onOffer` i `app/product/[id].tsx`:**
  - Inlästa erbjudanden går via `go`, och svarets `url` öppnas med `Linking.openURL`.
  - Vid fel visas snackbaren "Det gick inte att öppna butiken. Försök igen." Erbjudandets egen länk öppnas aldrig som reserv.
  - Haptiken är som förut. Ingen spinner visas, och ett andra tryck medan anropet pågår ignoreras.
  - Seedens dummyerbjudanden gör som förut.
  - TEMP-kommentaren är borta, och `grep "TEMP steg E"` ger bara träffar i briefen själv.
- **Erbjudandets id:**
  - `OFFER_SELECT` hämtar `id` och inte längre `url`.
  - `toOffers` sätter `offer.offerId` = id:t för det billigaste erbjudandet i säljarens grupp. Det är samma rad vars länk öppnades förut.
  - `Offer.url` är nu valfritt i typen. Fältet finns bara kvar för seedens `data/offers.ts`, som `scripts/seed.ts` skriver till databasen.

### 4. Testbutiken och testfilen
- **`testbutiken-v5.csv`** = v4 där `aw_deep_link` och `merchant_deep_link` är bytta till `https://testbutik.kroona.com/p/<merchant_product_id>`. Ingen annan kolumn ändrades (kontrollerat med diff).
- **v5 är inläst:** 10 erbjudanden uppdaterades. De 2 felraderna är samma som i v4.
- **`feed:verify`** har ett nytt avsnitt för v5. Det kontrollerar att filen har de nya länkarna, att Testbutikens aktiva erbjudanden har dem och att den senaste körningen gav `offer_changed` för `url` på varje erbjudande (10 av 10).

### 5. `npm run tracking:verify`
Skriptet har 13 enhetstester av länkfunktionen och 18 kontroller mot databasen och funktionen. Det tar bort sina egna klick efteråt. Alla kontroller i briefen finns med. Dessutom kontrolleras:
- att POST med bara den publika nyckeln loggar klicket utan `user_id`
- att GET med `?from=dialog` ger `origin = dialog`
- att avvisade anrop inte sparar något klick

## Egna beslut
- **Så når admin Testbutiken:** tre extra SELECT-policyer för `authenticated` med `(select private.is_kroona_admin())`, på `organizations`, `brands` och `offers` (status active/expired). `products` följer med via den befintliga `exists`-policyn. Dev-sidan (Komponenter) har fått avsnittet "Testbutiken (brief 103)" med en pill per produkt som öppnar Produktdetalj. För andra än admin står "Bara för Kroona-admin". Listmotorn, sökningen och flödena är oförändrade, så Testbutiken syns inte där ens för admin.
- **Så såg Awin-länkarna ut:** alla 604 HomeRoom-erbjudanden har formen `https://www.awin1.com/pclick.php?p=<id>&a=1326957&m=12846`. Inga är `cread.php`, ingen har en befintlig `clickref` och ingen har `#`. Resultatet blir `pclick.php?clickref=kr_…&p=…&a=…&m=…`. cread.php hanteras ändå och har enhetstester.
- **Köp-ytor:** bara Produktdetalj har en köp-knapp. Dialogen och övriga skärmar har ingen.

## Var Testbutiken och Testmärket syns för admin (admin-policyerna)
Det är okej i 0.5 enligt ditt beslut. Inloggad som Kroona-admin syns de dolda säljarna i dessa PostgREST-frågor:
- **Produktdetalj, Köp hos:** Testbutikens erbjudanden visas. På den delade produkten (Konstsmide Snögubbe, samma EAN som HomeRoom) står Testbutiken bredvid HomeRoom.
- **Produktdetalj för Testbutikens egna produkter** (Testbutikens Egna, Testmärket) går att öppna. För andra ger de "finns inte".
- **`fetchRetailers` (`useRetailers`):** Testbutiken och Testmärket kommer med i butikslistan. Den används för namn och logotyp i Upptäck varumärken (`DiscoverBrandsRow`), filterraden och filterarket (namn på vald butik) samt partnersidan, så `/partner/testbutiken` går att öppna.
- **Följ-indexet (`lib/db/userData.ts`):** Testbutiken, Testmärket och deras varumärken kommer med, så admin kan följa dem.
- **Varumärkesfilter i `fetchProducts`** (t.ex. `brand = Testmärket`) ger träffar.
- Listmotorn (`list_products`, facetter, flöden, sökning och dialogens sökning) använder sina egna regler och visar dem inte.

## Avvikelser från briefen
- **`channel` använder typen `commercial_mode`** (`network`, `direct`, `none`) i stället för en egen enum med bara direct och network. Briefen säger att klicket sparas även för `none`, och då behövs ett värde för det. Bytet ligger i en egen liten migration (`clicks_channel_mode`), eftersom den första redan var pushad. Tabellen var tom.
- **`portal:verify` väljer nu Testbutikens senaste körning med en ny produkt (v4)** i stället för den senaste körningen med händelser. v5 har bara `offer_changed`, och annars hade v4-kontrollerna fallerat.
- **Adminvägen (dold säljare via POST som admin) provas inte i skriptet,** eftersom skripten saknar admin-inloggning. Den provas i telefonen (steg 2 nedan).
- **`go` deployades med `--use-api`.** Den vanliga deployen (lokal bundling) hängde i över två minuter och stoppades.

## Verifiering
- `tracking:verify`, `feed:verify`, `db:verify` (128 ✅, inklusive listmotorn) och `portal:verify` visar bara ✅.
- tsc är rent i appen och i `portal/`.
- Metro (egen port 8099, stängd efteråt) byggde iOS-bundlen.
- Två röktestklick från GET togs bort för hand. `clicks` var tom när proven i telefonen började.

## Fynd utanför uppgiften (inte åtgärdade)
- `go` svarar på GET även utan `apikey`, eftersom JWT-kontrollen är av. Det är avsikten med webbvägen, men vem som helst kan skapa klickrader för aktiva erbjudanden genom att anropa adressen. En spärr mot många anrop (rate limit) hör till Fas 1 och den egna domänen.
- Supabase-CLI:n är v2.101.0, och v3.5.0 finns.

## Prova i telefonen
1. **HomeRoom:** öppna en HomeRoom-produkt och tryck Köp hos Homeroom. HomeRoom ska öppnas via Awin. Den nya raden i `clicks` (Studio) ska ha `channel = network`, `network = awin` och `target_url` med `clickref=kr_…`.
2. **Testbutiken som admin:** logga in som daniel@kroona.com. Öppna Komponenter (dev-länken på Hem), sedan avsnittet "Testbutiken (brief 103)", och välj en produkt. Tryck Köp hos Testbutiken. Safari ska öppna `testbutik.kroona.com/p/TB-…?cid=kr_…` (sidan svarar inte än). Raden i `clicks` ska ha `channel = direct`.
3. **Som gäst:** logga ut och gör som i steg 1. Klicket ska sparas med gästens `user_id` (det anonyma kontots id).
