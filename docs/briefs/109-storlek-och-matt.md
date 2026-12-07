# 109 – Storlek och mått som två filter (designpunkt 5)

Designpunkt 5 i `docs/plan.md`. Storleksfiltret blandar idag klädstorlekar och mått (M, 40, 133X190, One size …), osorterat och i hundratal. **Beslut (Daniel, 2026-12-07):** två filter som aldrig blandas, och **exakta mått** (inte grupper som Små/Mellan/Stora), eftersom man handlar mattor och sängkläder efter exakt storlek. Två delar. Committa och pusha efter varje del när tsc, Metro och databaskontrollerna är gröna. Rapport i `docs/briefs/109-rapport.md`.

## Underlag (Claude, ur HomeRoom-filen 2026-12-07)

`Fashion:size` har 318 olika värden. Nästan alla är mått i cm som `BxL` med stort X: mattor (160X230, 200X300, 70X150), textil (45X45, 150X210, 140X200), sängar (90X200, 180X200), tavlor (50X70). Därtill enkla tal (`200`, `160`; runda mattor m.m.), `S`/`L` i Dekoration, `No size` och `One size`. Klädstorlekar finns idag bara i testdata.

## Inventera först (kort, i rapporten)

1. Hur `variants.size` fylls vid inläsningen (alla importvägar) och hur listmotorn räknar facetten `sizes`.
2. Hur Filter-sheeten visar Storlek idag (`ChipGroup`).
3. Kategoriträdets grupp (Mode / Hem & inredning) per produkt, så att rätt filter kan visas.

## Del 1: Tolka storleken vid inläsningen (databas)

Spara per variant, utöver råvärdet i `size`:
- `size_kind`: `apparel` (XXS–XXXL, även S/M, L/XL), `shoe` (tal 16–50 på produkter i Mode/Skor), `dimension` (`BxL`), `diameter` (ett tal på produkter i Hem), `one_size`, eller null (`No size`, tomt, okänt).
- `width_cm`, `length_cm` för `dimension`; `width_cm` för `diameter`.
- `size_sort`: ett sorteringsvärde (klädskala i ordning; skor stigande; mått efter yta, sedan bredd).
- Tolkningen tål `x`, `X`, `×`, `*`, mellanslag och decimaler med komma. Okända värden blir null och räknas i rapporten (lista dem).
- Kör om tolkningen på befintliga varianter (backfill), utan ny inläsning.
- Låsta fält och fältkällor (brief 101) påverkas inte; tolkningen är härledd ur `size`.
- Kontroller i samma stil som tidigare briefer: ett antal kända värden ger rätt typ och mått.

## Del 2: Två filter i listmotorn och appen

- Listmotorn räknar två facetter i stället för en: **`sizes`** (bara `apparel`, `shoe`, `one_size`) och **`dimensions`** (bara `dimension` och `diameter`), sorterade på `size_sort`.
- **Filter-sheeten:**
  - **Storlek** (Mode): pillar i ordningen XS → XXL, sedan skostorlekar stigande, sist One size.
  - **Mått (cm)** (Hem): pillar med "160 × 230", runda som "Ø 200". Sorterade från minst till störst. Visar de **åtta vanligaste** i listan (i storleksordning) och "Visa alla (N)" för resten.
  - Ett filter visas bara när det har minst två värden i listan (som idag). Visas båda (t.ex. i en blandad samling), ligger Storlek före Mått.
- **Valda pillar** i filterraden: "Storlek M", "160 × 230 cm".
- Dialogens tolkning (brief 79) och idékortens filter: om de sätter storlek, använd rätt facett.

## Verifiering

- tsc och Metro gröna; databaskontrollerna gröna.
- Mattor: bara Mått, sorterat, åtta + Visa alla; inga klädstorlekar. Kläder (testdata): bara Storlek i rätt ordning.
- Antalet per värde och "Visa N produkter" stämmer.
- Daniel testar på enheten.

## Dokument

- `docs/plan.md`: bocka designpunkt 5.
- `docs/fas05-datamodell.md`: de nya fälten på variant.
- `docs/wireframes.md` §10, `docs/designsystem.md` §26, `docs/design.md` §8n: Storlek och Mått.

## Gör inte

- Inga grupper (Små/Mellan/Stora) och inget intervallreglage för mått.
- Rör inte de andra designpunkterna (3, 4, 8).
