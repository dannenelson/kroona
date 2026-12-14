# Brief: Appen går över till bara Google Sans Flex

*Från Claude (design- och planeringstråden), 2026-12-09. För kroona-appens repo. Ge briefen nästa lediga nummer.*

## Beslut (Daniel, 2026-12-09)
Appen och sajten använder bara Google Sans Flex. Familjen Grotesk utgår. Typsnittet ska inte ha en egen identitet, utan formen kommer från hur det används. Hierarkin bärs av storlek och inte av vikt. Rubriker sätts aldrig i bold eller heavy som standard.

## Gör
1. **`docs/design.md`**
   - §0: ändra raden **Typsnitt** till "Google Sans Flex för allt ✅ (Daniel, 2026-12-09, ersätter Familjen Grotesk för rubriker)".
   - §4: skriv om inledningen och regeln, så att det bara finns ett typsnitt och hierarkin går med storlek.
   - §4, tabellen: byt typsnitt och vikter enligt nedan. Storlekarna står kvar.
   - Övriga avsnitt som nämner Familjen Grotesk (§8e, §8i, §8k, §8l, §8m, §10): byt mot stilnamnet.

   | Stil | Vikt (ny) | Tracking (ny) |
   |---|---|---|
   | `display` 34/38 | 500 | −0,8 |
   | `title1` 26/30 | 500 | −0,5 |
   | `title2` 20/24 | 500 | −0,3 |
   | `greeting` 28/32 | 400 | −0,6 |
   | `screenTitle` 28/32 | 500 | −0,6 |
   | `headline` 17/22 | 500 | 0 |
   | `price` | 500 | 0 |
   | `body`, `label`, `caption`, `micro` | oförändrade | |

2. **`theme/typography.ts`:** byt familj och vikter enligt tabellen. Ta bort Familjen Grotesk-paketet och dess laddning i `expo-font`. Se till att vikterna 400, 500 och 600 av Google Sans Flex laddas.
3. **Sök igenom koden** efter hårdkodade fontnamn eller vikter (`FamiljenGrotesk`, `fontWeight: '700'`) och byt till tokens.
4. **Verifiera** med tsc och Metro-checken. Ta skärmdumpar av Hem, Produktdetalj, Samlingsdetalj och Sparat, i ljust och mörkt tema.
5. **Committa.**

## Rapportera
- Vilka filer som ändrats.
- Var titlar blev för svaga eller för tunga med den nya vikten, och vilka justeringar du föreslår. Ändra inte storlekar utan att fråga.
