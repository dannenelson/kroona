# Rapport brief 95: produktlistorna i databasen

Klar 2026-12-03. Lokala commits var redan pushade (`4421e13`) när arbetet började.

## Vad som gjordes

### 1. Listmotorn i databasen (8 migrationer, `20261203072321` … `20261203074714`)
- **Förberäkning:** två materialiserade vyer i `private`.
  - `list_offers`: erbjudandena grupperade som appen visar dem.
  - `product_list`: en rad per synlig produkt med kategorikedja, rot- och typnyckel, färger, storlekar, materialgrupper, söktext, grundpris, finns nytt/begagnat, `initial_load` och katalogens ordning.
  - Index: GIN på arrayerna, trigram på söktexten, och btree på slug, varumärke och ordning.
  - `refresh_product_list()` körs efter seed, i `import_finish` och efter bildfasen.
- **`list_products(params)`:** en sida (24, högst 100) kortrader och totalen.
  - Urval: kategori (alla nivåer), Begagnat, område, varumärke, säljare (bara dess erbjudanden räknas), samling (handplockad eller regel), sökning, `similar_to`, `exclude_product` och idékortens urval.
  - Filter: hela `ProductFilterState`.
  - Sortering: rekommenderat, relevans, pris upp/ned och nyast.
- **`product_facets(params)`:** allt som filterraden och Filter-sheeten räknar, i ett svep.
  - Total, Ny/Begagnat, index 3/4 och listfasetternas värden med antal.
  - Vilka filter som visas och prisets gränser.
  - Snabbvalens antal.
- **`search_suggestions(terms)`:** de sökförslag som har träffar.
- **Sökningen** följer `lib/search.ts`. Synonymer och stoppord ligger i tabellerna `search_synonyms` och `search_stopwords`, som seed fyller från `data/searchSynonyms.ts`.
- **Synlighet:** funktionerna är `security definer` och läser bara vyerna, som bara innehåller synliga rader.
  - En synlig rad är en aktiv produkt med aktivt varumärke och minst ett aktivt erbjudande från en aktiv organisation.
  - Anon kan inte läsa `private` eller anropa `refresh_product_list`.

**Tider** (`explain analyze`, mål under 50 ms):

| Fall | Lista | Fasetter |
|---|---|---|
| Hem & inredning (480) | 16–39 ms (första anropet kallt) | 25 ms |
| Vaser | 7 ms | 8 ms |
| Sökningen "matta" | 7 ms | 9 ms |
| Nedsatt + I lager, pris upp | 10 ms | 22 ms |
| Hemmakontor | 11 ms | 10 ms |
| Hela katalogen | 9 ms | 23 ms |

### 2. Appen
- **`lib/db/list.ts`:**
  - `useProductList` (`useInfiniteQuery`, 24 per sida, `keepPreviousData`).
  - `useProductFacets`, `useSearchSuggestions` och `useListTotals`.
  - `cachedProductSummary`, som hämtar namn och bild ur redan hämtade listor.
- **`useProductFilters`** har samma gränssnitt i två lägen:
  - `useListFilters` (databasen): ett val markeras direkt, och frågan skickas efter 200 ms (`useDebounced`).
  - `useProductFilters` (egna listor i telefonen), som förut.
  - Filter-sheeten och filterraden läser `useFilterData`, som fungerar i båda lägena. Sheetens utkast räknas om av listmotorn efter 200 ms.
- **`FilteredProducts`** är nu skärmens skrollvy: FlashList v2 (`@shopify/flash-list` 2.3.3, installerad via `npx expo install`).
  - Masonry med M-kort lägger varje kort i kortaste kolumnen. En kolumn visar L-kort.
  - Rubrik och intro skickas som `header`.
  - Skelett vid första sidan och en liten laddning längst ned.
  - Partner och Samling använder en övergångsmedveten variant (`Transition.createTransitionAwareComponent`), så drag nedåt för att stänga fungerar som förut.
- **`ProductCard`:**
  - `memo`.
  - Läser ingen katalog: "Visa liknande" visas alltid, och spara-snackbarerna får namn och bild från kortet.
- **Bytta skärmar:**
  - Kategorivy, alla nivåer och Begagnat.
  - Sökresultat, inklusive idékort och "Förslag från dialogen".
  - Sökförslag.
  - Område.
  - Samling: Kroonas, företagens och personers. Egna listor filtreras som förut i telefonen.
  - Partner: områdesraden och samlingskortens antal kommer från listmotorn.
  - Liknande på Produktdetalj.

### 3. Små ändringar
1. **Nyhet:**
   - `products.initial_load` sätts av `import_apply` vid källans första lyckade körning, och HomeRoom och Testbutiken fylldes i bakåt.
   - Appen och listmotorn räknar aldrig Nyhet för de produkterna. Dummyprodukterna behåller sin märkning.
   - `fas05-datamodell.md` är uppdaterad (beslut 2 i 1a, plus ett nytt avsnitt om listmotorn och synlighet).
