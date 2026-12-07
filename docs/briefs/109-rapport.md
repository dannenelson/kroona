# Rapport brief 109: Storlek och Mått som två filter

Klar 2026-12-07. Två commitar, var och en efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`:
- Del 1: tolkningen vid inläsningen (migration `20261207130508_size_parsing.sql`).
- Del 2: två filter i listmotorn och appen (migration `20261207130923_size_facets.sql`), dokumenten och rapporten.

Båda migrationerna är pushade till Kroona (produktion) efter ditt godkännande.

**Kvar för dig:**
- Testa på enheten:
  - Mattor och Textil: Mått, åtta pillar och Visa alla.
  - Skor och Kläder: Storlek.
  - Valda pillar i filterraden.
- Svara på frågan under "Öppet".

## Inventering

1. **`variants.size`** fylls av flera vägar:
   - `import-feed` (Edge Function, `Fashion:size` eller suffixet i namnet) via `import_apply`
   - `scripts/seed.ts` (dummyprodukternas storlekar)
   - matchningsfunktionerna som flyttar varianter
   
   **Listmotorn:** vyn `private.product_list` hade `sizes` = alla råvärden. `lp_eval` filtrerade med `pl.sizes && state.sizes`, och `product_facets` räknade facetten `sizes` utan sortering.
   
   **I telefonen:** `lib/db/map.ts` sorterade bokstäver före tal, och `sortFacetValues` gjorde samma sak.
2. **Filter-sheeten:** Storlek var en `ChipGroup` (Pill 34 som radbryts) med alla värden, i ordningen bokstäver och sedan tal i stigande ordning. Mattornas "160X230" sorterades som `NaN`, alltså i slumpad ordning.
3. **Grupp per produkt:** kategorins rot och nivå 2 i trädet (`mode` / `skor`, `hem-inredning` / `textil` …), via `categories.parent_id`. Den nya funktionen `private.category_group` tar fram dem.

**Datan nu** (84 olika värden i 308 varianter, inte 318 som i hela HomeRoom-filen, eftersom bara en del är inläst):

| Typ | Varianter | Olika nycklar |
|---|---|---|
| dimension | 187 | 52 |
| diameter | 61 | 16 |
| shoe | 44 | 10 |
| apparel | 15 | 5 |
| one_size | 1 | 1 |

- **Okända värden:** inga. "No size" och tomma blir null, som avsett.

## Del 1: Tolkningen (databas)
- **Nya kolumner på `variants`:** `size_kind`, `width_cm`, `length_cm`, `size_sort` och `size_key`. Den sista är den normaliserade nyckeln som filtren använder, se Egna beslut.
- **`private.parse_size(size, rot, nivå 2)`:**
  - **Kläder:** XXS–XXXL, även 2XL/3XL och S/M.
  - **Skor:** tal 16–50 i Mode › Skor.
  - **Mått:** B×L.
  - **Diameter:** ett tal i Hem & inredning, eller ett tal med Ø i vilken kategori som helst.
  - **One size**
  - **Tolerans:** tål x, X, ×, *, mellanslag, decimalkomma och "cm".
- **Sorteringsvärden:**
  - Kläder 100–180 (S/M mellan S och M).
  - Skor 1000 + storlek.
  - One size 9000.
  - Mått: yta × 100 000 + bredd.
  - Diameter: ytan för en rund matta (π/4 · d²).
- **Triggrar:**
  - `variants_parse_size` (före insert eller update av `size`) gäller alla importvägar utan att de behövde ändras.
  - `products_reparse_sizes` tolkar om varianterna när produkten byter kategori.
- **Backfill** av alla befintliga varianter i migrationen, utan ny inläsning.
- **Låsta fält:** fältkällor och lås rörs inte. Tolkningen är härledd och har inga egna källor.
- **Kontroller i `db:verify`** (`scripts/verify-sizes.ts`):
  - 21 kända värden ger rätt typ, mått och nyckel.
  - Sorteringen stämmer för Storlek och Mått.
  - Inga okända värden utöver No size.
  - Tolkningen i tabellen stämmer med funktionen.
  - Triggern fungerar vid skrivning och vid kategoribyte (i en transaktion som rullas tillbaka).

## Del 2: Två filter
- **Listmotorn:**
  - Vyn har `sizes` (apparel, shoe, one_size) och `dimensions` (dimension, diameter) som nycklar. Den byggdes om tillsammans med `card_item`, som i brief 97.
  - `lp_eval` har filtret `dimensions`.
  - `list_products` och `product_facets` räknar båda fasetterna, och värdena kommer i storleksordning (`private.size_key_sort`).
- **Appen:**
  - `lib/sizes.ts` har samma sortering som databasen (kontrollerat på alla 67 mått i Hem & inredning och alla 15 storlekar i Mode) och etiketterna.
  - `ProductFilterState.dimensions`, facetten `dimensions` och `Product.dimensions` (egna listor, ur `variants.size_kind/size_key`).
- **Filter-sheeten:**
  - **Storlek:** alla värden som pillar.
  - **Mått (cm):** pillar "160 × 230" och "Ø 200". De åtta vanligaste i listan visas i storleksordning, och valda visas alltid. Vid lika antal går den mindre storleken före. "Visa alla (N)" visar resten. Token `filterList.dimensionsTop` 8.
- **Valda pillar i filterraden:** "Storlek M" och "160 × 230 cm" (runda "Ø 200 cm").
- **Ordning:**
  - Mode: Storlek, Mått, Färg …
  - Hem: Material, Färg, Storlek, Mått …
  - Storlek står alltid före Mått.
- **Dialogen (brief 79) och idékorten** sätter aldrig storlek, så där behövdes ingen ändring.
- **Kontroller i `db:verify`:**
  - Mattor har bara Mått (19 värden), sorterade, med nycklar och inga råvärden.
  - Mode har bara Storlek: XS S M L XL 36 … 45.
  - Antalet per värde stämmer med listan med värdet valt ("Visa N produkter").
  - Ett valt mått tar inte bort de andra måtten.

## Egna beslut
- **Extra kolumn `size_key`** (utöver briefens fält). Det är den normaliserade nyckeln som filtren använder, så att "160X230", "160x230" och "160 × 230 cm" blir samma pill.
- **Mått sorteras på yta också för runda.** En rund matta på Ø 200 (ca 31 400 cm²) hamnar före 160 × 230 (36 800 cm²).
- **"Ø" före talet ger alltid diameter**, oavsett kategori. Nycklarna för runda ("ø200") tolkas då likadant överallt.
- **Ett tal i Mode utanför Skor** (t.ex. jeans "32") och tal i Elektronik blir null. Briefen anger bara skor och Hem.
- **Hems ordning** flyttar upp Storlek och Mått direkt efter Färg. Förut låg Storlek näst sist. Mått är viktigt för mattor och sängkläder.
- **Triggrar i stället för ändringar i varje importväg.** Ingen väg kan glömmas bort, och kategoribyten följer med.

## Öppet (fråga till dig)
- **Bokstavsstorlekar i Hem** (t.ex. "M" på en textil, "S"/"L" i Dekor i HomeRoom-filen) räknas som klädstorlekar enligt briefens regel och hamnar under Storlek. I Hem visas Storlek bara vid minst två värden. Det gäller i dag bara en produkt i Textil, så filtret syns inte. Ska bokstäver i Hem räknas som storlek på produkten (S/M/L), eller döljas?

## Verifiering
- tsc är rent, och Metro bygger efter varje del.
- `db:verify` och `feed:verify` är gröna efter båda delarna.
- **Inte testat på enhet.**

## Dokument
- `docs/plan.md`: designpunkt 5 är bockad.
- `docs/fas05-datamodell.md`: de nya fälten på Variant.
- `docs/design.md` §8n, `docs/wireframes.md` §10 och `docs/designsystem.md` §26: Storlek och Mått.

## Utanför uppgiften
- `data/products.ts` har dummyattribut med storlekar (`DUMMYDATA`). De tolkas nu av triggern vid seed, och inget behövde ändras.
- Brief 106 noterade att `supabase db advisors` inte gick att köra. Den är inte körd här heller.
