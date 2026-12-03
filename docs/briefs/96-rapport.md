# Rapport brief 96: Hem, Följer och samlingskorten utan hela katalogen

Klar 2026-12-03. Lokala commits var pushade först (`3b456b4`).

## Vad som gjordes

### 1. Databasen (3 migrationer: `20261203110441`, `20261203110605`, `20261203110804`)
Alla funktioner läser bara `private.product_list` och urvalet från 95 (`lp_select`), alltså bara synliga produkter. De är `security definer` och körbara för anon och authenticated. Kortraden kommer från `private.card_item`, med samma fält som `list_products`.

| Funktion | Ger | Används av |
|---|---|---|
| `collection_summaries(slugs)` | antal, fyra första bilderna i katalogordning, antal nyheter per publik samling | Samlingar för dig, Populära samlingar, CollectionRow, Sparat (Följer-fliken), Profildetalj |
| `area_summaries()` | antal och bilder per område | Områden på Hem, AreaGrid (Hitta, Alla områden, Följers tomläge), Sparat |
| `signal_summaries(signals, items)` | per varumärke eller stil: antal och de N första korten | Skapat för dig (4) och Kanske intressant för dig (10, ihopslagna i telefonen) |
| `top_signals(exclude, lim, min_count)` | varumärken och stilar med flest produkter utom de kända | Veckans mix |
| `style_brands(styles, exclude_brands, lim)` | varumärken i de följda stilarna, flest först | Fler varumärken i din stil, Fler i din stil |
| `follow_feed(params)` | Följer-flödet sida för sida, med pillen som filter | Följer |

**`follow_feed`** följer `buildFollowFeed` exakt:
- Det följda läggs nyckel för nyckel, där en nyckel är ett område, en samling eller en återförsäljare. Därefter kommer personernas samlingar. Ordningen är efter första förekomst, med katalogordning inom varje källa.
- Inspiration är produkter med samma rot, stil eller typ, i katalogordning.
- Slumpen är mulberry32 i 32-bitarsaritmetik (`Math.imul` i 16-bitarshalvor). Båda listorna blandas med Fisher–Yates i samma följd av slumptal, med slumpad start, och turas sedan om.
- Samma frö ger samma ordning, och varje produkt förekommer högst en gång.
- **Gränsen 40 är borttagen** (ditt beslut). Flödet hämtas sida för sida tills allt följt och all inspiration är visat.

### 2. Appen
- **`lib/db/home.ts`:** krokar för funktionerna ovan, `useFirstSearchHits` och `useDialogCatalog`.
  - `useDialogCatalog` hämtar de 120 första produkterna i katalogordning och är markerad `// TEMP brief 97`.
  - `fetchProducts` fick `limit` för den.
- **Hem:**
  - `index.tsx` har ingen gemensam laddning längre. Varje hylla hämtar sitt och visar en egen platshållare (`ShelfPlaceholder`) medan den laddar, och döljs när den saknar innehåll.
  - `ShelfPlaceholder` består av samma block som övriga skelett, i hyllans kortstorlek.
  - Fortsätt där du var: dialogernas första produkt och den senaste samlingens produkter hämtas via slug, sökningarnas första träff via `list_products`.
- **Följer:**
  - `follow_feed` med `useInfiniteQuery`, 24 per sida.
  - Listan är den virtualiserade från 95, nu utbruten som `components/ProductList.tsx` och delad med `FilteredProducts`.
  - Nytt frö när fliken öppnas. Pull-to-refresh ger nytt frö, och då hämtas flödet om från databasen så att nyinlästa produkter kommer med.
  - Vid pillbyte tonas föregående resultat ned medan det nya hämtas (som i 95).
