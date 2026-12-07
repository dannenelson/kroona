# Rapport brief 113: erbjudanderaden (designpunkt 4a)

Klar 2026-12-07. En commit (se `git log`). tsc är rent, Metro bygger (`expo export --platform ios`), och `db:verify` och `feed:verify` är gröna. Ingen migration.

**Kvar för dig:** testa på enheten (iOS) i ljust och mörkt läge:
- **Flera erbjudanden:** Weekday Black Studio Sneaker (14 erbjudanden), J.Lindeberg Orange Air Sneaker (12) eller Filippa K Fringe Knit Poncho (11).
  - Öppna och fäll ihop raderna, och öppna flera samtidigt.
  - Håll in en rad: Följ och Visa butikens sida.
  - Pröva begagnatraderna också.
- **Köp en HomeRoom-produkt:** butiken ska öppnas inuti appen. Klicket loggas som förut (`go` och klickloggen är orörda).
- **Seedens dummyerbjudanden** visar som förut snackbaren "Du skulle nu gå till …".

## Inventering
1. **`OfferRow`** (`components/product/OfferRow.tsx`) var en enda tryckyta: initialcirkel, namn, detaljrad, pris med lager under och en chevron.
   - Köp hos (nya erbjudanden, pris stigande) och Finns begagnad hos (begagnat grupperat per tjänst med `getUsedOffersByService`, tjänsterna efter lägsta pris) ritas som rader i en grupperad lista på Produktdetalj.
   - Begagnatradernas detaljrad är tjänstens skicktext och prisläget.
2. **Köpet:** `onOffer` anropar `clickOffer` (Edge Function `go`, som loggar klicket och svarar med länken med click_id) och öppnade sedan länken med `Linking.openURL`, alltså i Safari utanför appen.
   - Seedens dummyerbjudanden visar bara en snackbar.
   - `expo-web-browser` fanns inte. Det är installerat med `npx expo install` (~58.1.0), och plugin-raden lades till i `app.json`.
3. **Uppgifter i datan:**
   - **Per erbjudande:** frakt (`shipping`), lager, skick (`condition_grade`, `condition_text`), prisläge, ordinarie pris och länk.
   - **Per butik:** hållbarhetsindex finns bara för Återbruket och Budrummet. HomeRoom, Nordic Nest och Royal Design saknar index.
   - **Butikens sida:** varje säljare är en organisation och har en sida på Partnerdetalj.
   - **Saknas:** betalsätt, kundnöjdhet, retur och avstånd.
4. **Ikonerna** `chevron-down` och `link-external` finns båda.

## Vad som gjordes
- **`OfferRow`** har två tryckytor utan synlig skiljelinje, båda minst 44 höga:
  - **Vänster del** (initialcirkel, namn med `chevron-down` 16, detaljrad): fäller ut och ihop raden. Chevronen vrids 180° (`motion.duration.base`, `motion.easing`; Minska rörelse: direkt).
  - **Höger del** (pris och `link-external` 16): minst 88 bred (`touchTarget × 2`), och den köper.
  - `pressed`-ytan syns bara på den del som trycks.
  - Skärmläsaren får en etikett för varje del, och läget öppen/stängd.
- **Den öppnade delen:**
  - Höjden animeras. Innehållet mäts i full höjd och klipps av ytan ovanför.
  - Flera rader kan vara öppna samtidigt.
  - Faktaraderna (`FactList` med ny variant `inline`: etikett i `label` `textSecondary`, värde i `body`) linjerar med namnet. De visas i ordningen:
    - Frakt och leverans
    - Lager
    - Skick (skickgraden, "Mycket bra skick", med tjänstens egen skicktext som rad under, eller bara texten)
    - Hållbarhetsindex ("4,2 av 5", tryck öppnar "Så räknar vi", eller "Ej redovisat" med "Butiken har inte redovisat sin hållbarhet hos Kroona än.")
    - Visa butikens sida ›
  - Bara uppgifter som finns visas.
- **Köp:** samma `go`-flöde, men länken öppnas med `WebBrowser.openBrowserAsync` (SFSafariViewController på iOS, Custom Tabs på Android). Haptik som förut.
- **Långt tryck:** kontextmenyn (samma som för listrader, med initialcirkeln som lyft kopia) med Följ/Sluta följa <butik> (`company-add`/`company-check`, följ-snackbaren) och Visa butikens sida (navigeringsrad). Följnyckeln är densamma som på butikens sida.
- **Begagnatraderna** fungerar likadant, med tjänsten i stället för butiken.

## Avvikelser från briefen
- **Andrahandstjänster** får texterna "Tjänsten har inte redovisat sin hållbarhet hos Kroona än." och "Visa tjänstens sida". Briefen säger "tjänsten i stället för butiken" för begagnatraderna, och jag tillämpade det även på texterna.
- **Lagret står inte längre under priset.** Höger del är pris och ikon enligt briefen, och lagret finns i den öppnade delen.
- **Faktaradernas högerkant** ligger 4 pt innanför prisets, eftersom raderna har `FactList`s egen inre marginal (16) och prisytan har 12.
- **Kontrollen av klickloggen** gjordes inte på enhet. `go` och `clickOffer` är oförändrade, och klickkontrollerna i `db:verify` är gröna.
- **Inte testat på enhet.**

## Egna beslut
- **Skickgrad F** (Återvinning) visas aldrig, samma regel som i filtren.
- **`Fact.hint`:** ny valfri skärmläsartext för en tryckbar faktarad. Förut sade alla tryckbara rader "Visar hur indexet räknas".
- **Raden går inte att öppna** om den inte har några uppgifter att visa. Det händer i praktiken inte, eftersom Lager alltid finns.

## Dokument
- `docs/plan.md`: designpunkt 4 är delvis klar. Erbjudanderaden är gjord och "Finns även i" återstår.
- `docs/wireframes.md` §1.
- `docs/design.md` §8b.
- `docs/designsystem.md` §27 (OfferRow), före Öppna frågor.
- `docs/idebank.md`: betalsätt, kundnöjdhet, retur och avstånd i den öppnade raden.
