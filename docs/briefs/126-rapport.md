# Rapport brief 126: tryck på aktiv flik, och Följ på Område

*Claude Code, 2026-12-14.*

## Vad som gjordes

### 1. Tryck på den aktiva fliken
- Ny hook `hooks/useScrollToTopOnTabPress.ts`. Den lyssnar på `tabPress`, som `CustomTabBar` skickar till flikens skärm innan fliken byts.
- Om skärmen redan var fokuserad skrollar den listan till 0:
  - FlashList med `scrollToOffset`.
  - ScrollView med `scrollTo`.
- Med Minska rörelse sker det utan animation (`useReduceMotion`).
- Tryck på en annan flik påverkas inte: lyssnaren gör ingenting när skärmen inte var fokuserad, och flikbytet sker som förut i `CustomTabBar`.
- Står sidan redan överst händer ingenting, eftersom en skroll till 0 från 0 inte flyttar något.
- Används på alla fyra startsidor:
  - **Hem** (`app/(tabs)/index.tsx`): sidans ScrollView.
  - **Följer** (`app/(tabs)/feed.tsx`): produktlistan. `ProductList` har fått en ny prop `listRef`, som går rakt igenom Reanimated till FlashList-instansen.
  - **Hitta** (`app/(tabs)/find.tsx`): sidans ScrollView.
  - **Sparat** (`app/(tabs)/saved.tsx`): sidans ScrollView. Båda text-flikarna (Mina listor, Följer) ligger i samma skrollvy, så trycket skrollar det som visas.

### 2. Följ på Område
- Följ ligger nu i `ScreenHeader`s `action` i `app/area/[id].tsx`, på samma plats som "Fråga AI" på Kategorivyn.
- Pillen är `size="filter"`, `variant="filled"` och `selected={followed}`, med samma text som förut (Följ / Följer).
- `metaRow` är borttagen. Beskrivningen ligger kvar under rubriken med samma luft (`paddingTop: spacing.md`).
- Kommentaren överst i filen är uppdaterad.

### Dokument
- `wireframes.md`: Områdesdetalj under "Per skärm".
- `design.md`:
  - En ny punkt om tryck på aktiv flik under Nedre menyn.
  - Områdesdetaljens rad, som fortfarande sa "antal + Följ-pill".
- `designsystem.md`: `ScreenHeader`s `action` nämner nu Områdesdetaljens Följ.

## Kontroller
- `npx tsc --noEmit`: OK.
- Metro (`npx expo export --platform ios`): OK.
- `npm run db:verify`: "Alla kontroller gick igenom."
- `npm run feed:verify`: "Alla kontroller gick igenom."

## Beslut jag tog själv
- **"Fliken står längre in" byggdes inte.** Alla detaljskärmar (produkt, samling, område och så vidare) ligger i rotstacken (`BlankStack`) ovanpå flikarna och täcker flikraden. Det finns alltså inget läge där man trycker på en flik medan något är öppnat "inne i" fliken. Kod för det fallet skulle aldrig köras. Det står i hookens kommentar och i `design.md`. Får flikarna egna stackar senare behöver hooken det fallet.
- **Egen hook i stället för `useScrollToTop` från expo-router.** Den inbyggda animerar alltid och tar inte hänsyn till Minska rörelse.
- **Ingen kontroll av "redan överst" i koden.** En skroll till 0 när listan står på 0 gör ingenting, så hooken behöver inte läsa av skrollen.
- **Följ fick `size="filter"` men behöll `variant="filled"`.** Det är samma stil som förut i den storlek som briefen anger. "Fråga AI" har också `filled`, som är standard.

## Avvikelser
- Briefens fall "fliken står längre in" finns inte i appens navigation och byggdes inte (se ovan).
- Briefen nämner TextTabs på Följer. Följer har pillar (FilterPills), inte TextTabs, och en enda lista. Trycket skrollar den listan.
- "Sticky-toppen": ingen av de fyra startsidorna har en sticky topp (ingen `stickyHeaderIndices`). Rubriken ligger i innehållet under `EdgeFade` och landar på samma plats som vid öppning, eftersom offset 0 är startläget. Inget behövde justeras.

## Oklart
- **Inget av det nya är provat i appen.** Simulatorn här kan inte trycka på flikraden eller öppna Område och trycka på pillen. Bygget, typerna och kontrollerna är gröna, men inte beteendet. Att `scrollToOffset` når FlashList har jag läst i Reanimateds källkod (`_setComponentRef` skickar vidare FlashLists ref), inte provat.

## Testlista för Daniel
1. **Hem:** skrolla ner och tryck på Hem. Sidan ska glida upp till toppen, och rubriken och fältet ska stå som vid öppning. Tryck igen: ingenting ska hända.
2. **Följer:** skrolla långt ner i flödet (gärna förbi en sidladdning) och tryck på Följer. Listan ska glida till toppen med pillarna synliga. Prova både masonry och en kolumn.
3. **Hitta:** skrolla ner och tryck på Hitta. Sidan ska gå till toppen.
4. **Sparat:** skrolla ner i Mina listor och tryck på Sparat. Byt till text-fliken Följer, skrolla och tryck igen. Båda ska gå till toppen.
5. **Byte av flik:** från Hem (nerskrollad), tryck på Hitta. Hitta ska öppnas som vanligt, och Hem ska stå kvar där du lämnade den när du går tillbaka.
6. **Minska rörelse på:** samma tryck ska hoppa direkt till toppen utan animation.
7. **Område:** öppna ett område. Följ ska stå till höger om rubriken, i samma höjd som "Fråga AI" på en Kategorivy. Tryck på pillen: den ska bli Följer (markerad), och området ska synas i Sparat → Följer → Områden. Kontrollera ett långt områdesnamn: rubriken ska radbryta före pillen.
8. **Område:** beskrivningen ska ligga under rubriken med samma luft som förut, och filterraden ska följa som förut.