- **Sparat:** egna listors mosaik och antal kommer från `useProductsBySlugs` (unionen av listornas slugs). Följer-fliken har varumärkenas antal från `useListTotals`, områden från `area_summaries` och samlingar från `collection_summaries`.
- **Spara i …:** listornas bilder och antal via `useProductsBySlugs`.
- **Profildetalj:** samlingskortens antal från `collection_summaries`.
- **Dev-sidan:** de 20 första produkterna via `list_products`, plus organisationer och samlingar.
- **`useCatalog` och typen `Catalog` är borttagna.** `git grep` hittar inga `useCatalog` och inga `useProducts()` eller `useProducts({})` utanför `lib/db/`.
- **Komponenterna som inte syns på Hem** är ombyggda och ligger kvar, så att de fungerar utan katalogen: `CollectionRow` (sorterad på nyheter via `newCount`), `DiscoverBrandsRow` och `HeroRow` (den läste redan bara samlingar).

## Mina beslut
1. **Områdenas antal följer Områdesdetalj.** Den gamla räkningen på Hem räknade typerna i telefonen, och då kom även fåtöljer med som "stol". Hem visade därför fler än det man såg när man öppnade området: Hemmakontor 133 → 108, Mjukt hem 303 → 278. Nu stämmer kortet med Områdesdetalj, och Följers områdespill använder samma urval. Kontrollen skriver ut skillnaden.
2. **"Kanske intressant för dig" går via `signal_summaries`** (ett anrop, 10 kort per signal) i stället för `list_products` per signal.
3. **Varumärkena i din stil** fick en egen liten funktion (`style_brands`) i stället för `product_facets`. Fasetterna ger inte ordningen vid lika antal, som i dag är första förekomst i katalogen.
4. **`collection_summaries` gör urvalet direkt i SQL** (samlingens produkter eller regel) i stället för att köra urvalet från 95 en gång per samling. Det gick från 81 till 3–8 ms.
5. **Den gamla logiken i telefonen** (`buildFollowFeed`, `getCollectionProducts`, `searchProducts` m.fl.) är flyttad till `scripts/lib/legacy.ts` som facit för `db:verify`. Appen använder den inte.
6. **Platshållaren per hylla** är ny men byggd av befintliga skelettblock (`ShelfPlaceholder` i `LoadState`). Förut visade Hem ett produktrutnät som platshållare för allt.
7. **Partnerdetaljens omslag** när varumärket saknar samlingsbild: första produktens bild ur listmotorn (som i 95). `getRetailerCoverImage` läser inte längre produkter.

## Siffror
**`explain analyze`** (mål under 50 ms):

| Funktion | Tid |
|---|---|
| `collection_summaries()` (21 samlingar) | 3–8 ms |
| `area_summaries()` | 14–21 ms |
| `signal_summaries` (3 signaler, 10 kort) | 3 ms |
| `top_signals` | 2 ms |
| `style_brands` | 0,5 ms |
| `follow_feed`, HomeRoom + Hemmakontor, sida 1 | 22 ms |
| `follow_feed`, sida 11 | 14 ms |
| `follow_feed`, pillen Begagnat | 13 ms |

**Vad Hem väntade på**, mätt från datorn som anon och utan telefonens tolkning:

| | Tid | Storlek |
|---|---|---|
| Före: hela katalogen | 166–335 ms | 646 kB |
| Efter: `collection_summaries` | 41–52 ms | 8 kB |
| Efter: `area_summaries` | 55–71 ms | 2 kB |
| Efter: `signal_summaries` | 51–54 ms | 4 kB |
| Efter: `follow_feed`, sida 1 | 50–64 ms | 6 kB |

Före kom ingen hylla förrän hela katalogen var hämtad och omräknad i telefonen. Nu visas varje hylla när dess eget svar är klart. Tiden till första hylla i telefonen har jag inte mätt.

