# 79 – Mer luft, swipe på Filter-sheeten, träfflista från dialogen, "Spara i …" och bannerns text (Fas 0)

Efter Daniels test på enheten (2026-12-01). Fem punkter i tre delar. Committa per del när tsc och Metro är gröna. Uppdatera dokumenten där briefen ändrar något (listan längst ned). `docs/spec-forslag.md` G6 är redan uppdaterad.

## Inventera först (kort)

1. Hur Sökresultat vet att den kommer från dialogen (parametern `chips`), och vad `DialogChips` och dev-sidans "Visa exempel" gör.
2. Hur `Sheet` stänger med swipe och varför `FilterSheet` har `swipeToClose: false`. Hur kort-sheeten (`presentation: 'card'`) kopplar skrollen till gesten (`SheetScrollView`).
3. Var avståndet ovanför filterraden sätts (§8n-tokens i `theme/`).

## Del 1: Mer luft och swipe på Filter-sheeten

**Mer luft (Daniel: det blir för kompakt kring filtreringen):**
- Innehållet ovanför → filterraden: `spacing.lg` 16 → **`spacing.xl` 24**. Gäller alla fem listor (i Kategorivy: rubriken → filterraden 12 → 24).
- Filterraden → resultatraden: `spacing.xs` 4 → **`spacing.sm` 8**.
- Resultatraden → grid: oförändrat 8.
- Uppdatera tokens, inga lokala siffror.

**Swipe nedåt stänger Filter-sheeten:** när listan i sheeten är skrollad till toppen och man drar nedåt följer sheeten fingret och stänger vid släpp efter `motion.sheet.dismissDistance` eller med fart, som övriga sheets. Längre ned i listan skrollar draget listan som vanligt. Stängning med swipe = X (ändringarna kastas). Prisreglaget får inte starta stängningsgesten.
- Lös det generellt i `Sheet` (helskärm) med samma koppling mellan skroll och gest som kort-sheeten har, så att alla steg med skrollande lista kan använda det. Inte ett specialfall i `FilterSheet`.

## Del 2: Träfflistan från dialogen

**Beslut (Daniel):** dialogens tolkning ska inte vara en egen sorts piller. Den fyller i de vanliga filtren, och listan visar att den kommer från dialogen med en egen rubrik.
- **Toppen:** i stället för sökfältet och bannern "Osäker på vad du behöver?": `ScreenHeader` med tillbaka och rubriken **"Förslag från dialogen"**. Tillbaka går till dialogen där man var.
- **Filtren:** dialogens tolkning (t.ex. under 1 500 kr, svart, i lager) blir **vanliga valda filter**: valda pillar i filterraden, räknas i märket, syns i sheeten och går att ändra och ta bort. Inget märke för att något kommer från AI:n.
- Ändringar i listan **följer inte med tillbaka** till dialogen.
- **Ta bort `DialogChips`** (komponent, tokens i §8n, användningen). Dev-sidans "Visa exempel" öppnar listan med förifyllda filter i stället.
- Vanlig sökning (inte från dialogen) är oförändrad: sökfältet och bannern står kvar.

## Del 3: "Spara i …" och bannerns text

- **Bannern i Sökresultat** ("Osäker på vad du behöver?"): undertexten "Få hjälp att välja till ”<sökord>”" blir **"Få hjälp att hitta rätt"** (utan sökordet; det står redan i sökfältet). Rubriken och resten är oförändrade.

- Menyvalet **"Spara i samling" heter "Spara i …"** i produktkortets kontextmeny och i mer-menyn på Produktdetalj (`components/ProductCard.tsx`, `app/product/[id].tsx`). Samma ikon (`folder-add`). Uppdatera kommentarerna som nämner "Spara i samling".

## Verifiering

- tsc och Metro gröna efter varje del.
- Filter-sheeten: dra nedåt överst stänger; dra nedåt längre ned skrollar; prisreglaget fungerar som förut.
- "Visa exempel": rubriken "Förslag från dialogen", inget sökfält, ingen banner, filtren valda i raden och i sheeten.
- Vanlig sökning ser ut som förut.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/wireframes.md` §10 (avsnittet om dialogen skrivs om, avstånd), §1 och §8b ("Spara i …").
- `docs/designsystem.md` §26 (ta bort DialogChips, Sökresultat från dialogen), §12/§13 (menyval), Sheet-swipe.
- `docs/design.md` §8l (bannerns text), §8n (avstånd, ta bort `dialogChips`), §8h (Sheet: swipe med skrollande lista), §0 och §3 (menytexten).

## Gör inte

- Ingen ny väg från dialogen till Sökresultat (egen uppgift).
- Rör inte Hem eller Följer.
