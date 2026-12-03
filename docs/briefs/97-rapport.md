# Rapport brief 97: tumnaglar för korten och bättre bildcache

Klar 2026-12-03. Lokala commits var pushade först (`709ed3f`).

## Vad som gjordes

### Databasen och inläsningen
- **Migration** `20261203115519_thumbnails_content.sql`:
  - `product_images.thumb_url`.
  - `private.product_list` ombyggd med `thumb_url`.
  - Kortraden (`card_item`, `list_products`) ger `imageUrl` = tumnageln (originalet som reserv) och `fullImageUrl` = originalet.
  - `collection_summaries`, `area_summaries` och `top_signals` ger tumnaglar. `signal_summaries` och `follow_feed` får dem via kortraden.
- **Edge Function `import-feed`, bildfasen** (deployad):
  - Tumnagel för varje produkts första bild, sparad som `products/<slug>/1-thumb.jpg` (`upsert`, så att en körning kan göras om).
  - Bilder som delas med en annan produkt återanvänder även dess tumnagel.
  - Källor med `selection.thumb_param` (HomeRoom: `mw`, 540) hämtar den storleken direkt från bildservern.
  - Övriga källor skalas om i funktionen med `imagescript` (WASM, JPEG 78), med 3 bilder per anrop i stället för 12.
- **Seed** skapar tumnaglar för dummyprodukterna (`products/<id>/1-thumb.jpg`, `sharp`).
- **`npm run images:thumbs`** (`scripts/images-thumbs.ts`) skapar tumnaglar för befintliga första bilder som saknar en. Originalet hämtas ur Storage och skalas med `sharp` (540 px, JPEG mozjpeg 78), sedan uppdateras listmotorn.
  - Första körningen: 498 tumnaglar, snitt 21 kB.
  - Andra körningen: 0.

### Appen
- `expo-image` installerad (`npx expo install`). Expo lade till config-pluginen i `app.json`.
- **`components/ProductImage.tsx`:**
  - expo-image med `cachePolicy="memory-disk"`, övertoning `motion.duration.fast` (ingen med Minska rörelse) och valfri platshållare.
  - `recyclingKey`, så att FlashLists återanvända celler aldrig visar fel bild.
  - `prefetchImages`.
- **Tumnageln** visas i:
  - `ProductCard` M och S, och menyns lyfta kopia (samma bild, ingen övertoning).
  - `CollectionMosaic`, `CollectionCard`, `EditorialCard` och `PopularCollectionsRow`.
  - Snackbaren, Sparats rader och mosaiker, Spara i …, Fortsätt där du var, och Samlingsdetaljs mosaik och redigeringslista.
- **Originalet** visas i Produktdetaljs hero, lightboxen, Partnerdetaljens omslag och L-kortet (en kolumn).
- **Övergången kort → Produktdetalj:**
  - Vid tryck börjar originalet hämtas (`prefetchImages`).
  - Produktdetalj får förhandsdata ur listmotorns och Följers cache: namn, varumärke, pris, tumnagel och original. Heron finns därmed från första bildrutan.
  - Heron visar originalet med tumnageln som platshållare. Tumnageln ligger redan i cachen från kortet, och originalet tonas in när det har laddats.
  - Tillbaka visar originalet i heron och tumnageln i kortet, båda redan cachade.
  - Liknande väntar på den riktiga produkten.
- **Hjälpare:** `cardImage(product)` i `lib/catalog.ts` (tumnageln, annars originalet). `Product` har `thumbUrl` och `CardItem` har `fullImageUrl`.

## Mina beslut
1. **Tumnagel bara för första bilden.** Korten och mosaikerna använder bara den. Övriga bilder visas bara i heron och lightboxen, som ska ha originalet.
2. **JPEG med kvalitet 78**, inte WebP:
   - Bildservern levererar JPEG.
   - `imagescript` kan inte koda WebP.
   - Vid 540 px blir skillnaden liten (snitt 20,6 kB).