2. **Testbutiken:**
   - Testbutiken och "Testbutikens Egna" har `status = 'hidden'` (seed, `data/feedSources.ts`).
   - RLS: erbjudanden syns bara från aktiva organisationer, och en produkt syns bara när den har ett sådant erbjudande.
   - Matta Test, Ljuslykta Test och Vas Test syns inte alls, inte heller utan pris.
   - B/O Snögubbe syns, med bara HomeRoom.
   - `feed:verify` fungerar som förut.
3. **Alla kategorier** följer `position`, med Begagnat sist.
4. **Samma bild på flera produkter:**
   - `product_images` är unik på `(product_id, source_url)`.
   - Bildfasen återanvänder en redan uppladdad fil (Edge Function `import-feed` deployad).
   - Kön tar med bilden även när adressen finns på en annan produkt.
5. **Köp-knappen:** erbjudanden från en inläsning (`Offer.external`) öppnas med `Linking.openURL(offer.url)`, markerat `// TEMP steg E`. Seedens dummyerbjudanden visar snackbaren som förut.
6. **Läsbara slugs:** dummyprodukterna har slugs enligt regeln från 94, t.ex. `sonora-smart-speaker` och `j-lindeberg-black-low-sneaker` (`data/productSlugs.ts`).
   - **Val: omdirigering, inte engångsmigrering.** Tabellen `product_slug_redirects` och `fetchProducts({ slugs })` översätter gamla slugs. I telefonen översätter `currentSlug` arkivets `productIds` i dialogen och i ContinueRow.
   - Skäl: arkivet och delade länkar fortsätter fungera utan att lokal data skrivs om. Samma mekanism fungerar för framtida byten av slug.
   - Mapparna i Storage heter fortfarande `products/1–20`.

## Verifiering
- `db push` och `migration list`: lokalt och fjärr stämmer (25 migrationer).
- **`db:verify`:** bara ✅. Ny sektion "Listmotorn (brief 95)" med 12 kontroller:
  - Samma antal, första sida, ordning och pris som den gamla logiken för Hem & inredning (480), Vaser (25), sökningen "matta" (25), Hem & inredning med Nedsatt + I lager (233) och Hemmakontor (108).
  - En sida har högst 24 produkter.
  - Nästa sida fortsätter utan dubbletter.
  - Dolda produkter syns inte i tabell, lista eller sökning.
  - Testbutiken syns inte, inte heller i fasetterna.
  - B/O Snögubbe syns med bara HomeRoom.
  - Anon når inte förberäkningen.
  - Ingen Nyhet från HomeRooms första inläsning.
- **`feed:verify`:** bara ✅, efter en ny HomeRoom-körning med den deployade funktionen.
- **grep:** inga `useCatalog`/`useProducts` på listskärmarna, och inga katalog-krokar i `ProductCard` eller `FilteredProducts`.
- tsc är rent. Metro bygger.
- **Skärmdumpar i simulatorn:** Kategorivy, Partner (HomeRoom, 475), Sökresultat ("matta") och Produktdetalj via gamla slugen `7`.

## Beslut jag tog själv
- **Materialiserade vyer i `private` + `security definer`** (din rättelse 1). Vyerna innehåller bara synliga rader, och funktionerna läser bara vyerna, så dolda rader kan inte nås via listmotorn.
- **Fasetterna räknas i ett svep.** Första versionen räknade om urvalet ett fyrtiotal gånger och tog ~1 s. Nu går en rad per produkt ut med ett ja/nej per filter.
- **Liknande begränsas till produktens kategori** (som förut i appen), med poängen från `getSimilarProducts`.
- **Katalogens ordning är helt bestämd:** sist slug, och tiden på millisekunden, i både databasen och `byCatalogOrder`. Annars skilde sig ordningen för varianter med samma namn och tid.
- **Partnerdetalj och Samlingsdetalj:** produktlistan tonas inte in med resten av innehållet under öppningsövergången. Cellerna ligger utanför den tonade vyn, men covern och texterna tonas som förut.
- **SaveSheet:** `useSaveActions` och `useOpenSaveSheet` (krokarna på varje kort) läser inte längre katalogen. De tar namn och bild från kortet eller ur cachen. Själva kortet "Spara i …" är oförändrat och läser fortfarande katalogen när det öppnas (brief 96).
- **Data i Hem-raderna:** `MixRow` och `useCategoryCardList` fick bara rättade uppslag (nya slugs och Storage-mappen), inget annat.
- **Idékorten** fick urvalet `root`/`types`/`styles`/`new_only` i listmotorn.

## Borttaget eller oanvänt
- **Borttaget:**
  - `getSimilarProducts` (lib/catalog).
  - `quickPicks` delades i `pickCandidates` + `keepPicks`.
  - Det gamla `ProductListView`-flödet i `FilteredProducts`.
  - Den lokala cachen av sökförslag i `lib/search.ts`.
