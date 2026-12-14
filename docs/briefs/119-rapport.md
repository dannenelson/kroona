# Rapport brief 119: kompakt butikskort, ingen platta i ljust läge

Klar 2026-12-14. En commit efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`. Byggt efter canvasen, artboards "Kompakt – ljust" och "Kompakt – mörkt".

**Kvar för dig:** testa på enheten i ljust och mörkt läge.
- **Woven Leather Tote, Double-breasted Blazer och Brass Pendant Set:** korten ska vara lägre och se ut som i canvasen. Informationen ska stå högerställd under priset, och ingen extern ikon ska synas.
- **Lång informationsrad:** ett begagnat auktionserbjudande med skick ska behålla lagret och korta resten med ellipsis.

## Inventering
- **`OfferCard` (brief 117–118):** två rader. Rad 1 hade chevron, platta 112 × 40 och pris med `link-external`. Rad 2 hade signalerna (betyg, index, Begagnat, skick, Auktion) under plattan, och lager och frakt under priset. Om båda fick plats avgjordes med en dold mätrad.
- **Skärmen** (`app/product/[id].tsx`) bygger korten i `offerCardProps`.
- **`BrandLogo`** ritade alltid den ljusa plattan.
- **Kontrollen** av optisk yta (`scripts/verify-logos.ts`) räknade på 112 × 40.

## Gjort
- **`OfferCard`:**
  - En rad där allt är vertikalt centrerat.
  - Padding 12 upptill, nedtill och till vänster, och 16 till höger.
  - Till vänster: logotypen och 6 under den betyg · index.
  - Till höger en tät grupp: priset och 2 under det informationsraden, högerställd, i ordningen lager · begagnat · skick · auktion · frakt.
  - Lagret är en egen text som inte krymper. Resten kortas med ellipsis inom `noteMaxWidth` 160. Den dolda mätraden är borttagen.
  - `link-external` är borttagen. Tillgänglighetsetiketten är kvar och läser nu hela informationsraden.
- **Props:**
  - `signals` tar bara `rating` och `index`.
  - Den nya `notes` (`OfferNote`: `used`, `condition`, `auction`, `shipping`) ersätter `shippingNote`.
  - Skärmen flyttar Begagnat, skick och Auktion dit, och frakten sist.
- **Logotypen:**
  - Ljust läge: `BrandLogo` med den nya `bare`, utan platta, vänsterställd i rutan 92 × 28.
  - Mörkt läge: en ljus platta 104 × 32 med 6 luft runt (den nya `padding`) och radie `radius.tile`.
  - Båda använder samma målyta (den nya `area`), 1 082 px², alltså samma som plattan i brief 118.
  - Namn utan logotyp: i ljust läge vänsterställt utan platta.
- **Tokens (`offerRow`):**
  - Nya: `logoWidth` 92, `logoHeight` 28, `plateHeight` 32, `platePadding` 6, `logoGap` 6, `noteGap` 2.
  - Borttagna: `plateWidth` och `linkIcon`.
- **Kontroller (`verify-logos.ts`):**
  - Butikskortets målyta är densamma som i brief 118 (1 082 px²).
  - Den optiska ytan kontrolleras i båda lägena, se nedan.

## Egna beslut
- **Rutan i ljust läge är 92 × 28,** samma innerruta som plattan 112 × 40 hade. Logotyperna blir då exakt lika stora som i brief 118 (Filippa K 42 × 26, Lindex 79 × 14, Royal Design 92 × 12).
- **Mörka plattan är 104 bred:** rutan 92 plus 6 på varje sida. Canvasen har 108 och 6 i sidled; jag valde 104 så att den inre bredden är densamma som i ljust läge.
- **Samma målyta i mörkt läge som i ljust.** Med höjden 20 innanför plattan blir kvadratiska logotyper mindre i mörkt läge:
  - Filippa K 32 × 20 och H&M 31 × 20 (cirka −40 % yta).
  - Nordic Nest 48 × 20 (−11 %).
  - Breda logotyper (Lindex, Royal Design) blir lika stora i båda lägena.
  - Det följer av måtten i briefen (32 hög, 6 luft).
- **Informationsraden högst 160 bred** (befintliga `noteMaxWidth`), så att priset och raden aldrig trycker undan logotypen.
- **" · " mellan betyg och index** som en egen text, som i canvasen.

## Avvikelser från briefen
- **"Demo" finns inte i koden:** ingen signal på kortet heter så, så inget har flyttats.
- **Mörka plattan är 104 i stället för canvasens 108** (se ovan).
- **Inte testat på enhet.**

## Dokument
- `docs/design.md` §8b och `docs/wireframes.md` §1: ett nytt stycke om det kompakta kortet. Stycket om brief 117 är markerat som ersatt för den ihopfällda delen.
- `docs/designsystem.md`:
  - §27: samma stycke, och props och tokens uppdaterade.
  - §18: `BrandLogo`s nya props och undantaget på butikskortet.

## Utanför uppgiften
- **Untracked brief:** `docs/briefs/120-typografi-google-sans.md` låg som ospårad fil i arbetskatalogen. Den är inte med i commiten.
