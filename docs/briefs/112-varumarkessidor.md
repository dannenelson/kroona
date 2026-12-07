# 112 – Sidor för varumärken utan ägare (designpunkt 3)

Designpunkt 3 i `docs/plan.md`. De 224 varumärkena från HomeRoom saknar sida, och märket på Produktdetalj är bara text. **Beslut (Daniel, 2026-12-07):** alla varumärken får en sida. Den ska vara **transparent med att varumärket inte (än) har redovisat**, utan att skämma ut det, så att varumärken har ett tydligt skäl att göra anspråk på sin profil och fylla i sin hållbarhetsinformation (portalen, Fas 1). Skillnaden mellan en tom och en ifylld profil är själva incitamentet. Committa och pusha när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/112-rapport.md`.

Behövs en migration: provkör den i en transaktion som rullas tillbaka och fråga sedan Daniel; han kör pushen själv (`! npx supabase db push --remote --yes`).

## Inventera först (kort, i rapporten)

1. Hur varumärken ligger i datan (`fas05-datamodell.md`: Varumärke, ägd/oägd, koppling till organisation) och hur Partnerdetalj idag hittar sin data (route, id, `Retailer`).
2. Var märket på Produktdetalj blir tryckbart idag (`getRetailerForBrand`) och varför oägda märken inte blir det.
3. Hur följningar av varumärken lagras (alla varumärken ska gå att följa, `spec-forslag.md` E2).

## Sidan för ett varumärke utan ägare

Samma uppbyggnad och komponenter som Partnerdetalj (`ProfileHero`, sektionerna, filterraden), med samma hierarkirörelse:
- **Hero:** bild från varumärkets första produkt i Rekommenderat-ordning (stabil); rund initialavatar i stället för logotyp; namnet; områdesraden härledd ur produkterna (som idag, t.ex. "Mattor · Textil"); **Följ** och antal följare (dummy, som andra).
- **⋯-meny:** Följ/Sluta följa, Dela (platshållare), som företagsprofilen.
- **Hållbarhet** (rubriken med löv, alltid): Hållbarhetsindex **"Ej redovisat"** med den neutrala raden **"Varumärket har inte redovisat sin hållbarhet hos Kroona än."** Samma ton och stil som "Ej redovisat" idag (`designsystem.md` §25): ingen färg, ingen varning, inte tryckbar. Ordet "än" är medvetet: det säger att det går att ändra.
- **Säljs hos:** butikerna som säljer varumärkets produkter (namn, tryckbara till butikens sida om den finns).
- **Produkter:** rubriken "Produkter", filterraden, resultatraden och listan, som Partnerdetalj (Varumärke visas inte som filter).
- **Ingen "Om varumärket"** och ingen tom ruta för text, logotyp, certifikat eller initiativ. Det som saknas syns som frånvaro, utom Hållbarhet som alltid visas.

Ett varumärke **med ägare** och ifylld profil visar som idag allt det har fyllt i (logotyp, Om, hållbarhet, certifikat, initiativ, samlingar). Samma komponent, så att skillnaden syns tydligt.

**Märket blir tryckbart** på Produktdetalj för alla produkter och öppnar varumärkets sida (som idag: ingen visuell skillnad, tryckyta textens bredd plus hitSlop). På produktkorten är märket fortsatt inte tryckbart.

**Följ** fungerar för alla varumärken och syns i Sparat → Följer → Varumärken.

## Verifiering

- tsc och Metro gröna; kontroller att varje varumärke med minst en synlig produkt har en sida.
- Öppna tre HomeRoom-varumärken från Produktdetalj: hero, Hållbarhet med raden, Säljs hos, produkter med filter; följ och se dem i Sparat.
- Ett varumärke med ägare i testdatan ser ut som förut.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/plan.md`: bocka designpunkt 3.
- `docs/wireframes.md` §3 (Partnerdetalj: varumärke utan ägare), `docs/designsystem.md` §25 (texten "… hos Kroona än"), `docs/spec-forslag.md`: lägg till i B1 att oägda varumärken visar "inte redovisat … än", som incitament att göra anspråk på profilen (Daniel 2026-12-07).

## Gör inte

- Ingen knapp eller text som uppmanar varumärket att göra anspråk i appen (det sker i portalen, Fas 1).
- Rör inte designpunkt 4.
