# Rapport brief 125: skrolla upp i FlashList med stäng-gest

tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify` är gröna. Mätningarna gjordes i simulatorn (iPhone 17 Pro, Expo Go, egen server på port 8099). Där gick det att skrolla med `scrollToOffset`, men inte att dra. Själva gesten är därför inte provad. Testlistan står sist.

## 1. Verifiering: hypotesen stämde inte

Jag lade tillfälligt in loggning i bibliotekets `scrollHandler` (`use-scroll-gesture-coordination.ts`) och i Samlings `onScroll`, och skrollade sedan Samling "Skandinavisk stil" med `scrollToOffset`. Koden var den från `88b9cee`, före den här fixen.

```
[T125] scrollToOffset 400
[T125] lib scrollHandler offset 400 states 1 stored 0
[T125] screen onScroll 400
[T125] scrollToOffset 900
[T125] lib scrollHandler offset 402.3 states 1 stored 400
[T125] lib scrollHandler offset 443.7 states 1 stored 424.3
[T125] lib scrollHandler offset 595   states 1 stored 560.3
[T125] lib scrollHandler offset 795.7 states 1 stored 786
```

`stored` är värdet i bibliotekets skrollstatus innan det skrivs över. Bibliotekets `offset` följer alltså skrollen, och statusen finns (`states 1`). Reanimated når skrollvyn via FlashLists `getScrollableNode`, så händelserna kommer fram.

## Den verkliga orsaken: `isTouched`, inte `offset`

Bibliotekets beslut om stäng-gesten (`pan-activation-decision.ts`) tittar först på `isTouched`. Är den falsk aktiveras stäng-gesten direkt, utan att offset kontrolleras (`resolveUntouchedScrollDecision`). Kedjan:

1. **Gesten sätter flaggan.** `isTouched` sätts och nollställs av bibliotekets egen gest (`Gesture.Native`) i en `GestureDetector` runt komponentens yttersta vy.
2. **Gesten hamnar på fel vy.** För `Transition.ScrollView` (Profildetalj) är den yttersta vyn själva skrollvyn. FlashList v2 har en vanlig `View` ytterst, och där blir gesten en "dummy" i Gesture Handler.
3. **Den får inte samsas med skrollvyn.** Gesture Handler låter en dummy samexistera med skrollvyns drag bara om dummyn sitter på just den skrollvyn (`areScrollViewRecognizersCompatible`). Här gör den inte det.
4. **Den avbryts när skrollen tar över.** Då "underkänns" dummyn, och Gesture Handler skickar en avbruten beröring (`cancelPointers`, "the gesture may be made to fail without calling touchesCancelled"). Biblioteket tolkar det som att fingret är borta och sätter `isTouched` till falsk.
5. **Stäng-gesten vinner varje drag nedåt.** Med `isTouched` falsk tar stäng-gesten draget direkt, var i listan man än står. Det stämmer med symptomet.

Felet kom in med listbytet i `9b475b1` (brief 95) och gäller både Samling och Partner, som använder samma lista. Fixen i brief 124 (`ScreenAwareScrollView`) fick skrollvyn att vänta på stäng-gesten men rörde inte bibliotekets beröringsgest. Därför hjälpte den inte.

Jag har inte kunnat se `isTouched` slå om, eftersom det kräver ett riktigt drag. Kedjan ovan bygger på källkoden i Gesture Handler 3.3 och biblioteket 4.2.0.

## 2. Lagningen

Lösningen är i stort sett briefens förslag:

- **Listan:** FlashList är nu en vanlig (Reanimated-animerad) FlashList. Den renderar bibliotekets `Transition.ScrollView` som skrollvy via `renderScrollComponent` (`TransitionScrollComponent` i `components/ProductList.tsx`). Bibliotekets gest och skrollposition sitter då på den riktiga skrollvyn, precis som på Profildetalj.
- **Borttaget:** `TransitionFlashList` och `ScreenAwareScrollView` från brief 124.
- **FlashLists egna skrollhändelser:** `Transition.ScrollView` tar bara emot Reanimated-hanterare och skulle tappa FlashLists vanliga JS-hanterare. Den förs därför vidare från UI-tråden (`useAnimatedScrollHandler` och `scheduleOnRN`) med samma form (`nativeEvent`). Det är samma väg som i dag: FlashList fick sina händelser via JS även förut.
- **Skärmens `onScroll`** (parallax, titeln) sitter kvar på listan och kopplas av Reanimated till samma skrollvy.

## 3. Efter lagningen (loggar)

**Samling "Skandinavisk stil"** (6 produkter, max offset 800):

```
[T125] scrollToOffset 400
[T125] lib scrollHandler offset 400 states 1 stored 0
[T125] screen onScroll 400
[T125] scrollToOffset 4000
[T125] lib scrollHandler offset 799.7 states 1 stored 400
[T125] screen onScroll 799.7
```

FlashLists egen hanterare fick 6 händelser. Alla 6 kort ritades.

**Butikssidan Homeroom** (Partner, 475 produkter):

```
[T125] scrollToOffset 400
[T125] lib scrollHandler offset 400 states 1 stored 0
[T125] scrollToOffset 4000
[T125] lib scrollHandler offset 4000 states 1 stored 400
[T125] onEndReached 24
[T125] scrollToOffset 0
[T125] lib scrollHandler offset 0 states 1 stored 4000
render: 0–9, sedan 15–25 vid offset 4000, sedan 0–8 vid 0
```

- **Offset:** följer skrollen (400 → 4000 → 0).
- **Virtualisering:** fungerar, bara korten nära skärmen ritas.
- **Nästa sida:** `onEndReached` hämtar nästa sida (kort 25 dök upp).
- **Utseende:** sidan ser oförändrad ut i skärmbilden.

Profildetalj använder `Transition.ScrollView` direkt och påverkas inte, ingen kod där är ändrad. Område, Kategorivy och Följer använder listan utan `transitionAware` och är också oförändrade.

All tillfällig loggning är borttagen. Biblioteksfilen i `node_modules` är återställd, simulatorn är avstängd och min server på 8099 är stoppad. Din server på 8081 är orörd.

## Egna beslut

- **Ingen patch av biblioteket.** Felet går att laga i appen genom att ge biblioteket den skrollvy det är byggt för.
- **JS-bryggan för FlashLists händelser** ger högst en bildrutas fördröjning för virtualiseringen. Det märktes inte i simulatorn.
- **Uppgradering:** jag har inte undersökt om en nyare version av biblioteket stödjer FlashList v2 direkt. Med den här lösningen behövs det inte.

## Testlista för Daniel

1. **Samling:**
   - Skrolla ner i rutnätet och dra nedåt. Listan ska skrolla uppåt.
   - Gör samma sak medan listan fortfarande glider efter en flick.
2. **Samling, högst upp:** dra nedåt. Lagret ska följa fingret och stängas.
3. **Varumärkessida** (t.ex. från ett varumärkeskort) **och en butikssida** som Homeroom: samma som 1 och 2. Skrolla också långt ner och kontrollera att fler produkter laddas.
4. **Parallax och titel:** heron ska röra sig som förut, och namnet ska tonas in i toppen när heron passerat.
5. **Profildetalj:** som förut.

## Utanför uppgiften

Inget nytt.
