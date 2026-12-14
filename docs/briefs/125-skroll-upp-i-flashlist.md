# Brief 125: det går fortfarande inte att skrolla upp i Samling och på varumärkessidor

*Från Claude (UX-tråden), 2026-12-14. Uppföljning av bugg 2 i brief 124. Fixen i `88b9cee` löste inte felet.*

## Läget (Daniel, testat på enheten)
I både Samling och på varumärkessidor går det att skrolla ner. Så fort man drar nedåt för att skrolla upp igen stängs eller minimeras lagret. Felet gäller alltså varje drag nedåt, var i listan man än står.

## Hypotes (från Claude, ej bevisad, verifiera först)
`react-native-screen-transitions` 4.2.0 avgör om stäng-gesten får ta över utifrån listans skrollposition. Den sätts i `axisState.offset` i `useScrollGestureCoordination`, av `scrollHandler`, som är en Reanimated-händelse. Om `offset` aldrig uppdateras står listan "högst upp" för biblioteket, och då vinner stäng-gesten varje drag nedåt. Det stämmer med symptomet.

Troligt varför: `Transition.createTransitionAwareComponent(FlashList, { isScrollable: true })` gör `Animated.createAnimatedComponent(FlashList)` och sätter den sammansatta `onScroll` på FlashList. FlashList v2 har en vanlig View ytterst och lämnar `onScroll` vidare till sin skrollvy. En Reanimated-händelse som kopplas till den yttre komponenten når troligen aldrig den riktiga skrollvyn. Därför tar bibliotekets `scrollHandler` inte emot några skrollhändelser. Profildetalj fungerar eftersom den använder `Transition.ScrollView` direkt.

## Gör
1. **Verifiera först.** Logga bibliotekets `offset`, eller motsvarande värde i scroll-metadatan, medan listan skrollas i Samling. Skrolla med `scrollToOffset` i simulatorn om dragning inte går. Skriv i rapporten vad värdet gör. Står det kvar på 0 är hypotesen bekräftad.
2. **Laga så att bibliotekets skrollhantering sitter på den riktiga skrollvyn.** Ett förslag är att låta FlashList rendera bibliotekets egen skrollvy via `renderScrollComponent`, alltså `Transition.ScrollView` eller en `createTransitionAwareComponent(ScrollView, { isScrollable: true })`, och använda en vanlig FlashList (inte transition-aware). Ta då bort `ScreenAwareScrollView` från brief 124 om den inte längre behövs.
   - Kontrollera att FlashLists egna skrollhändelser fortfarande fungerar: virtualisering, sidhämtning vid slutet och skärmens `onScroll` för sticky-toppen och heron.
   - Välj en annan lösning om den är renare. Beskriv i så fall varför.
3. **Bevisa att det fungerar** genom att logga `offset` efter fixen: värdet ska följa skrollen.
4. **Samma lista** används på Partner och Samling. Kontrollera båda, och även att Profildetalj inte påverkas.

## Inte
- Uppgradera inte biblioteket i den här briefen. Om en uppgradering skulle lösa problemet, skriv det i rapporten.
- Ändra inte utseende eller rörelser.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Ta med loggvärdena före och efter i rapporten.
- Skriv en kort testlista för Daniel:
  - Skrolla ner och dra nedåt: listan ska skrolla upp.
  - Stå högst upp och dra nedåt: lagret ska stängas.
  - Gör båda i Samling och på en varumärkessida.

Rapport: `docs/briefs/125-rapport.md`.
