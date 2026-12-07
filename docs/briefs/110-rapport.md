# Rapport brief 110: tal på kläder och bokstavsstorlekar i Hem

Klar 2026-12-07. En commit (se `git log`). tsc är rent, Metro bygger (`expo export --platform ios`), och `db:verify` och `feed:verify` är gröna.

**Migrationen:** `20261207131807_size_parsing_apparel_numbers.sql` provkördes i en transaktion som rullades tillbaka. Daniel pushade den själv, eftersom behörighetskontrollen i Claude Code stoppade min push.

**Kvar för dig:** inget att testa på enheten just nu. Datan har inga kläder med tal än (se nedan).

## Vad som gjordes
- **Tolkningen** (`private.parse_size`, samma trigger som i brief 109):
  - **Tal i Mode › Kläder** (20–60, jeansmidja och EU-storlekar) är `apparel` med nyckeln talet ("32", "48").
  - **W/L-par** ("W32 L34", "W32/L34", "w30 l32") är `apparel` i Mode med nyckeln "W32 L34". Ett W utan längd ("W32") blir talet "32".
  - **Bokstavsstorlekar i Hem** (S, M, L) var redan `apparel` enligt regeln i brief 109. De är nu med i kontrollerna.
- **Sorteringen i Storlek** (`size_sort`):

  | Grupp | `size_sort` |
  |---|---|
  | Bokstäver | 100–180 |
  | Tal i Kläder | 200 + tal |
  | W/L | 300 + midja + längd/100 |
  | Skor | 1000 + storlek |
  | One size | 9000 |
- **Facettens ordning:** samma nyckel kan nu vara både ett klädtal och en skostorlek ("42"). Därför använder `private.size_key_sort` det lägsta `size_sort` som nyckeln har bland varianterna, med tolkningen som reserv. Nytt index: `variants (size_key)`.
- **Ny tolkning av alla varianter:** migrationen tolkade om alla befintliga varianter och uppdaterade listmotorns vy (`refresh materialized view`).
- **Appen:**
  - Storlek och Mått från listmotorn behåller databasens ordning och sorteras inte om i telefonen.
  - `lib/sizes.ts` sorterar egna listor på samma sätt, med tal före W/L.
  - Etiketten för W/L är nyckeln, "W32 L34".
- **Kontroller** (`scripts/verify-sizes.ts`):
  - Nu 28 kända värden: 32, W32, W32/L34, w30 l32 och 48 i Kläder, 110 i Kläder (blir ingen storlek), M i Textil och S i Dekor.
  - Sorteringen prövas i ordningen XXL → 34 → 48 → W30 L34 → W32 L30 → W32 L34 → skor → One size.

## Varianter som bytte typ
**Inga, 0 av 308.** Jämförelsen gjordes före och efter i provkörningen. Datan har i dag inga kläder med tal eller W/L, och den enda bokstavsstorleken i Hem ("M" i Textil) var redan Storlek. Mode visar som förut: XS S M L XL 36–45.

## Egna beslut
- **Intervallet 20–60 för tal i Kläder.** Det täcker jeansmidja (ca 24–40) och EU-storlekar (34–56). Barnstorlekar (t.ex. 110, 128) och andra tal blir ingen storlek, och de skulle synas som okända i kontrollerna.
- **"W32" utan längd** blir samma pill som "32".
- **Ett klädtal och en skostorlek med samma tal** ("42") är samma pill i Mode och filtrerar på båda. Briefen bedömer att de sällan blandas, eftersom skor bara finns i Skor.
- **W/L-par räknas bara i Mode.** Utanför Mode blir de ingen storlek.

## Dokument
- `docs/fas05-datamodell.md`: reglerna och sorteringen under Variant.
- `docs/design.md` §8n: Storleks ordning och bokstavsstorlekar i Hem.
