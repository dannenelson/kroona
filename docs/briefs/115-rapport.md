# Rapport brief 115: butiksraden, "Inkl. frakt" och färgbytet

Klar 2026-12-07. Tre commitar, var och en efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`. Ingen migration.

**Kvar för dig:** testa på enheten i ljust och mörkt läge:
- **Weekday Black Studio Sneaker och en HomeRoom-produkt:**
  - Tryck på raden köper.
  - Den runda knappen fäller ut.
  - "Inkl. frakt" ändrar priser och ordning, och valet följer med till nästa produkt.
- **Logotyper:** finns bara för Filippa K, H&M, Lindex, Nordic Nest och Royal Design, t.ex. Nordic Nest och Royal Design på seedens produkter. Övriga butiker visar namnet.
- **Hasta Kuddfodral Ljuva:** korstoning vid färgbyte.

## Inventering
1. **`OfferRow` efter brief 113–114:**
   - Två tryckytor: vänster del (initialcirkel, namn med chevron, detaljrad "Ny · Få kvar · Frakt 49 kr") fäller ut, höger del (pris och `link-external`) köper.
   - "Köp hos" är nya erbjudanden sorterade på pris. "Finns begagnad hos" är begagnat grupperat per tjänst (`getUsedOffersByService`), med tjänsterna efter lägsta pris.
2. **Frakt:**
   - Bara en text per erbjudande (`offers.shipping`), inget belopp i en egen kolumn och ingen leveranstid.
   - Inläsningen gör om Awins `delivery_cost` till "Fri frakt" eller "Frakt 49 kr". Alla 347 olika inlästa fraktexter har den formen.
   - Seeden har fritext, t.ex. "Fri frakt över 500 kr, Sverige (demo)", "Leverans 1–3 dagar, Sverige (demo)" och "Skickas eller hämtas i Uppsala (demo)".
3. **Logotyper:**
   - `BrandLogo` hämtar SVG från Storage (`organizations.logo_url`). Bara 5 organisationer har en: Filippa K, H&M, Lindex, Nordic Nest och Royal Design, alla dummymaterial.
   - Plattan (`overlay.logoPlate`) är **mörk i båda lägena**, eftersom tre av fem logotyper (Filippa K, Nordic Nest och Royal Design) är **vita** i filen. H&M och Lindex är röda och rosa.
   - Inläsningen hämtar inga logotyper.
4. **Butiksbetyg och prishistorik** saknas helt. Det finns ingen kolumn eller tabell för dem; `rating` finns bara på produkter.
5. **Färgbytet (brief 114):** innehållet tonades ut till bakgrunden (halva `motion.duration.base`), produkten byttes med `setParams` och tonades in igen.

## Del 1: raden
- **Hela raden köper:** en `Pressable` med `pressed`-ytan, `go` och webbläsaren i appen som i 113.
- **Expandera-knappen** är en egen knapp inuti raden: rund 32 med träffyta 44 (`hitSlop`), `surfaceRaised` och `chevron-down` 16 som vrids 180°.
- **Butiken:**
  - Logotypen på plattan (`BrandLogo` `plate`, 64 bred, ny token `offerRow`).
  - Saknas logotyp: namnet i `body` 500.
  - Ingen initialcirkel.
- **Signaler under logotypen** (`caption`, `textSecondary`, ikoner 12):
  - Hållbarhetsindex: `leaf` + "4,2" eller "Ej redovisat".
  - På begagnat: "Begagnat", skicket ("Mycket bra skick", eller tjänstens text när grad saknas) och "Auktion".
  - Butiksbetyg finns inte och visas inte.
- **Höger:** priset med `link-external` 14. Under det "Fri frakt" eller "Frakt 49 kr" när beloppet är känt, annars "Slut i lager" eller "Få kvar".
  - Beloppet läses bara ur texter som anger det (`lib/offerShipping.ts`).
  - "Fri frakt över 500 kr …" räknas som fri när varan själv kostar minst 500, annars som okänd.
- **Utfällt, med dagens data:**
  - **Leverans:** fritexten när den säger mer än raden, t.ex. seedens texter. För HomeRoom står allt redan i raden, så raden visas inte.
  - **Lager:** när det är känt och inte står under priset. I lager visas bara här.
  - **Skick:** tjänstens egen text när raden visar graden.
  - **Hållbarhet:** index med "Så räknar vi", eller "Butiken har inte redovisat sin hållbarhet hos Kroona än.".
  - **Visa butikens sida ›**.
  - **Knappen "Till <butik>"** (Button primary, cta).
- **Visas inte, eftersom data saknas:** speditörer, leveranstid, retur, betalsätt, omdömen, pristrend och hämta i butik. Plats för pristrend är lämnad under signalerna. Allt detta ligger i idébanken.
- **Långt tryck:** som i 113, med logotypen (eller namnet) som lyft kopia.
- **Tillgänglighet:**
  - Raden är "Köp hos <butik>, <pris> kronor, <frakt eller lager>".
  - Expandera-knappen är "Visa mer om <butik>" med `expanded`.
- **Kontroller** (`scripts/verify-shipping.ts`):
  - 8 fraktexter ger belopp bara när de anger det.
  - Kortraden under priset.
  - Alla inlästa fraktexter ger ett belopp.

## Del 2: Inkl. frakt
- **Raden "Sorterat på lägsta pris"** (`caption`, `textSecondary`) med "Inkl. frakt" och `Toggle` till höger.
- **Valet sparas lokalt** (`@kroona/includeShipping`) och delas mellan öppna produkter (`hooks/useIncludeShipping.ts`).
- **På:**
  - Priset är pris + känd frakt (fri = 0), och listan sorteras på det.
  - Texten blir "Sorterat på lägsta pris inkl. frakt".
  - Okänd frakt visar varans pris med "+ frakt" och sorteras efter de kända.
- **Begagnat:** sorteras inom och mellan tjänsterna på samma sätt.
- **Kontroller:**
  - Ordningen av och på, med okänd frakt sist.
  - Grupperna för begagnat.

## Del 3: korstoning
- **Ögonblicksbild:** vid färgbyte tas en bild av innehållet (`react-native-view-shot`, ny, version 6.1.1 som SDK 58 väntar sig) och läggs över skärmen.
- **Byte:** när bilden har laddats byts produkten under den (`setParams`, som i 114), och bilden tonas ut över `motion.duration.base` med `motion.easing`.
- **Resultat:** den gamla och den nya blandas utan att bakgrunden syns, och bilden släpps efteråt.
- **Specialfall:**
  - Minska rörelse: direkt byte.
  - Om bilden inte kan tas: direkt byte.
  - Om man byter igen under toningen: direkt byte.

## Avvikelser från briefen
- **Plattan är mörk, inte ljus.** Tre av fem logotyper är vita och skulle försvinna på en ljus platta. Den mörka plattan är redan densamma i båda lägena, så alla logotyper syns i båda. En ljus platta kräver mörka varianter av de vita logotyperna.
- **Sorteringsraden står ovanför den första erbjudandelistan**, alltså under "Finns begagnad hos" när begagnat finns, och annars under "Köp hos". Begagnat står ovanför "Köp hos" och växeln gäller båda, så en rad under "Köp hos" skulle styra en lista ovanför sig.
- **Lagret finns kvar i den utfällda delen** när frakten står under priset. Briefen nämner inte lager där, men utan raden skulle "Slut i lager" försvinna helt när frakten är känd.
- **"Auktion" står bland signalerna.** Förut stod "Auktion, bud från" i detaljraden, och briefen säger inget om auktioner.
- **Leveranstiden i raden** ("Fri frakt · 1–2 dagar") visas inte, eftersom ingen strukturerad leveranstid finns.
- **Demo som skick** finns inte i datan och visas inte.
- **Ny dependency:** `react-native-view-shot`.
  - **Varför `--force`:** `npm install` faller just nu på en befintlig peer-konflikt (react-dom 19.3.1 vill ha react ^19.3.1, projektet har 19.3.0). Med `--force` lades bara view-shot till i låsfilen.
  - **Varför inte `--legacy-peer-deps`:** det tog bort react-dom och `@react-native/metro-config` ur låsfilen, så den ändringen återställdes.
  - **Kvar att lösa:** konflikten finns kvar och bör lösas separat.
- **Inte testat på enhet.**

## Egna beslut
- **Fraktbeloppet läses ur texten** i stället för en ny kolumn. Inläsningen skriver bara två former, så det räcker utan migration. En kolumn behövs när portalen ger speditörer och leveranstider.
- **"Fri frakt över N kr"** räknas som fri bara när varans pris når gränsen, annars som okänd.
- **"+ frakt" ersätter frakt- och lagerraden under priset** när växeln är på och frakten är okänd. Lagret står då i den utfällda delen.

## Dokument
- `docs/wireframes.md` §1: butiksraden, Inkl. frakt och korstoningen.
- `docs/design.md` §8b.
- `docs/designsystem.md` §27 (OfferRow, omgjord) och §28 (korstoningen).
- `docs/idebank.md`: speditörer med fossilfri markering, leveranstid, retur, betalsätt, butiksbetyg och omdömen, pristrend, hämta i butik med avstånd, Demo.
- `docs/spec-forslag.md` J: öppen sortering och pristrend bara med bevis.
