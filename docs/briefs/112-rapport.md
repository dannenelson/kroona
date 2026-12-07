# Rapport brief 112: sidor för varumärken utan ägare

Klar 2026-12-07. En commit (se `git log`). tsc är rent, Metro bygger (`expo export --platform ios`), och `db:verify` och `feed:verify` är gröna. `db:verify` gick hela vägen, så den täcker även brief 111.

**Migrationen:** `20261207140000_unowned_brand_follows.sql` provkördes i en transaktion som rullades tillbaka, och Daniel pushade den.

**Kvar för dig:** testa på enheten i ljust och mörkt läge:
- Öppna tre HomeRoom-varumärken från märket på Produktdetalj, t.ex. AC Design Furniture, Karup och Rowico Home.
- Följ dem och se dem i Sparat → Följer → Varumärken och i Följer-flödet.
- Kontrollera att J.Lindeberg ser ut som förut, och att Filippa K har fått Säljs hos (Återbruket, Budrummet).

## Inventering
1. **Varumärken i datan:** `public.brands` (slug, namn, `owner_organization_id` eller tomt, logga, beskrivning, status).
   - Det finns 78 varumärken: 72 utan ägare (från flöden) och 6 med ägare.
   - Av dem är 2 dolda, Testmärket och Testbutikens Egna.
   - 76 har synliga produkter: 71 utan ägare och 5 med.
   - Briefens siffra 224 avser hela HomeRoom-filen. Bara en del av den är inläst.
   
   Partnerdetalj (`/partner/[id]`) slog upp `id` bland organisationerna (`Retailer`, med id = organisationens slug). Varumärken utan ägare saknade organisation och hade alltså ingen sida.
2. **Märket på Produktdetalj:** det blev tryckbart med `getRetailerForBrand`, som bara hittar en organisation av typen brand med samma `brandName`. Ett märke utan ägare har ingen organisation, så det blev text.
3. **Följningar:**
   - Tabellen `follows` (`target_type` brand, store, collection, area eller person) klarade redan varumärken utan ägare.
   - Appens nyckelindex (`followTargets` i `lib/db/userData.ts`) tog bara med varumärken med ägare, via organisationens slug.
   - Följer-flödet (`private.feed_source`) förstod bara organisationernas slugs.

## Vad som gjordes
- **`lib/brandPages.ts`:**
  - `unownedBrandPage`: en sida byggd ur varumärket (id = varumärkets slug, initialer, `unowned: true`, följare som dummy).
  - `getBrandOrRetailerPage`: sidan för ett id, där organisationen går först.
  - `getBrandPage`: sidan för produktens märke. Ägarens profil om den finns, annars varumärkets egen.
- **`lib/db/brands.ts`:** `useBrands()` hämtar alla aktiva varumärken (slug, namn, om det har ägare) en gång.
- **Partnerdetalj, varumärke utan ägare:** samma skärm och hierarkirörelse som förut.
  - **Hero:** första produktens bild i Rekommenderat, initialavatar, namn, områden ur produkterna, Följ och antal följare.
  - **⋯-menyn:** Följ/Sluta följa och Dela.
  - **Hållbarhet:** "Ej redovisat" med raden "Varumärket har inte redovisat sin hållbarhet hos Kroona än." (`missingNote` på `SustainabilitySection`).
  - **Säljs hos:** butikerna ur listans fasett Butik, i rader som Varumärken i Sparat (logotyp eller initialer och namn). Tryck öppnar butikens sida.
  - **Produkter:** filter och lista som förut.
  - **Inget Om**, och inga tomma rutor.
- **Produktdetalj:** märket är tryckbart för alla produkter och ser likadant ut som förut.
- **Följ för alla varumärken:**
  - Varumärken utan ägare följs med sin slug (`brandFollowKey`), både i följindexet och på sidan.
  - Kortets och Produktdetaljs menyval "Följ <märke>" (`useBrandFollowItem`) finns nu för alla märken.
  - Sparat → Följer → Varumärken visar dem.
- **Migrationen:** `private.feed_source` slår upp en nyckel som är slugen för ett aktivt varumärke utan ägare och ger varumärkets produkter i Följer-flödet.
- **Kontroller** (`scripts/verify-brands.ts`, i `db:verify`):
  - Alla 76 varumärken med synliga produkter har en sida, uppslaget som appen gör som anon.
  - De 71 varumärkena utan ägare öppnas med sin slug.
  - De 5 med ägare öppnar ägarens profil.
  - För ett varumärke utan ägare: inget Om, ingen logotyp, inga certifikat och "Ej redovisat".
  - Säljs hos har minst en butik.
  - Följer-flödet ger märkets alla produkter (35 av 35).

## Avvikelser från briefen
- **Säljs hos finns på alla varumärkessidor** (Daniel 2026-12-07, efter första leveransen, där den bara fanns på varumärken utan ägare):
  - Varumärket självt räknas inte.
  - Filippa K, H&M och Lindex visar Återbruket och Budrummet.
  - J.Lindeberg och Weekday säljs bara av sig själva och får ingen sektion.
- **Antal följare för varumärken utan ägare är ett stabilt dummyvärde ur slugen** (12–491), eftersom de inte finns i `RETAILER_FOLLOWERS`.
- **Inte testat på enhet.**

## Egna beslut
- **Varumärkets slug som id i adressen och som följnyckel.** Den krockar inte med någon organisation, samling, något område eller någon profil (kontrollerat). Om ett varumärke får en ägare pekar samma följning (varumärkets id i `follows`) på ägarens profil.
- **Initialer:** första bokstaven i de två första orden ("AC Design Furniture" blir "AD").
- **Märket på produktkorten är fortfarande inte tryckbart**, som briefen anger. Menyvalet "Följ <märke>" finns nu för alla märken.

## Dokument
- `docs/plan.md`: designpunkt 3 är bockad.
- `docs/wireframes.md` §3: varumärke utan ägare.
- `docs/designsystem.md` §25: texten "… hos Kroona än".
- `docs/spec-forslag.md` B1: tillägget om incitamentet (Daniel 2026-12-07).
- `docs/fas05-datamodell.md` Varumärke: adress och följning.

## Utanför uppgiften
- `getRetailerForBrand` i `lib/catalog.ts` används inte längre av appen. Den ligger kvar.
