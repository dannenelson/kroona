# Rapport brief 121: mörka plattan följer logotypen

Klar 2026-12-14. En commit efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`.

**Kvar för dig:** testa på enheten i mörkt läge.
- **Woven Leather Tote, Double-breasted Blazer och Brass Pendant Set:** logotyperna ska vara lika stora som i ljust läge.
- **Plattorna:** de ska vara olika breda, lika höga och vänsterställda.

## Storlek per butik

Värdena kommer från `db:verify`. Logotypen är identisk i båda temana. Plattan finns bara i mörkt läge.

| Butik | Logotyp, ljust | Logotyp, mörkt | Platta, mörkt |
|---|---|---|---|
| Filippa K | 42 × 26 | 42 × 26 | 54 × 36 |
| H&M | 41 × 26 | 41 × 26 | 53 × 36 |
| Lindex | 79 × 14 | 79 × 14 | 91 × 36 |
| Nordic Nest | 51 × 21 | 51 × 21 | 63 × 36 |
| Royal Design | 92 × 12 | 92 × 12 | 104 × 36 |

Jämfört med brief 119 får Filippa K och H&M tillbaka sina cirka 40 % yta i mörkt läge, och Nordic Nest sina 11 %.

## Gjort
- **`BrandLogo`:** den nya propen `hug: { x, y }` ersätter `padding`.
  - Logotypen storleksätts som med `bare`, i rutan `size` × `height` med målytan `area`.
  - Plattan läggs runt logotypen: bredden är logotypen + 2 × `x`, höjden är fast `height` + 2 × `y`, och logotypen centreras.
  - Utan logotyp har plattan samma höjd, bredden följer namnet (högst rutan + luften), och namnet krymper och kortas som förut.
- **`OfferCard`:** i mörkt läge `BrandLogo` med `size` 92, `height` 28, `hug` 6/4 och samma `area` som i ljust läge. Plattan står vänsterställd i vänsterkolumnen med betyg · index `logoGap` under, som förut. Radien är oförändrad (`radius.tile`).
- **Tokens (`offerRow`):** `plateHeight` 32 → 36. `platePadding` 6 är ersatt av `platePaddingX` 6 och `platePaddingY` 4.
- **Kontroller (`verify-logos.ts`):**
  - Mörka plattans höjd är 36 = 28 + 2 × 4.
  - Varje logotyps storlek, samma i båda temana, och plattans bredd per butik (tabellen ovan).
- **Ljust läge:** ingenting är ändrat.

## Egna beslut
- **Medan logotypfilen laddas** är den mörka plattan full bredd (104 × 36) och krymper när filen har kommit. Före brief 121 hade den alltid fast bredd, så då uppstod inget hopp.
- **`plateHeight` är en egen token** som briefen ber om, även om höjden också går att räkna fram. BrandLogo räknar höjden ur `logoHeight` och `platePaddingY`. Kontrollen ser till att det blir 36, så att talen inte kan glida isär.

## Avvikelser från briefen
- **Andra sektioner i docs:** briefen nämner design.md §11 och designsystem.md §26, men de handlar om filter och sortering. Butikskortet och logotyperna står i design.md §8b, designsystem.md §18 och §27 och wireframes.md §1. Jag har uppdaterat dem i stället.
- **Canvasens artboard "Kompakt – mörkt"** visar fortfarande den fasta plattan 108 × 32. Jag har bara uppdaterat måtten i dokumenttexten, inte själva canvasen.
- **Inte testat på enhet.**

## Dokument
- `docs/design.md` §8b och `docs/wireframes.md` §1: regeln "samma storlek i båda temana, i mörkt läge bara plattan runt", med måtten per butik. 104 × 32 är borttaget.
- `docs/designsystem.md`:
  - §18: undantaget på butikskortet och den nya propen `hug`.
  - §27: tokens och måtten.
