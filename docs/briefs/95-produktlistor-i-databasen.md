# Brief 95 — Produktlistorna hämtar, filtrerar och sorterar i databasen

**Mål:** Produktlistorna i appen ska kännas lika snabba med 475 produkter (och senare tusentals) som med 20. Listorna hämtar en sida i taget, och filter, sortering, sökning och antal räknas i databasen i stället för i telefonen.

**Fas:** 0.5, steg D2. Ordningen efter den här (plan.md, 2026-12-03): **96** Hem och Följer utan hela katalogen · **97** dialogen söker i databasen · **98** fältkällor, rangordning, låsta fält och matchningskön.

---

## Varför (Daniels test 2026-12-03)

Med 475 produkter svarar kontextmenyer, Kategorivyn för Hem & inredning och Filter-sheeten med flera sekunders fördröjning. Orsakerna i koden:

1. **Alla kort ritas på en gång.** `ProductListView` lägger varje produkt i en vanlig `View` inuti en `ScrollView`. 475 `ProductCard` med kontextmeny, bild och övergång monteras direkt.
2. **Varje kort läser hela katalogen.** `ProductCard` anropar `useProducts()` och kör `getSimilarProducts` över alla produkter för att avgöra om "Visa liknande" ska visas. Det är 475 × 475 jämförelser vid varje rendering.
3. **Filter räknas i telefonen.** `useProductFilters` kör `applyFilters`, `sortProducts` och `quickPicks` över hela listan vid varje tryck, och Filter-sheeten räknar facetter (`facetValueCounts`, `countWith`) över allt igen.
4. **Listorna utgår från hela katalogen.** Sökning (`lib/search.ts`), Liknande och flera skärmar filtrerar `useProducts({})` eller `useCatalog()` i telefonen.

## Läs först

