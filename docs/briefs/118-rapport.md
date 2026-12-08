# Rapport brief 118: regelverk för butikslogotyper

Klar 2026-12-08. En commit efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`. Daniel laddade upp de beskurna logotyperna till Storage (`npx tsx scripts/crop-logos.ts --upload`).

**Kvar för dig:** testa på enheten i ljust och mörkt läge.
- **Woven Leather Tote, Double-breasted Blazer och Brass Pendant Set:** Filippa K, Royal Design, Nordic Nest, Lindex, Återbruket och Budrummet ska se lika stora ut, alla på ljus platta utan kant, och FILIPPA K på en rad.
- **Cirklarna:** Partnerdetaljens hero, Fler i din stil och Sparat → Följer.
- **Varumärkeskortet** (`PartnerCard` variant `brand`).

## Inventering
1. **`BrandLogo` och OfferCard:**
   - `BrandLogo` ritade logotypen på en mörk platta (`overlay.logoPlate`) med 1 px kant (`overlay.logoPlateEdge`), längsta sidan 60 % (`logo.plateShare`) skalad med handmätta `RETAILER_LOGO_FILL` (Filippa K 0,59, H&M 0,50, Lindex 0,89, Nordic Nest 0,72, Royal Design 0,98).
   - OfferCard (brief 117) hade en egen platta: ljus (`logoPlateLight`) med hårlinje i ljust läge, men mörk för vita logotyper (`isWhiteLogo`), och namnet i versaler utan radgräns, därför FILIPPA K på två rader.
   - `RETAILER_LOGOS` (`data/logos.ts`) pekar på fem filer som seeden laddar upp till Storage; appen läser dem därifrån.
2. **Användning:** OfferCard (platta 112 × 40), `PartnerCard` (platta 2:1, 60 % av kortets bredd), `ProfileCard` (cirkel 76, Fler i din stil och Upptäck varumärken), Partnerdetaljens hero (cirkel 48) och listrader (cirkel), Sparat → Följer (cirkel 48). Dev-sidan (`app/components.tsx`) har en egen demo av den gamla plattan och är inte ändrad.
3. **Filerna:** SVG, bara `path`, inga transformationer, 90 × 45-ram. Synlig yta (uppmätt ur alfakanalen i 16x): Filippa K 53 × 33, H&M 45 × 29, Lindex 80 × 14, Nordic Nest 65 × 27, Royal Design 88 × 11. Alltså mellan 2 och 34 enheter luft per sida. Filippa K, Nordic Nest och Royal Design är helt vita; H&M och Lindex röda.

## Gjort
- **Beskärning** (`scripts/crop-logos.ts`): ritar filen i 16x med `sharp`, läser den synliga formens gränser ur alfakanalen och sätter `viewBox`, `width` och `height` till dem. Banorna ändras inte. `--upload` laddar upp till Storage. Filerna i `assets/dummy/logos/retailers` är beskurna. `RETAILER_LOGO_FILL` och `isWhiteLogo` är borttagna.
- **Regelverket** (`lib/logoLayout.ts`, rena funktioner):
  - `logoAspect` läser proportionen ur filens `viewBox`.
  - `logoSize` ger storleken med målytan för proportionen och krymper den proportionellt om den inte ryms i innerrutan.
  - `plateTarget` och `circleTarget` ger innerruta och målyta.
  - `prepareLogo` (regel 4): en enda ljus färg (luminans ≥ 0,7) byts mot `overlay.logoPlateInk`; flera ljusa färger ger läget `name`; annars ritas filen som den är.
- **`BrandLogo`** ritar nu alla butikslogotyper: alltid `overlay.logoPlateLight`, ingen kant, logotypen via `SvgXml`. Nya props `height` (plattans höjd) och `name` (namnet på plattan). Namnet: versaler, `label` 600, en rad, `adjustsFontSizeToFit` ned till 11 px, sedan ellipsis. Cirkel utan logotyp: initialavatar.
- **OfferCard** använder `BrandLogo` (112 × 40, radie `radius.tile`) i stället för sin egen platta.
- **`PartnerCard`** skickar namnet och **`ProfileCard`** initialerna, så att de har något att visa utan logotyp.
- **Tokens** (`logo` i `theme/spacing.ts`): `platePaddingX` 10, `platePaddingY` 6, `plateArea` 0,42, `circleInset` 0,15, `circleArea` 0,32, `nameMinFont` 11. `plateShare` styr nu bara plattans bredd på varumärkeskortet.
- **Kontroll** (`scripts/verify-logos.ts`, i `db:verify`):
  - Alla fem filer är beskurna.
  - Optisk yta på butikskortets platta, mål 1 082 px²: Filippa K 42 × 26 (+0 %), H&M 41 × 26 (+0 %), Lindex 79 × 14 (0 %), Nordic Nest 51 × 21 (0 %), Royal Design 92 × 12 (−2 %, begränsad av innerbredden 92).
  - Regel 4: de tre vita ritas mörka, H&M och Lindex som de är; testfall för färg, standardsvart, enfärgat ljust och flerfärgat ljust.
  - Storage har samma filer som repot.
  - Den gamla plattkontrollen i `verify-offer-card.ts` är borttagen.

## Egna beslut
- **Målytan 42 %** av plattans innerruta: den största där den smalaste ordbilden (Royal Design, 8:1) bara nätt begränsas av bredden, så att alla fem hamnar inom några procent. Höjs den blir Royal Design och Lindex relativt mindre.
- **Cirkeln:** innerrutan är en kvadrat med 15 % luft per sida och målytan 32 % av den. Briefen anger inga siffror.
- **Ljus färg** = luminans ≥ 0,7 (`LIGHT_LUMINANCE`).
- **Plattans radie** är kvar som förut per plats: `radius.tile` på butikskortet, `radius.control` på varumärkeskortet.
- **Plattan 112 × 40** är oförändrad; med mindre luft räckte den.

## Avvikelser från briefen
- **Regel 4 ritar vita logotyper i `overlay.logoPlateInk`** (`ink900`), inte rent svart, samma mörka färg som namnet på plattan.
- **Dev-sidans logotypdemo** (`app/components.tsx`) visar fortfarande den gamla mörka plattan; den är inte en användarskärm.
- **Inte testat på enhet.**

## Dokument
- `docs/designsystem.md` §18: regelverket, sex punkter. Storleksregeln från brief 65 är markerad som ersatt.
- `docs/design.md` §8f (logotyp i cirkel och platta) och §8b (butikskortets platta), och samma rad i `docs/wireframes.md` §1.
- `docs/plan.md`: punkten "Portalen: butikslogotyper i två varianter" är ersatt med kraven på format, ljus version och automatisk beskärning.
