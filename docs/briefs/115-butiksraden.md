# 115 – Butiksraden på Produktdetalj, "Inkl. frakt" och färgbytet

Ersätter radens uppbyggnad från brief 113 och rättar färgbytet från brief 114. Underlag: Daniels lista (2026-12-07) och en gammal skiss som **inte** är en färdig design; besluten nedan är det som gäller. Tre delar. Committa och pusha efter varje del när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/115-rapport.md`. Behövs en migration: provkör i en transaktion som rullas tillbaka och fråga Daniel, han kör pushen själv.

## Inventera först (kort, i rapporten)

1. `OfferRow` efter brief 113–114 och hur "Köp hos" och "Finns begagnad hos" ritas.
2. Vilken fraktdata som finns per erbjudande: bara text (`shipping`) eller även ett belopp (Awins `delivery_cost`)? Leveranstid?
3. Butikernas logotyper (`BrandLogo`, `RETAILER_LOGOS`, logotyper i Storage från inläsningen?).
4. Butiksbetyg och prishistorik i datan (troligen saknas båda).
5. Färgbytet i "Finns i N färger" (brief 114): hur övergången görs idag.

## Del 1: Raden

**Beslut (Daniel):** det primära är att gå till butiken. Hela raden köper; expanderingen är en egen liten knapp.

**Ihopfälld rad**, vänster till höger:
- **Expandera:** rund knapp 32 (träffyta 44), `surfaceRaised`, `chevron-down` 16 i `textSecondary`, som vrids 180° när raden är öppen. Det enda som fäller ut/ihop.
- **Butiken:** **logotypen på en platta** (`BrandLogo` `plate`, ljus platta i båda lägena så att mörka logotyper syns i mörkt läge; mät upp en egen platta-token om den nuvarande är mörk) för igenkänning. Saknas logotyp: namnet i text (`body` 500). Ingen rund avatar.
- **Under logotypen:** små signaler i samma läge på alla rader, neutralt (`caption`, `textSecondary`, ikoner 12): **butiksbetyg** `star` + värde, **hållbarhetsindex** `leaf` + värde eller "Ej redovisat". Saknas betyg: utelämnas. Etikett för **Begagnat/Demo** och skick ("Mycket bra skick") på samma rad när det gäller.
- **Höger:** priset (`body` 600, enligt "Inkl. frakt", del 2), under det **"Fri frakt · 1–2 dagar"** / "Frakt 49 kr" när data finns, annars lagret om det inte är I lager ("Slut i lager", "Få kvar" enligt brief 114). `link-external` 14 efter priset.
- **Tryck var som helst utom chevron-knappen = köp** (webbläsare i appen, `go`, som brief 113). Tryckfeedback på raden.
- **Pristrend** bara som text ("Lägre än vanligt") och bara när prishistorik bevisar det. Finns ingen historik: visas inte (inget att bygga nu, men lämna plats i layouten).
- **Långt tryck:** Följ/Sluta följa <butik>, Visa butikens sida (som 113).
- **Tillgänglighet:** raden är en knapp "Köp hos <butik>, <pris>"; chevron-knappen en egen knapp "Visa mer om <butik>", med `expanded`-läge.

**Utfälld del** (bara det som har data, inga tomma rader; inga upprepningar av det som syns i raden):
- **Leverans:** alternativen som rader (speditör, tid, pris), med `leaf` 14 vid alternativ som källan anger som fossilfria/klimatkompenserade. Finns bara en fritext: en rad.
- **Retur:** en rad (t.ex. "Fri retur inom 30 dagar").
- **Betalning:** en textrad ("Klarna, kort, Swish"), inga logotyper.
- **Hämta i butik:** när butiken har fysiska butiker med produkten (avstånd bara med platsbehörighet; inte nu).
- **Hållbarhet:** butikens index med "Så räknar vi", eller "Butiken har inte redovisat sin hållbarhet hos Kroona än."
- **Omdömen:** när butiksbetyg finns.
- **Visa butikens sida ›**.
- Sist knappen **"Till <butik>"** (Button primary, cta, följer innehållet).
- Det som saknar data idag (betalsätt, speditörer, retur, omdömen, pristrend, hämta i butik) syns inte; skriv i rapporten vad som visas med dagens data.
- **Inga färger** på ikoner eller länkar (ingen grön/orange, ingen blå). Länkar som navigeringsrader.

## Del 2: "Inkl. frakt" och sorteringen

- Ovanför listan "Köp hos": en rad med **"Sorterat på lägsta pris"** (`caption`, `textSecondary`) till vänster och en växel **"Inkl. frakt"** (`Toggle`) till höger. Växeln sparas lokalt och gäller alla produkter.
- **På:** priset i raden är pris + frakt, och listan sorteras på det; texten blir "Sorterat på lägsta pris inkl. frakt". Erbjudanden utan känt fraktbelopp visar varans pris med "+ frakt" och sorteras efter de kända. Fri frakt räknas som 0.
- **Av:** som idag.
- Gäller både nya och begagnade erbjudanden (begagnat grupperat per tjänst som idag).
- Detta synliggör att ordningen är neutral: ingen kan betala för att hamna överst.

## Del 3: Färgbytet

- Vid byte i "Finns i N färger" tonar nu skärmen ned mot bakgrunden och sedan upp. **Ändra till en korstoning:** den gamla och den nya produkten tonas samtidigt (den nya över den gamla), utan att passera bakgrundsfärgen. `motion.duration.base`; Minska rörelse: direkt byte.

## Verifiering

- tsc och Metro gröna.
- Weekday Black Studio Sneaker och en HomeRoom-produkt: tryck på raden köper; chevron fäller ut; logotyper syns i båda lägena; "Inkl. frakt" ändrar priser och ordning.
- Hasta Kuddfodral Ljuva: korstoning vid färgbyte.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/wireframes.md` §1, `docs/design.md` §8b, `docs/designsystem.md` (OfferRow).
- `docs/idebank.md`: speditörer med fossilfri markering, betalsätt, retur, butiksbetyg, pristrend, hämta i butik med avstånd, när data finns (portalen, prishistorik).
- `docs/spec-forslag.md`: lägg till under J att sorteringen visas öppet ("Sorterat på lägsta pris") och att pristrend bara visas när historik bevisar den.

## Gör inte

- Inga betalningslogotyper, inga färgade ikoner, ingen pil för pristrend.