- `docs/plan.md` (Fas 0.5, steg D), `docs/briefs/94-rapport.md`
- `lib/db/` (alla filer), `lib/productFilters.ts`, `hooks/useProductFilters.ts`, `lib/search.ts`, `data/searchSynonyms.ts`, `lib/catalog.ts` (`getSimilarProducts`, `getProductsForArea`, `getCollectionProducts`)
- `components/ProductListView.tsx`, `ProductCard.tsx`, `FilteredProducts.tsx`, `FilterRow.tsx`, `FilterSheet.tsx`, `ResultBar.tsx`
- Skärmarna: `app/category/[id].tsx`, `app/results.tsx`, `app/search.tsx`, `app/area/[id].tsx`, `app/collection/[id].tsx`, `app/partner/[id].tsx`, `app/product/[id].tsx` (Liknande)
- `docs/wireframes.md` §10, `docs/designsystem.md` §26 (filter och sortering, beteendet ska vara detsamma)
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`, `react-native-best-practices`

## Inventera först (Plan Mode)

1. Lista alla ställen som använder `useCatalog()`, `useProducts({})` eller hela `products` för att filtrera, söka eller räkna. Märk vilka som hör till den här briefen (listorna nedan) och vilka som hör till 96 (Hem, Följer, samlingskort, SaveSheet, Profildetalj) och 97 (dialogen).
2. Beskriv exakt hur filtren fungerar i dag, så att SQL-versionen får samma resultat: erbjudandenivån (minst ett erbjudande som klarar skick, skickgrad, butik, i lager och nedsatt, och priset är det lägsta bland just dem), materialgrupper, typer, kön, hållbarhetsindex, quickPicks och hur facetternas antal räknas (värdet räknas med de andra valen, inte sitt eget).
3. Om `@shopify/flash-list` v2 (med `masonry`) fungerar med Expo SDK 58 och nya arkitekturen, eller vad du föreslår i stället för virtualiserad masonry.
4. Vilka lokala data som pekar på dummyprodukternas slugs ("1"–"20"): arkivet, Expo Go-lagringen, idékort, fixturer.

---

## Gör

### 1. Listmotorn i databasen
En SQL-funktion (eller två) som alla produktlistor använder:

- **`list_products(params jsonb)`** → en sida kortrader + `total`. Parametrar:
  - **Urval:** kategori (slug, med alla nivåer under), område, varumärke, säljare (organisation), samling (Kroonas och företagens: handplockad eller regel), sökord, `exclude_product` och `similar_to` (Liknande).
  - **Filter:** samma som `ProductFilterState` (skick, skickgrad, pris min/max, i lager, nedsatt, storlekar, färger, materialgrupper, varumärken, butiker, stilar, kön, typer/kategorier på nivå 3, hållbarhetsindex minst).
  - **Sortering:** `recommended` (utvalda, sedan nyast, sedan namn, som i 94), `relevance` (sök), `priceAsc`, `priceDesc`, `newest`.
  - **Sida:** `limit` (24) och en markör eller `offset`.
- **`product_facets(params jsonb)`** → antal för Filter-sheeten och snabbvalen: varje facettvärde med antal (räknat med övriga val, som i dag), prisintervall och totalt antal.
- Kortraden innehåller det `ProductCard` behöver och inget mer: slug, namn, varumärke, första bilden och proportion, pris och ordinarie pris (enligt filtren), om det finns begagnat, Nyhet, betyg, hållbarhetsindex.
- **Förberäkna** det som filtreras ofta (lägsta pris per skick, färger, storlekar, materialgrupper, nivå 3, i lager) i en tabell eller materialiserad vy som uppdateras när en inläsning eller seed är klar. Välj själv och motivera. Index på det som filtreras och sorteras.
- **Sökning:** samma beteende som `lib/search.ts` (varje ord ska träffa namn, varumärke, kategori, stil eller material, med enkel böjning och synonymer; träff i namnet först). Använd Postgres (`unaccent`, `pg_trgm` eller fulltext med svensk konfiguration). Synonymerna får skickas med från appen eller ligga i en tabell, välj och motivera.
- Funktionerna körs med `security invoker` så att RLS gäller (dolda produkter och organisationer syns inte).
- **Mål:** under 50 ms per anrop med dagens data (visa `explain analyze` i rapporten), och en plan som håller för 50 000 produkter.

### 2. Appen
- **Hooks:** `useProductList(params)` med `useInfiniteQuery` (sida 24, nästa sida när man närmar sig slutet) och `useProductFacets(params)`. Föregående resultat ligger kvar medan nästa hämtas (`placeholderData`), så att listan aldrig blir tom vid filterbyte.
- **`useProductFilters`** behåller sitt gränssnitt mot skärmarna och komponenterna, men räknar inte längre i telefonen: tillståndet skickas som parametrar, och `shown`, antal och snabbval kommer från databasen. Tryck på ett filter ska ge synlig respons direkt (valet markeras), och hämtningen får vänta cirka 200 ms om fler tryck kommer.
- **`ProductListView`** blir virtualiserad (FlashList v2 med masonry, eller det du föreslog i inventeringen) i båda vyerna. Utseendet ska vara detsamma: kortaste kolumnen i masonry, en kolumn med L-kort, samma avstånd.
- **`ProductCard`** läser aldrig katalogen. "Visa liknande" visas alltid i menyn; skärmen Liknande har redan ett tomläge. Kortet ska vara `memo` och ta emot det den visar som props.
- **Skärmarna** som byter till listmotorn: Kategorivyn (alla nivåer, även Begagnat), Sökresultat, sökförslagen på Sök (förslag som ger träffar, räknat i databasen eller hämtat som en kort lista), Områdesdetalj, Samlingsdetalj (Kroonas och företagens samlingar), Partnerdetalj och Liknande på Produktdetalj.
- **Egna listor** (Sparade produkter, egna samlingar, önskelistor) är små och får fortsätta filtreras i telefonen, men hämtar bara sina egna produkter (`useProductsBySlugs`).
- **Laddning:** första sidan visar befintliga skelett. Nästa sida visar en diskret laddning längst ner. Shimmer läggs till senare (designtråden).

### 3. Små ändringar (Daniel 2026-12-03)
1. **Nyhet:** en produkt räknas inte som Nyhet om den kom med i sin källas första inläsning. Bara produkter som tillkommer i senare körningar är nya i 30 dagar. Dummyprodukterna behåller sin Nyhet som i dag. Lös det i databasen (t.ex. en flagga eller ett datum per produkt), inte i appen. Uppdatera `fas05-datamodell.md` (beslut 2 i 1a).
2. **Testbutiken döljs i appen:** organisationen och dess varumärke (Testbutikens Egna) får `status = 'hidden'`. Produkter som bara har erbjudanden från dolda organisationer syns inte i listor. Den HomeRoom-produkt som Testbutiken också säljer (regel 2) syns, men utan Testbutikens erbjudande. `feed:verify` ska fortfarande fungera (den kör med service role).
3. **Alla kategorier** följer trädets ordning (`position`), inte A–Ö.
4. **Samma bild på flera produkter:** `product_images.source_url` ska vara unik per produkt, inte i hela tabellen. Bildfasen får återanvända en redan uppladdad fil när samma adress finns på en annan produkt.
5. **Köp-knappen** öppnar erbjudandets `url` (Awins länk för HomeRoom) med `Linking.openURL`. Tillfälligt: i steg E ska klicket gå via Kroonas redirect och loggas. Markera koden med `// TEMP steg E`. Seedens dummyerbjudanden har påhittade länkar; för dem visas snackbaren som i dag.
6. **Läsbara slugs för dummyprodukterna** (`jlindeberg-blazer` i stället för `"7"`), samma regel som i 94. Lokala data som pekar på de gamla (inventeringen, punkt 4) ska fortsätta fungera. Välj mellan att migrera dem en gång eller att låta gamla slugs leda vidare, och motivera.