3. **Hur tumnaglarna skapas:** källans storleksparameter först (ingen CPU i funktionen, och provad på HomeRoom). WASM i funktionen som reserv för källor utan parameter, provad på Testbutiken. `sharp` i skripten. Parametern ställs in per källa i `data/feedSources.ts`, inte i koden.
4. **L-kortet (en kolumn) visar originalet.** Kortet är ~361 pt brett, och 540 px blir mjukt på en 3x-skärm.
5. **Produktdetalj tar förhandsdata ur listornas cache** och visar heron direkt. Det rättar samtidigt att den sedan brief 95 kunde visa en platshållare under zoomen när kortet kom från listmotorn. Medan förhandsdatan visas saknas pris och erbjudanden en kort stund. De tonas in med resten av innehållet som förut.
6. **Testet av nya produkter:** jag tog bort två HomeRoom-produkter som ingen användardata pekade på (Bäddsoffa Los Angeles och Bäddsoffa Los Angeles-2) och Testbutikens tre egna produkter, och körde om inläsningarna. Alla återskapades med tumnaglar.
   - HomeRoom via `mw=540`: 13–15 kB.
   - Testbutiken via WASM: 15–24 kB.
   - Båda 540 px breda.
   - HomeRoom-produkterna fick tillbaka `initial_load`, eftersom de hörde till första inläsningen, så att de inte blev Nyhet. Därefter kördes HomeRoom en gång till med 0 nya.
7. **En tom migration** (`20261203115431_thumbnails.sql`) hann pushas när skriptet som skulle fylla den stoppade. Den innehåller bara en kommentar och gör ingenting. Innehållet ligger i nästa migration.

## Siffror
| | Före | Efter |
|---|---|---|
| Storage `catalog` | 119,35 MB (888 filer) | 129,37 MB (1 386 filer) |
| Tumnaglar | – | 498 st, snitt 20,6 kB, totalt 10,02 MB |
| Första sidan i Hem & inredning (24 kort) | 3,27 MB | 0,59 MB (82 % mindre) |

Bilder som har visats ligger kvar i diskcachen efter omstart (expo-image `memory-disk`).

## Verifiering
- `db push` och `migration list` stämmer.
- `npm run images:thumbs`: 498, sedan 0.
- **`db:verify`, ny sektion "Tumnaglar (brief 97)":**
  - Alla 495 synliga produkter har en tumnagel.
  - Kortraden ger tumnageln och originalet.
  - Sammanfattningarna ger tumnaglar (117 bilder).
  - Ett urval tumnaglar är högst 600 px breda (15 filer, 500–540 px).
  - Facit uppdaterat: Storage-räkningen är 51 i stället för 31 (20 tumnaglar för dummyprodukterna), och sammanfattningarna jämförs mot tumnaglarna.
  - Senaste körningen: allt ✅ utom "kan logga in anonymt (Request rate limit reached)". Det är Supabases gräns på 30 anonyma inloggningar per timme, efter flera körningar i rad, och inget fel i koden. Körs igen när gränsen har släppt (se nedan).
- **`feed:verify`:** bara ✅, med en ny kontroll att varje produkt har en tumnagel i Storage.
- **Inläsningar:**
  - HomeRoom: 2 nya produkter med 4 bilder, därefter 0 nya.
  - Testbutiken v1: 3 nya, 3 bilder och 2 avsiktliga felrader.
  - Testbutiken v2: inga nya.
- tsc är rent och Metro bygger.
- **Skärmdumpar:** Hem & inredning och Produktdetalj ser ut som förut.

## Din testlista (telefon)
1. Hem & inredning och Följer: bilderna kommer snabbare, även vid snabb scroll.
2. Tryck på ett kort: zoomen till Produktdetalj ser ut som förut, utan tom yta eller flimmer, och bilden blir skarp direkt efteråt.
3. Tillbaka från Produktdetalj: zoomen tillbaka till kortet ser ut som förut.
4. Lightboxen: skarpa bilder, och nypa för att zooma.
5. Enkolumnsvyn: korten är skarpa.
6. Stäng appen helt och öppna igen: bilder du redan sett visas direkt.
7. Långt tryck på ett kort: menyns lyfta bild är identisk med kortet.

## Fynd utanför uppgiften (inte åtgärdade)
- Dialogens produktkort (`ProductGrid` i `app/dialog.tsx`) visar fortfarande originalen med React Natives `Image`. Den rörs i brief 98.
- `HeroRow`, `CardShowcase`, `DiscoveryMosaicCard`, `DiscoveryPreviewCard`, `LinkCard`, `PartnerCard` och dev-sidan använder fortfarande React Natives `Image`. De visas inte på Hem i dag.
