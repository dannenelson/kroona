# Brief 127: Sparat och Följer, spara i en samling, Hitta fler, Visa alla, ⋯ och info

*Från Claude (UX-tråden), 2026-12-15. Beslut: Daniel, 2026-12-15. Delade önskelistor ingår inte (eget spår, Fas 1+).*

## 1. Spara i en samling (som Instagram)
- I sheeten "Spara i …" gör ett tryck på en samling eller önskelista följande:
  - produkten sparas där,
  - sheeten stängs,
  - en snackbar visas: "Sparad i **<namn>**" med åtgärden **Ändra**.
- **Ändra** öppnar samma sheet i flerval, med dagens beteende: val-cirklarna växlar och flera kan väljas.
- Ligger produkten redan i en eller flera listor när sheeten öppnas, öppnas den direkt i flerval.
- Bokmärket (Sparade produkter) ändras inte.
- Uppdatera wireframes.md (sheeten, punkt 3 under Sparat) och designsystem.md (SaveSheet).

## 2. Hitta fler produkter (egen samling och önskelista)
- En pill **"Hitta fler"** (ikon `find`, `size="filter"`) i hero-raden på egna samlingar och önskelistor. Den har samma mönster som Fråga AI på Kategorivyn.
- Pillen leder till en ny listvy, **"Mer som <namn>"**:
  - Produkter i samma kategorier och från samma varumärken som samlingen, utom de som redan ligger i den.
  - Använd listmotorn och samma lista, filter och sortering som de andra produktlistorna.
  - Sticky tillbaka och rubrik enligt ScreenTop.
- Är samlingen tom visas inte pillen. Tomläget har redan en väg till att hitta produkter.
- Lägg till skärmen i ia-karta.md och wireframes.md.

## 3. Följer: tre per typ och Visa alla
- Varje sektion under Följer visar de **tre senast följda**, i ordningen Varumärken, Butiker (se 5), Personer, Områden och Samlingar.
- Under raderna: **"Visa alla (N)"** när N > 3. Den leder till en ny listvy per typ:
  - samma rader,
  - sorterad på senast följd,
  - sticky tillbaka och rubrik med typnamnet.
- Ingen expandering på plats längre.

## 4. ⋯ på det man följer
- Alla rader under Följer, och i Visa alla, får mer-knappen (more-horizontal) med förankrad meny, som raderna för samlingar:
  - **Sluta följa <namn>**, med samma snackbar som i dag,
  - **Dela**, som är platshållare precis som för samlingar.
- Långt tryck på raden öppnar samma meny.

## 5. Butiker man följer syns inte under Följer (bugg)
- Hitta orsaken och skriv den i rapporten.
- Butiker får en **egen sektion "Butiker"**, skild från Varumärken. Kroona skiljer på märket och den som säljer.
- En organisation som både är märke och butik visas en gång, under den typ den följdes som.

## 6. Info-knapp i Sparat
- En ikonknapp `info` till höger om flikarna (Mina listor | Följer), på samma linje som flikarna och med 44 i tryckyta.
- Den öppnar ett litet sheet med samma stil som de andra sheetarna och rubriken **"Samlingar och önskelistor"**:
  - **Samling:** Samla och visa upp. Kan vara publik, och andra kan följa den.
  - **Önskelista:** Saker du önskar dig. Alltid privat.
- Lova inget om delning.

## Inte
- Ingen delning av önskelistor, ingen reservation och ingen webbsida.
- Ändra inte stilen på befintliga rader eller pillar.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- I rapporten:
  - orsaken till punkt 5,
  - hur "Mer som" väljer produkter,
  - en testlista för Daniel.

Rapport: `docs/briefs/127-rapport.md`.