---

## Gör INTE

- Ändra Hem-hyllorna, Följer-flödet, samlingskorten på Hem, SaveSheet eller Profildetalj. De använder fortfarande hela katalogen och byts i **96**.
- Ändra dialogen (systemprompten med 120 produkter). Det är **97**.
- Ändra utseendet på listor, kort, Filter-sheeten eller Kategorivyn. Flikar och pillar enligt spec-forslag F2, shimmer, varumärkessidor och vägen till butiken tas i designtråden.
- Höja urvalet för HomeRoom (25 per kategori gäller).
- Bygga redirect eller klicklogg (steg E).
- Ta bort `lib/search.ts`, `applyFilters` och liknande innan inget längre använder dem. Ta bort det som blir oanvänt i slutet och lista det i rapporten.

## Klart när

- [ ] `supabase db push` går igenom och `migration list` stämmer.
- [ ] `db:verify` och `feed:verify` visar bara ✅. Lägg till kontroller för listmotorn: samma antal och samma första sida som den gamla logiken gav för minst fem fall (Hem & inredning, Vaser, sökningen "matta", Nedsatt + I lager, ett område), en sida har högst 24 produkter, Testbutiken syns inte som anon, och Nyhet saknas på HomeRooms första inläsning.
- [ ] `explain analyze` för `list_products` och `product_facets` under 50 ms (siffror i rapporten).
- [ ] Inga listskärmar i avsnitt 2 använder `useCatalog()` eller `useProducts({})` (visa `grep`).
- [ ] `ProductCard` använder inga katalog-hooks (visa `grep`).
- [ ] `tsc --noEmit` utan fel. Metro startar.
- [ ] Committat och pushat.

**Daniel testar på telefonen** (skriv en kort testlista i rapporten): Hem & inredning visar första sidan direkt och laddar fler vid scroll, Filter-sheeten öppnas direkt och valen svarar direkt, kontextmenyn på ett kort kommer direkt, sökningen "matta" ger träffar, köp-knappen på en HomeRoom-produkt öppnar HomeRoom.

## Rapportera

Spara rapporten som `docs/briefs/95-rapport.md`.
1. Vad som gjordes, per avsnitt.
2. **Dina egna beslut** i en lista (förberäkningen, sökningens teknik, synonymerna, virtualiseringen, slugs för dummyprodukterna, Nyhet-lösningen). Daniel vill kunna säga emot.
3. Siffror: `explain analyze`, och gärna antal renderingar eller tid för Kategorivyn före och efter om du kan mäta det.
4. Det som fortfarande använder hela katalogen (till 96 och 97).
5. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
