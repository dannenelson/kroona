# Rapport brief 128: bokmärket i kontextmenyn, och Visa alla vid rubriken

*Claude Code, 2026-12-15.*

## Vad som gjordes
1. **Bokmärket i kontextmenyn** (`components/ProductCard.tsx`): ikonen följer nu bara Sparade produkter, precis som texten. Förut var den ifylld även när produkten bara låg i en samling. Alla produktkort har samma meny, så det gäller listor, hyllor och dialogens hylla. Produktdetalj är orörd.
2. **Visa alla** står till höger om sektionsrubriken i Sparat → Följer, bara vid fler än tre. Raden under de tre senaste är borta.
3. **Listvyernas rubriker:** "Varumärken du följer", "Butiker du följer", "Personer du följer", "Områden du följer" och "Samlingar du följer". Den lilla rubriken som tonar in i toppen är densamma. Sektionsrubrikerna i Följer är oförändrade.

Dokument: `wireframes.md`, `designsystem.md`, `design.md`, `ia-karta.md`.

## Kontroller
- `npx tsc --noEmit`: OK.
- Metro (`npx expo export --platform ios`): OK.
- `npm run db:verify`: alla kontroller gick igenom.
- `npm run feed:verify`: alla kontroller gick igenom.

## Beslut jag tog själv
- **Stilen på Visa alla** är den som länken hade i Följer före brief 127: dämpad text utan pil, på rubrikens baslinje. "Visa fler" på Hem och Hitta har en pil.
- **Tryckytan** är 44 hög, lite större än den gamla länkens.
- **Den runda spara-knappen på en-kolumn-korten** är oförändrad och kan vara ifylld när produkten bara ligger i en samling. Briefen gäller kontextmenyn. På ett sådant kort kan alltså knappen vara ifylld medan menyns ikon är ofylld.

## Avvikelser
- Inga från briefen.

## Oklart
- Ändringarna är inte sedda eller provade i appen, bara kontrollerade med typer, bygge och databaskontroller.

## Testlista för Daniel
1. **Bara i en samling:** lägg en produkt i en samling men inte i Sparade produkter. Håll in kortet: ofylld ikon och "Spara".
2. **I Sparade produkter:** välj Spara och håll in kortet igen: ifylld ikon och "Sparad".
3. **Andra ställen:** samma sak på en hylla på Hem och i dialogens hylla.
4. **Produktdetalj:** produkten från punkt 1 före sparandet ska ha ifyllt bokmärke där, som förut.
5. **Visa alla:** i Sparat → Följer ska länken stå till höger om rubriken när du följer fler än tre, och saknas annars.
6. **Listvyerna:** öppna Visa alla för varje typ och kontrollera rubriken. Skrolla om listan är lång: den lilla rubriken ska tona in i toppen.
