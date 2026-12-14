# Rapport brief 124: buggar i Samling och gestanimationer

tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify` är gröna. Gesterna är inte provade på enhet. Simulatorn kunde inte dra (bara iOS-runtime finns, ingen Simulator-app eller touchverktyg), så allt nedan bygger på läsning av koden och biblioteken. Testlistan står sist.

## Bugg 1: parallaxen i Samling

**Orsak, och när den kom in:** `9b475b1` (brief 95, listbytet till FlashList).

- Parallaxen flyttar hero-bilden nedåt med halva skrollen. Den förutsatte att innehållet under heron har temats bakgrund och täcker bilden (`useParallaxHero`: "Innehållet under hero måste ha temats bakgrund").
- Före brief 95 låg filter och rutnät inne i `body`, som har bakgrund.
- Sedan brief 95 ligger filterraden, resultatraden och korten i FlashList, och de är genomskinliga. På Samling är `body` bara 16 px hög, så bilden syns genom allt under heron.
- På Partner täcker den långa texten (Om, Hållbarhet, Säljs hos …) nästan alltid bilden, så felet syns sällan där. Det är samma fel.

**Lagat i `ProfileHero`, delad av Samling och Partner:**

- Bilden ligger i en klippyta som slutar vid heroens nederkant men når en skärmhöjd uppåt.
- Bilden kan aldrig synas under heron. Överscrollen, där bilden växer uppåt, och parallaxens fart är oförändrade.
- Det ser ut som före brief 95: bilden försvinner vid heroens kant, precis där innehållet börjar.

Bakgrund på listan fungerade inte som lösning. FlashList har ingen egen yta för cellerna, så sidmarginalerna och glappen i masonryn hade förblivit genomskinliga.

## Bugg 2: det går inte att skrolla upp i Samling

**Det jag hittade:**

- Biblioteket kopplar skrollen till stäng-gesten via en `GestureDetector` runt komponentens yttersta vy.
  - För `Transition.ScrollView` (Profildetalj) är den vyn själva skrollvyn. Gesture Handler gör då skrollvyns drag beroende av stäng-gesten: skrollen börjar först när stäng-gesten har avstått, och den avstår när listan inte står överst.
  - FlashList v2 har en vanlig `View` ytterst runt skrollvyn. Där blir det en "dummy"-gest som bara registrerar beröring. Skrollvyns eget drag och stäng-gesten blir aldrig ordnade sinsemellan, och den som hinner först vinner.
- Det gäller alla listor med `transitionAware` sedan `9b475b1` (brief 95), alltså Samling och Partner.

**Lagat i `ProductList`:**

- FlashList får en egen skrollvy (`ScreenAwareScrollView`, via `renderScrollComponent`, bara när `transitionAware`).
- Den lägger samma regel på den riktiga skrollvyn med bibliotekets publika `useScreenGesture()`.
- Skrollhändelserna (FlashLists egna, parallaxen och bibliotekets skrollposition) går som förut.

**Osäkerhet:**

- Jag har inte kunnat återskapa felet. Skillnaden ovan är den enda jag hittar mellan skärmarna där det fungerar och där det inte gör det.
- Jag hittar ingen skillnad mellan Samling och Partner. Om Partner fungerar för dig när du skrollar ner bland produkterna och sedan drar nedåt, då förklarar detta inte hela felet. Säg till i så fall.
- Jag kontrollerade också att skrollpositionen når övergången. Parallaxen och bibliotekets skrollposition drivs av samma sammansatta skrollhanterare, så de fungerar eller faller tillsammans. Den synliga parallaxen visar att händelserna kommer fram.

## Bugg 3: ingen animation under gesten, sedan direkt byte

**Orsak:**

- Hierarkirörelsen (`hierarchyScreenOptions`) zoomar från kortet man öppnade från. Finns inget sådant kort ger bibliotekets zoom en tom stil (`buildZoomStyles` returnerar `{}` utan källa).
- Skärmen rör sig då inte alls när den öppnas eller under gesten. Den tas bort först när gesten släpps.

**Det handlar om vägen in, inte om ägd eller oägd:**

- Varumärkessidor utan ägare nås nästan bara från varumärkesraden på Produktdetalj, och den skickar inget kort.
- Ägda varumärken nås oftast via kort med zoom (PartnerCard, ProfileCard).
- Samma fel finns för:
  - "Visa butikens sida" i erbjudanderaden (brief 113)
  - Säljs hos (brief 112)
  - kuratorraden på Samling
  - Öppna i Sparats meny
  - Produktdetalj efter färgbyte (där tas `b` bort)

**När:**

- Varumärkesraden finns sedan `31499f0` (2026-11-26).
- Felet blev vanligt med `4ff6bce` (brief 112), när alla varumärken fick sidor.

**Lagat i `hierarchyScreenOptions`:**

- Saknas källa tonas skärmen in från lätt förminskad. Det är en ny token, `motion.detailNoSourceFromScale` 0,96.
- Skärmen följer fingret under stäng-gesten (ned eller kantswipe) och tonas ut. Skärmen bakom ligger still.
- Minska rörelse: bara opacitet.
- Med kort är zoomen oförändrad.

## Skärmarna med hero och stängningsgest

| Skärm | Lista | Bugg 1 | Bugg 2 | Bugg 3 |
|---|---|---|---|---|
| Samling | FlashList | lagad | lagad (se osäkerhet) | lagad (kuratorraden → profil/varumärke) |
| Partner med ägare | FlashList | samma fel, syntes sällan; lagad | samma koppling; lagad | lagad (vägar utan kort) |
| Partner utan ägare | FlashList | lagad | lagad | lagad |
| Profildetalj | `Transition.ScrollView` | ingen parallax | fungerar redan (rätt koppling) | lagad (kuratorraden på Samling) |
| Område, Kategorivy | FlashList utan `transitionAware` | ingen hero | ingen drag-ned-gest (vanlig push, kantswipe) | rör sig redan (glider in från höger) |

Produktdetalj använder samma hierarkirörelse och får också den nya rörelsen när det saknas kort, till exempel efter färgbyte.

## Egna beslut

- **Klipp i heron i stället för bakgrund på listan:** lösningen sitter i den delade heron, inte som specialfall i Samling.
- **Rörelsen utan källa** är ny men liten: tonas med lätt skala, samma skala som lightboxens fade. Utan någon stil kopplad till förloppet kan gesten inte synas alls.
- **Ny token** `motion.detailNoSourceFromScale`. Dokumenterad i `design.md` §8c (ny punkt "Utan källa" och en mening under Stängning) och i `designsystem.md` (parallax).

## Testlista för Daniel

1. **Samling (kuraterad, med bild):**
   - Skrolla långsamt ner. Bilden ska röra sig långsammare än innehållet och klippas vid heroens nederkant. Den får inte synas bakom filterraden eller korten.
   - Dra nedåt längst upp så att det studsar. Bilden ska växa uppåt som förut.
2. **Samling, skrolla upp:**
   - Skrolla ner en bit i rutnätet och dra sedan nedåt. Listan ska skrolla uppåt, inte stänga.
   - Gör samma sak medan listan fortfarande glider efter en flick.
   - Skrolla hela vägen upp och dra nedåt igen. Nu ska skärmen följa fingret och stänga.
3. **Sparade produkter och en egen samling (mosaik):** samma som 1 och 2.
4. **Partner med ägare, från ett varumärkeskort:**
   - Zoomen ska vara som förut.
   - Skrolla ner bland produkterna och dra nedåt. Listan ska skrolla.
   - Längst upp ska skärmen stänga och zooma tillbaka till kortet.
5. **Partner utan ägare, från varumärkesraden på Produktdetalj:**
   - Öppningen ska tonas in.
   - Dra nedåt längst upp, och prova även kantswipe. Skärmen ska följa fingret och tonas ut, och Produktdetalj bakom ska ligga still.
   - Släpp kort: skärmen ska fjädra tillbaka.
6. **Säljs hos** (en butik från en varumärkessida) och **"Visa butikens sida"** i erbjudanderaden: samma som 5.
7. **Produktdetalj, färgbyte:** byt färg och stäng sedan med drag nedåt. Skärmen ska följa fingret och tonas ut, inte försvinna direkt. Bytet i sig ska se ut som förut.
8. **Profildetalj** (från kuratorraden på en samling): öppning och stängning som i 5.
9. **Minska rörelse på:** i 5 ska bara opaciteten ändras. I 1 ska det inte finnas någon parallax.

## Utanför uppgiften

- **Onödiga omritningar av korten (brief 111):** på Samling skapas `removeItem` på nytt vid varje rendering och skickas som kontextvärde. Varje rendering av skärmen ritar därför om alla kort i en egen lista, trots memo. Det beror inte på buggarna, men det kostar prestanda och bör läggas i `useCallback`.
