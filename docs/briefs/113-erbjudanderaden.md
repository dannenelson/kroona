# 113 – Erbjudanderaden: expandera, köp i appen och butikens sida (designpunkt 4a)

Designpunkt 4 i `docs/plan.md`, första delen. ("Finns även i" kommer i en egen brief.) **Beslut (Daniel, 2026-12-07):** erbjudanderaden på Produktdetalj får två tryckytor, som Prisjakt: vänster del **expanderar raden** med mer om butiken, höger del **köper** (ett tryck, som idag) och öppnar butiken **i en webbläsare inuti appen** så att man inte lämnar Kroona. Butikens sida nås från den expanderade delen och med långt tryck. Committa och pusha när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/113-rapport.md`.

## Inventera först (kort, i rapporten)

1. `components/product/OfferRow` och hur "Köp hos" och "Finns begagnad hos" ritas på Produktdetalj, inklusive grupperingen av begagnat per tjänst.
2. Köpet idag: `go`-anropet och `Linking.openURL` (`app/product/[id].tsx` ~rad 228). Om `expo-web-browser` finns (det verkar inte så: installera med `npx expo install expo-web-browser`).
3. Vilka uppgifter som finns per erbjudande och butik i datan: frakt/leverans (`shipping`), lager, skick och skickgrad, butikens hållbarhetsindex, butikens sida (finns den?).
4. Ikonerna `chevron-down` och `link-external` (finns båda).

## Raden

- **Vänster del** (avatar, namn och detaljraden under): tryck **expanderar/fäller ihop** raden. Liten `chevron-down` 16 i `textSecondary` efter namnet, som roterar 180° när raden är öppen (`motion.duration.base`; Minska rörelse: direkt byte).
- **Höger del** (pris och `link-external` 16 i `textSecondary` efter priset): tryck = **köp**: samma `go`-flöde som idag, men länken öppnas med `expo-web-browser` (`openBrowserAsync`, iOS: SFSafariViewController, Android: Custom Tabs) i stället för `Linking.openURL`. Haptik som idag.
- Skiljelinjen mellan ytorna syns inte; ikonerna visar vad som händer. Tryckytorna är minst 44 höga och delar raden ungefär vid priset (höger yta = pris + ikon + marginal, minst 88 bred). Tryckfeedback (`pressed`-yta) bara på den del som trycks.
- **Långt tryck** på raden: kontextmeny med **Följ <butik>** / **Sluta följa <butik>** (`company-add`/`company-check`, följ-snackbaren) och **Visa butikens sida** (navigeringsrad). Saknas butikssida: bara Följ (om butiken går att följa), annars ingen meny.
- Samma för begagnatraderna (tjänsten i stället för butiken).

## Den expanderade delen

Öppnas under raden, inom samma grupperade lista, med mjuk höjdanimation (`motion.duration.base`, easing som §8; Minska rörelse: direkt). Flera rader kan vara öppna samtidigt.

Visa **bara det som finns**, som faktarader (`label` `textSecondary` + värde `body`), i den här ordningen:
- **Frakt och leverans** (`shipping`).
- **Lager** (I lager / Få kvar / Slut).
- **Skick** (begagnat: "Mycket bra skick" m.fl., och tjänstens egen skicktext om den finns).
- **Butikens hållbarhetsindex** som på företagssidan ("4,2 av 5", tryck öppnar "Så räknar vi"), eller "Ej redovisat" med raden "Butiken har inte redovisat sin hållbarhet hos Kroona än."
- Sist en navigeringsrad **"Visa butikens sida ›"** (om sidan finns).

Betalsätt, kundnöjdhet, retur och avstånd till butik visas inte än (data saknas; kommer med portalen, Fas 1). Inga tomma rader.

## Verifiering

- tsc och Metro gröna.
- En produkt med flera erbjudanden: expandera och fäll ihop, flera öppna; köp öppnar butiken i appen och klicket loggas som förut; långt tryck ger Följ och Visa butikens sida.
- Begagnatrader likadant.
- Daniel testar på enheten (iOS) i ljust och mörkt läge.

## Dokument

- `docs/plan.md`: designpunkt 4 delvis klar (erbjudanderaden), "Finns även i" kvar.
- `docs/wireframes.md` §1, `docs/design.md` §8b, `docs/designsystem.md` (OfferRow).
- `docs/idebank.md`: betalsätt, kundnöjdhet, retur och avstånd i den expanderade raden, när butiker kan fylla i dem (portalen).

## Gör inte

- Ingen "Finns även i" (egen brief).
- Ändra inte klickloggen eller `go`.
