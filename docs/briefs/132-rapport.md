# Rapport brief 132: inga blinkningar och aldrig vitt längst bak

Klar 2026-12-15. Båda felen återskapades i iOS-simulatorn, filmades i 60 bilder/s före och efter och är borta på filmen. Inte provat på din telefon.

## Bugg 1: blink när lightboxen stängs
**Orsak:** det var inte en bild som laddades om. Lightboxens mörka lager fastnade.
- Lagret ritades av övergångsbiblioteket, som bara räknar om stilen när dess egna värden ändras. Vårt värde `lightboxBackdrop` (drag och flygning) märkte det inte.
- Under flygningen stod lagret därför stilla på den styrka det hade när flygningen började. I testet var det cirka 40 %.
- När lightboxens bildkopia tonades bort syntes sidan genom lagret: först mörkare, sedan full ljusstyrka i ett hopp när lightboxen stängdes.

**De misstänkta orsakerna i briefen:** heron monteras inte om, ritas inte om och laddar ingen bild när lightboxen stängs (loggat). Bilden låg rätt under hela tiden.

**Commit:** `5160a1c` (brief 131) gjorde felet synligt, eftersom bilden sedan dess landar på sidan medan lagret ligger kvar. Att lagret inte följer med är äldre än så. Det är min läsning av koden, jag har inte testat äldre versioner.

**Rättning:** `components/product/LightboxBackdrop.tsx` ritar lagret och läser värdet direkt. Flygningen är oförändrad.

**Mätt efteråt:** texten på sidan har full ljusstyrka från landningen och framåt, utan svacka eller hopp.

## Bugg 2: blink vid färgbyte i mörkt tema
**Orsak:** ett fel som funnits hela tiden, inte brief 117:s fel som kommit tillbaka.
- Vid färgbytet fotograferas sidan, och fotot tonas ut över den nya färgen.
- Ytan som fotograferas saknade bakgrundsfärg, och jpg har ingen genomskinlighet. Sidans yta fick därför fel färg i fotot.

**Commit:** `5a998f6` (brief 115, del 3), där korstoningen byggdes. Brief 117 (`ed71fa9`) rättade bara bildytan.

**I simulatorn blev ytan för mörk, inte ljus** (från 19/22/25 till som mest 3/3/5). Att den blir ljus på telefon är min slutsats: samma genomskinliga yta kan fyllas olika. Jag har alltså inte sett det ljusa blinket själv.

**Rättning:** ytan har nu `colors.bg`. Efteråt ligger färgen stilla genom bytena. Färgraden är oförändrad.

## Genomgång: aldrig vitt längst bak
**Var eller kunde bli ljusa, nu ändrade:**
- **Systemets fönster bakom appen:** hade ingen egen färg. Följer nu `colors.bg` via `expo-system-ui` (nytt paket).
- **Tangentbord, systemdialoger och webbläsaren i appen:** följde telefonens läge, inte appens. De följer nu valet i Inställningar.
- **Webbläsarens fält:** har nu `colors.bg` och `textPrimary`. Butikens egen sida styr vi inte över.
- **`app.json`:** saknade `backgroundColor`. Den är nu mörk, som splashen.
- **Ytan som fotograferas vid färgbyte** (bugg 2).

**Redan rätt, inte ändrade:**
- Rotvyn, laddningsvyn, navigationens tema och flikarna.
- Alla skärmar har egen bakgrund i `colors.bg`. Lightboxen är mörk med flit i båda teman.
- Sheets, menyer och snackbar är egna lager med temats färger. Appen har ingen `Modal` och ingen WebView.
- Bildernas platshållare använder `colors.placeholder`.

## Kontroller
- tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify` är gröna.
- `db:verify` föll först av min ändring, eftersom temat då drog in Expo i Node-skripten. Jag flyttade koden till `components/SystemAppearance.tsx`, och kontrollen gick sedan igenom.
- Simulator, mörkt tema med telefonen i ljust läge: två zoomningar och stängningar (bild 2 och bild 1) och tre färgbyten. Zoomen och draget startades av kod, inte av fingrar.

## Beslut jag tog själv
- Splash och `backgroundColor` i `app.json` är mörka för alla, eftersom de visas innan temavalet är inläst.
- Regeln om ytan längst bak står nu i `docs/design.md` §2.

## Avvikelser
- Inga från briefen.

## Oklart
- **Inte provat:** tangentbord, systemdialoger, webbläsaren, sheets och ljust tema efter ändringen.
- **Nästa bygge:** `backgroundColor` i `app.json` syns först i ett eget bygge, inte i Expo Go.
- **Utanför uppgiften:** spärren av kantswipe vid inzoomad bild (`lightboxGestureLock`) läses på samma sätt som lagret gjorde, så den kan slå till för sent. Jag har inte sett något fel och har inte ändrat den.

## Testlista för Daniel
Mörkt tema i Kroona, gärna med telefonen i ljust läge.
1. **Lightbox:** zooma in på en bild, zooma ut, dra för att stänga. Upprepa flera gånger, på första och andra bilden. Ingen blinkning, och sidan ljusnar mjukt medan bilden flyger.
2. **Lightbox, avbrutet drag:** dra lite och släpp. Bilden fjädrar tillbaka och bakgrunden blir mörk igen.
3. **Färgbyte:** Stol Zara, byt färg snabbt flera gånger. Inget ljust blink.
4. **Sheets och menyer:** öppna och stäng Spara, Filter och ⋯.
5. **Sök:** tangentbordet ska vara mörkt.
6. **Köp hos:** öppna en butik. Webbläsarens fält ska vara mörkt.
7. **Inställningar:** byt mellan Ljust, Mörkt och System. Allt ska följa med direkt.
