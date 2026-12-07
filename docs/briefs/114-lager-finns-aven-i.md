# 114 – Lager i erbjudanderaden och "Finns även i" (designpunkt 4b)

Uppföljning av brief 113 och sista delen av designpunkt 4 i `docs/plan.md`. Committa och pusha efter varje del när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/114-rapport.md`.

## Del 1: Lager i den ihopfällda raden, och högerkanten

**Beslut (Daniel, 2026-12-07):** lagret ska synas utan att man fäller ut raden när det betyder något, men **Kroona använder aldrig knapphet som inte är sann.**
- I detaljraden under butikens namn (ihopfälld rad): **"Slut i lager"** när erbjudandet är slut, och **"Få kvar"** bara när butikens egen data säger det (status `few_left` från källan, eller ett uttryckligt lagerantal från källan under en gräns som står som konstant, t.ex. 3). Annars står inget om lager i den ihopfällda raden.
- **Får aldrig härledas eller hittas på:** inget "Få kvar" utan att källan anger det. Saknas lageruppgift: inget alls. Inventera hur `few_left` sätts idag (inläsningen, testdatan) och rapportera; ta bort varje väg som sätter det utan stöd i källan.
- "I lager" står bara i den utfällda delen (som nu).
- Ingen färg på lagertexten (`textSecondary`, samma som övrig detaljtext).
- **Högerkanten:** faktaraderna i den utfällda delen ska linjera med prisets högerkant (rapport 113: 4 pt innanför). Rätta med tokens.
- Skriv principen i `docs/design.md` §0: "Ingen konstgjord knapphet eller brådska. Lager och rabatter visas bara som källan anger dem." och i `docs/spec-forslag.md` (lägg till som J, ej infört).

## Del 2: "Finns även i" på Produktdetalj

**Beslut (Daniel, 2026-12-07):**
- **Placering:** direkt under pris och betyg, före Hållbarhet.
- **Utformning:** rubrikrad "Finns i N färger" (`label`, `textSecondary`), under den en rad med **runda miniatyrer** (44, produktens tumnagel, 1 px `imageEdge`) av modellens färger, **den aktuella först** och markerad (2 px ring i `textPrimary` med 2 px luft). Raden skrollar i sidled om den inte ryms, `spacing.sm` mellan. Tillgänglighetsetikett: färgnamnet från datan ("Svart, vald").
- **Tryck på en annan miniatyr** byter till den produkten **på samma plats i hierarkin** (ersätter skärmen, läggs inte ovanpå), så att tillbaka går dit man kom ifrån. Lätt haptik (`selection`). Ingen zoomövergång; innehållet tonas över (`motion.duration.base`; Minska rörelse: direkt).
- **Visas bara när modellen har minst två synliga produkter** (med aktivt erbjudande). Modeller från brief 99 (`fas05-datamodell.md`).
- Använd bilder, inte färgprover: färgnamnen i butikernas filer är oregelbundna.

## Verifiering

- tsc och Metro gröna; kontroll att `few_left` bara kommer från källan.
- Weekday Black Studio Sneaker (14 erbjudanden): lagertexter i ihopfällt läge stämmer med datan; utfällda rader linjerar med priset.
- En produkt i en modell med flera färger: raden visas, den aktuella är markerad, byte ersätter skärmen och tillbaka går rätt. En produkt utan modell: ingen rad.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/plan.md`: designpunkt 4 klar.
- `docs/wireframes.md` §1, `docs/design.md` §0 och §8b, `docs/designsystem.md` (OfferRow, "Finns även i").

## Gör inte

- Inga andra ändringar på Produktdetalj.