- **Kvar, eftersom något fortfarande använder det:**
  - `ProductListView` (Följer).
  - `searchProducts` (ContinueRow).
  - `getProductsForFilter`/`getProductsForArea` och `getCollectionProducts` (Hem, Sparat, profil).
  - `applyFilters`/`countFor`/`facetValueCounts` (egna listor).

## Oklart / att veta
- **Skala:** planen är linjär i listans storlek. En kategori med 50 000 produkter skulle ta ~1 s per anrop. Nästa steg vore indexerad sortering med `limit` när inget filter är valt, och förberäknade antal per kategori. Det behövs inte med 475 produkter.
- **Ny dependency:** `@shopify/flash-list` installerades med `--legacy-peer-deps`. `postinstall` (patch-package) körde inte då, så jag körde `npx patch-package` för hand. Patchen är på plats.
- **FlashList v2 utan native-kod** fungerar i Expo Go i simulatorn. Skroll och nästa sida kunde jag inte prova med fingret i simulatorn.

## Din testlista (telefon)
1. **Hem & inredning:**
   - Skrolla långt ned. Nya kort laddas med en liten snurra längst ned, utan hack.
   - Masonry ser ut som förut.
2. **Filterraden i Hem & inredning:**
   - Tryck Stolar, Nedsatt och I lager i snabb följd. Pillarna markeras direkt, och listan och antalet följer efter ett ögonblick.
3. **Filter-sheeten:**
   - Öppna den och välj färg, material och pris. Antalen och "Visa N produkter" uppdateras.
   - Rensa fungerar.
4. **Långt tryck på ett kort:**
   - Menyn öppnas utan fördröjning.
   - "Visa liknande" finns alltid och leder till Liknande.
   - Spara ger snackbar med namn och bild.
5. **Vyväljaren:** byt mellan masonry och en kolumn.
6. **Begagnat** (Hitta → Begagnat): snabbvalen Mode/Hem & inredning/Elektronik.
7. **Sök:**
   - Skriv "matt": förslag visas.
   - Sök "matta": 25 träffar.
   - Sök något som inte finns: "Inga träffar på …".
8. **Idékorten på Hitta** öppnar Sökresultat med rätt urval.
9. **Område, Samling och Partner:**
   - Område (Hemmakontor), en Kroona-samling, en företagssamling och Partner HomeRoom: listan och filtren fungerar.
   - Drag nedåt stänger Samling och Partner när du står överst.
10. **Produktdetalj för en HomeRoom-produkt:**
    - "Köp hos" öppnar Awins länk i webbläsaren.
    - En dummyprodukt visar snackbaren.
11. **Alla kategorier** står i trädets ordning, med Begagnat sist.
12. **Dialoghistoriken** ("Fortsätt där du var") visar fortfarande produktbilder från gamla dialoger.
13. **Testbutiken** syns ingenstans (sök "Test", Partner, Butik i filtret).
14. **HomeRoom-produkter** har ingen Nyhet-etikett.

## Upptäckt utanför uppgiften
- Oanvända importer som fanns före brief 95: `touchTarget` i `app/(tabs)/feed.tsx`, `fonts` och `router` i `app/(tabs)/saved.tsx`, och `Image` i `app/product/[id].tsx`.
- Expo varnar för `navigation.getState()` under render. Varningen fanns före brief 95.

## Uppföljning 2026-12-03: listan hoppar vid filterbyte, och hämtning syns

**Orsak 1, filter, sortering och Filter-sheeten:**
- `maintainVisibleContentPosition` är på som standard i FlashList v2. Listan förankras vid nyckeln för den första synliga produkten.
- När ett nytt resultat ersätter det föregående och den produkten finns kvar, fast längre ned, skrollar FlashList med skillnaden. Listan hamnar då en bit ned i innehållet.
- Det hände bara ibland: förankringsprodukten måste finnas kvar i det nya resultatet.

**Orsak 2, vyväljaren:** `key={viewMode}` byggde om hela listan, så skrollen nollställdes.

**Lösning (`components/FilteredProducts.tsx`, gäller alla skärmar med listan):**
- `maintainVisibleContentPosition={{ disabled: true }}`. Listan växer bara nedåt (nästa sida), så förankringen behövs inte.
- `key` är borttagen. FlashList byter layout (masonry eller en kolumn) själv, så skrollen står kvar.
- Kvar: blir det nya resultatet kortare än den plats man står på, flyttar iOS upp skrollen till listans slut. Det går inte att undvika.

**Hämtning syns:**
- `useListFilters` ger `refreshing` från trycket, alltså redan under pausen på 200 ms, tills det nya resultatet är hämtat (`isPlaceholderData`). Det gäller inte första sidan (skelett) eller nästa sida (`loadingMore`).
- Korten tonas till `motion.refreshingOpacity` (0,5, ny token) på `motion.duration.fast`. Värdet är delat, så korten (memo) ritas inte om.
- Resultatraden visar en liten `ActivityIndicator` (`textSecondary`) i stället för antalet. Raden har fast höjd och flyttar sig inte.
