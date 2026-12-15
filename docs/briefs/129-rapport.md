# Rapport brief 129: infoknappen bredvid Samlingar | Önskelistor, och tydligare text

*Claude Code, 2026-12-15.*

## Vad som gjordes
1. **Placering:** infoknappen ligger precis till höger om segmentet Samlingar | Önskelistor. Vyväljaren står kvar längst till höger. Tryckytan är 44, ikonen är centrerad mot segmentet och raden har samma höjd som förut. Knappen syns bara i Mina listor.
2. **Text:** sheeten har briefens tre avsnitt ordagrant: Samling, Önskelista och Så sparar du. Underrubriker i `headline`, brödtext i `body` `textSecondary`.

Dokument: `wireframes.md`, `design.md`, `designsystem.md`.

## Stämmer "Håll inne bokmärket"?
- **Produktdetalj:** ja, enligt koden. Ett långt tryck (450 ms) på bokmärket öppnar Spara i …
- **Kortens runda knapp (en kolumn): osäkert, behöver provas på telefon.** Knappen har samma långa tryck, men den ligger inuti kortet, som har en egen gest för kontextmenyn med exakt samma tid (450 ms). Inget i koden säger vilken som vinner. Kontextmenyn kan alltså öppnas i stället, eller samtidigt. Jag har inte ändrat texten eller gesten.
- Övriga kort har ingen rund knapp. Där finns Spara i … i kontextmenyn.

## Kontroller
- `npx tsc --noEmit`: OK.
- Metro (`npx expo export --platform ios`): OK.
- `npm run db:verify`: alla kontroller gick igenom.
- `npm run feed:verify`: alla kontroller gick igenom.
- Simulator (iPhone 17, mörkt läge): placeringen och sheeten ser rätt ut, och hela texten ryms utan att skrolla. Sheeten öppnades av tillfällig kod i en kopia, inte av ett tryck.

## Beslut jag tog själv
- **Sheeten kan skrollas**, så att texten går att läsa på små skärmar.
- **Den upphöjda rutan bakom texten är borttagen.** Avsnitten ligger direkt på kortet med luft emellan, eftersom det nu är längre löptext.

## Avvikelser
- Briefen anger `design.md` §8n, men verktygsraden beskrivs i §8i. Jag uppdaterade §8i.

## Oklart
- Långt tryck på kortens runda knapp (se ovan).
- Ljust läge och små skärmar är inte kontrollerade.

## Testlista för Daniel
1. **Sparat → Mina listor:** info ska stå precis till höger om segmentet. Tryck på den och läs texten.
2. **Följer:** ingen infoknapp.
3. **Produktdetalj:** håll inne bokmärket. Spara i … ska öppnas.
4. **Kortens runda knapp:** välj en kolumn i Följer eller en kategori och håll inne bokmärket på flera kort. Bara Spara i … ska öppnas, inte kontextmenyn.
5. **Ljust läge:** kontrollera raden och sheeten.