## Verifiering
- `db push` och `migration list` stämmer.
- **`db:verify`:** bara ✅. Ny sektion "Hem och Följer (brief 96)" med 11 kontroller, alla som anon:
  - `collection_summaries` ger samma antal, bilder och nyheter som förut för alla 21 publika samlingar.
  - `area_summaries` ger samma antal och bilder som Områdesdetalj för alla 6 områden.
  - `signal_summaries` ger samma antal och kort som förut för alla 81 varumärken och stilar.
  - `top_signals` ger samma Veckans mix.
  - `style_brands` ger samma varumärken.
  - `follow_feed` ger samma två första sidor som `buildFollowFeed` för samma frö i fyra fall: samlingar och en person; en butik och ett område; ingenting följt; pillen Hem & inredning. Totalen stämmer också (495, 492, 0, 480).
  - Ett nytt frö ger en ny blandning.
  - Dolda produkter syns inte i `signal_summaries`, `top_signals` eller `follow_feed`, inte heller med Testbutiken följd.
- **`feed:verify`:** bara ✅.
- tsc är rent, och Metro bygger.
- **Skärmdumpar i simulatorn:** Hem med hyllorna och Följer med masonry och pillar.

## Borttaget
- **`useCatalog`, typen `Catalog`** (`lib/db/hooks.ts`).
- **`components/ProductListView.tsx`**, och `layoutMasonry` med den.
- **Ur appen** (flyttade till `scripts/lib/legacy.ts` som facit):
  - `lib/followFeed.ts`: `buildFollowFeed`, `getFollowedProducts`, `getInspirationProducts`, `FEED_LIMIT`, `FeedCatalog`.
  - `lib/catalog.ts`: `getProductsForArea`, `getProductsForCollection`, `getProductsForRetailer`, `getProductsForFilter`, `hasUsedOffer`.
  - `lib/collections.ts`: `getCollectionProducts`, `getCollectionNewCount`.
  - `lib/search.ts`: `searchProducts`, `tokenize`.
  - `lib/productFilters.ts`: `matchesFilter`, `filterProducts`.
- **Kvar i `lib/followFeed.ts`:** `followsAnything`, `getFollowedAreas`, `newFeedSeed` och `masonryRatio`.

## Din testlista (telefon)
1. **Hem:** hyllorna dyker upp var för sig direkt, med en grå platshållare per hylla en kort stund. Ingen väntar på något gemensamt.
2. **Hem:** Områden visar Hemmakontor 108 och Mjukt hem 278, samma antal som när du öppnar området.
3. **Följer:**
   - Skrolla långt: fler kort laddas, med en snurra längst ned, utan stopp vid 40.
   - Dra ned (pull-to-refresh): en ny blandning.
   - Byt pill: flödet tonas ned och byts.
   - Byt vy: skrollen står kvar.
4. **Samlingskorten:** rätt antal och omslag i Hem (Samlingar för dig, Populära samlingar), i Sparat (Följer-fliken) och på en profil.
5. **Sparat:** egna listors mosaik och antal stämmer.
6. **"Spara i …":** fungerar från ett kort och från Produktdetalj, och listorna visar bilder och antal.
7. **Dialogen** fungerar som förut. Fortsätt där du var visar sparade dialoger och sökningar med bild.

## Fynd utanför uppgiften (inte åtgärdade)
- **"Kanske intressant för dig" hade en tom reservlista** sedan brief 95: den pekade på de gamla id:na 1–4. Rättad på vägen, eftersom den nu slås upp via slug med omdirigering.
- **HomeRoom-produkter saknar stil.** Den gamla logiken kunde då göra en mix av "odefinierad stil" (sparad produkt utan stil, minst tre sådana) och lät inspirationen i Följer ta med alla produkter utan stil om något följt saknade stil. Mixen utan stil visas inte längre. Inspirationen är kvar som förut, så att flödet är identiskt.
- Oanvända importer som fanns före brieven: `haptic` i `FilterPills`, `useTheme` i `RangeSlider`, `fonts` och `router` i `saved.tsx`, och `Image` i `product/[id].tsx`.
