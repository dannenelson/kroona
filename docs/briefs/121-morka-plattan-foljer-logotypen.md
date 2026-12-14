# Brief 121: mörka plattan följer logotypen

*Från Claude (UX-tråden), 2026-12-14. Fix efter rapport 119. Beslut: Daniel, 2026-12-14.*

## Problem
I brief 119 har mörka plattan fast storlek 104 × 32 med 6 px luft. Då blir det bara 20 px höjd kvar åt logotypen, och kvadratiska logotyper blir mycket mindre i mörkt läge än i ljust. Filippa K och H&M tappar cirka 40 % yta och Nordic Nest 11 %. Det är just de logotyperna som behöver ytan för att kännas igen.

## Regel
**Logotypen har samma storlek i båda temana.** I mörkt läge läggs bara plattan till runt den.

## Gör
1. **Logotypens storlek** räknas exakt som i ljust läge: rutan 92 × 28 och samma målyta (`area`). Mörkt läge använder alltså samma storlek som ljust, till exempel Filippa K 42 × 26, Lindex 79 × 14 och Royal Design 92 × 12.
2. **Mörka plattan sluter tätt kring logotypen:**
   - Bredden är logotypens bredd + 6 px på varje sida. Filippa K får då cirka 54 och Royal Design 104.
   - Höjden är fast 36 för alla, alltså maxhöjden 28 + 4 px uppe och nere. Det håller jämn rytm mellan korten.
   - Logotypen centreras i plattan, både lodrätt och vågrätt.
   - Radien är som i dag (`radius.tile`).
3. **Plattan vänsterställs** i kortet, på samma plats som logotypen står i ljust läge. Betyg · index ligger kvar under den med samma avstånd (`logoGap`).
4. **Namn utan logotyp** i mörkt läge: samma platta, med bredden efter texten.
5. **Tokens:** byt `plateHeight` 32 mot 36. Ersätt `platePadding` 6 med `platePaddingX` 6 och `platePaddingY` 4. Övriga står kvar.
6. **Docs:** uppdatera design.md §11 och designsystem.md §18/§26 med regeln ovan. Uppdatera även canvasens mått i texten där de nämns.

## Inte
- Ändra ingenting i ljust läge.
- Ändra inte målytan eller rutan 92 × 28.
- Lägg inte till någon platta i ljust läge.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Ange i rapporten logotypens storlek per butik i ljust och mörkt läge. Den ska vara identisk i båda temana. Ange också plattans bredd per butik.

Rapport: `docs/briefs/121-rapport.md`. "Demo" från brief 119 är stängt, eftersom den signalen inte finns.
