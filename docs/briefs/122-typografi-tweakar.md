# Brief 122: typografi, tweakar efter test av Google Sans Flex

*Från Claude (UX-tråden), 2026-12-14. Efter Daniels test av brief 120 på enheten. Det här är ett prov: Daniel bedömer resultatet på enheten.*

## Problem (Daniel, 2026-12-14)
- Text på bild och hälsningen på Hem känns för tunna.
- Produktnamn och pris skiljer sig för lite. Båda har samma storlek, och vikterna är 400 mot 500.
- Produktnamnen har för luftigt radavstånd.

## Gör
1. **Text på foto: 600.** Gäller titlar som ligger på en bild: samlingskort, områdeskort, bildkort i Kategorivyn och Hitta, och de tre stilarna för bildkortstitlar (`editorialLarge`/`Medium`/`Small`, om de bara används på foto). Det är ett uttalat undantag och ingen ny standard. Om en stil används både på foto och på ren yta: gör en egen variant för foto i stället för att ändra stilen.
2. **Hälsningen** (`greeting`): vikten 400 → 500.
3. **Priset** (`price`): vikten 500 → 600 på alla produktkort. Namnet ligger kvar på 400. Storlekarna ändras inte. Valutan ("kr") får samma vikt som priset.
4. **Radavstånd för produktnamn** i `ProductCardText`. Brödtexten (`body`) ändras inte.
   - Små kort: 15/22 → 15/19.
   - Stora kort: 17/22 → 17/21.

   Lägg värdena som egna tokens, till exempel `productName` och `productNameLarge` i `theme/typography.ts`, och inte som siffror i komponenten.
5. **Docs:** skriv in undantagen i design.md §4.
   - Text på foto får 600 för läsbarheten.
   - Priset får 600 eftersom det är data att skanna och inte en rubrik.
   - Nämn även de nya tokens för produktnamn.

   Lägg också till samma sak i designsystem.md där korten beskrivs.

## Inte
- Ändra inga andra storlekar eller vikter.
- Rör inte portalen.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- I rapporten: lista exakt vilka stilar och komponenter som fick 600, så att det är lätt att backa enskilda delar.

Rapport: `docs/briefs/122-rapport.md`.
