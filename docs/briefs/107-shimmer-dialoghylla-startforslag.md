# 107 – Shimmer på skelettet, produkthylla i dialogen och startförslag per kategori

Designpunkt 2, 6 och 7 i `docs/plan.md` (Designtråden, från Daniels test 2026-12-03). Tre delar. Committa och pusha efter varje del när tsc och Metro är gröna. Skriv rapporten i `docs/briefs/107-rapport.md` (kort).

## Inventera först (kort, i rapporten)

1. `components/LoadState.tsx`: hur skelettets block ritas och var det används.
2. `app/dialog.tsx`: hur produktkorten visas (`ProductGrid` i masonry), `SCOPED_STARTERS` / `GENERAL_STARTERS` och tomlägets text (rad ~347).
3. Vilket kort Hems hylla "Kanske intressant för dig" använder (`RecommendedProductsRow`, `ProductCard` med `fixedHeight`).
4. Hur kategoriträdet ser ut i datan nu (nivå 1 och grupperna Mode / Hem), så att startförslagen kan väljas per grupp.

## Del 1: Shimmer på skelettet (punkt 2)

Skelettet ser stilla ut och appen kan uppfattas som låst. Lägg en **shimmer** på skelettets block:
- Ett mjukt ljusare band som sveper diagonalt över blocken, samma fas för alla block på skärmen (inte ett per block).
- Lugnt: en svepning ca 1,4 s, kort paus, upprepas. Låg kontrast (bandet bara något ljusare än blocket, i temats färger, båda lägena).
- Reanimated på UI-tråden, en implementation i `LoadState`.
- **Minska rörelse:** ingen svepning, bara en långsam pulsering i opacitet (eller statiskt om det känns lugnare).
- Lägg värdena som tokens i `theme/motion.ts`.

## Del 2: Produkthylla i dialogen (punkt 6)

Dialogens produktkort visas idag i masonry. **Byt till en horisontell, skrollbar hylla** med samma kort som Hems "Kanske intressant för dig" (de mindre produktkorten, samma höjd på alla i raden).
- Hyllan ligger under AI:ns bubbla, börjar vid skärmmarginalen och skrollar ut till skärmkanten (inte inom bubblans bredd).
- `spacing.gutter` mellan korten. Tryck öppnar Produktdetalj med zoom, långt tryck kontextmenyn, som på Hem.
- Felgränsen (`ProductGridErrorBoundary`) följer med.
- Skrollpositionen från brief 82 (frågan överst) ska fungera som förut.

## Del 3: Startförslag och text per kategori (punkt 7)

Dialogen öppnad från en kategori visar samma förslag för alla kategorier ("Till vardagsrummet", "Liten yta" …), vilket inte passar i Mode.
- **Förslag efter grupp** (via kategorins nivå 1):
  - **Mode** (kläder, skor, väskor, accessoarer): "Till vardags", "Till fest", "Något varmt", "Under 1 000 kr".
  - **Hem** (möbler, belysning, textil, dekor, kök): "Till vardagsrummet", "Liten yta", "Som present", "Under 3 000 kr".
  - Annat eller okänt: de allmänna förslagen.
  - Förslagen i en datafil (inte i skärmen), så att de är lätta att ändra.
- **Texten** i tomläget: "Berätta mer, så hjälper jag dig välja inom X." → **"Berätta vad du letar efter inom X, så hjälper jag dig att utforska."** Utan avgränsning oförändrad.

## Verifiering

- tsc och Metro gröna efter varje del.
- Skelettet: en skärm som laddar (t.ex. Kategorivy med kall start) visar shimmer; med Minska rörelse ingen svepning.
- Dialogen: en fråga som ger produkter visar en hylla; skrolla i sidled; frågan hamnar överst som förut.
- Dialogen från en Mode-kategori och en Hem-kategori: rätt förslag och den nya texten.
- Testfrågor i arkivet tas bort eller listas i rapporten.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/plan.md`: bocka punkt 2, 6 och 7 under Designtråden.
- `docs/design.md` §8 (shimmer-token) och §8l (dialogens hylla och förslag).
- `docs/wireframes.md` §7 (Dialog).

## Gör inte

- Rör inte de andra designpunkterna (1, 3, 4, 5, 8).
- Ändra inte dialogens topp, fält eller bubblor.
