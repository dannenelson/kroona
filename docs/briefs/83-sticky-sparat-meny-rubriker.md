# 83 – Samlingar/Önskelistor i Sparat, fastnad kontextmeny och rubrikernas läge (Fas 0)

Efter Daniels test på enheten (2026-12-01). Fyra delar. Committa och pusha efter varje del när tsc och Metro är gröna.

## Inventera först (kort)

1. Hur toppen är byggd på Arkiv, Idéer, Notiser, Inställningar och Profil efter brief 82 (rubriken skrollar med), och på skärmarna med fast topp (Produkt-, Samlings-, Partnerdetalj).
2. Sparat → Mina samlingar: verktygsraden ("N samlingar" + vyväljaren), sektionerna Samlingar och Önskelistor.
3. Kontextmenyn vid långt tryck (`hooks/useLongPressMenu`, lagret i `app/_layout`): vad som kan öppna två menyer samtidigt, och vad som stänger menyn vid navigering eller flikbyte.
4. Rubrikerna på flikarna Följer, Hitta och Sparat och på `ScreenHeader`-skärmarna: höjd, avstånd från safe area och vad som ligger på raden (knapp, vyväljare). Mät den faktiska y-positionen för rubriktexten på varje skärm och rapportera.

## Del 1: Toppen på Arkiv, Idéer, Notiser, Inställningar och Profil

**Ingen ändring av beteendet (Daniel):** rubriken skrollar med innehållet in under kantblurren, som brief 82 byggde det, och tillbaka-knappen ligger fast som på Kategorivy. Rubriken ska **inte** vara fast (sticky). Det Daniel saknade var att rubrikerna ligger på samma plats på alla sidor, och det löses i del 4. Hoppa över del 1 om inventeringen visar att inget behöver göras, och skriv det i rapporten.

## Del 2: Samlingar och Önskelistor i Sparat

Med många samlingar måste man skrolla långt för att hitta önskelistorna. **Väljare i stället för två sektioner:**
- Ordning i Mina samlingar: raden **Sparade produkter** överst (som idag), avdelare, sedan verktygsraden och listan.
- **Verktygsraden:** vänster `SegmentedIcons` med textsegmenten **Samlingar | Önskelistor** (samma komponent som typvalet i Skapa samling, brief 75), höger vyväljaren rader/kort. Texten "N samlingar" utgår (antalet syns i listan). Valet hålls under sessionen.
- Inga rubriker "Samlingar" / "Önskelistor" över listan längre, segmentet räcker.
- **Önskelistor utan innehåll:** tomläge "Inga önskelistor än" (`body`, `textSecondary`) och knappen "Skapa önskelista" (secondary), som öppnar Skapa med Önskelista förvald. Samma mönster för Samlingar utan innehåll ("Skapa samling").
- "+" i headern öppnar Skapa med den typ som är vald i segmentet förvald.
- Segmentet visas alltid, även utan önskelistor, så att funktionen syns.
- Följer-fliken och "Spara i …" är oförändrade.

## Del 3: Kontextmenyn kan fastna

**Bugg (skärmdump från Daniel):** ibland triggas något annat samtidigt med ett långt tryck på ett produktkort, och man hamnar med en förhandsvisning och kontextmeny som inte går att få bort (här: ett produktkort ovanpå Sparat, med menyn Spara · Spara i … · Dela · Visa liknande).
- Hitta orsaken (troligen ett långt tryck som fortsätter efter navigering eller flikbyte, eller två menyer som öppnas samtidigt) och rapportera den.
- Oavsett orsak: bara **en** meny åt gången; tryck utanför, Androids bakåt och flikbyte stänger alltid menyn; menyn stängs om skärmen den öppnades från lämnas. Ingen förhandsvisning får ligga kvar utan meny.

## Del 4: Rubrikerna på samma plats

**Beslut (Daniel):** rubriker av samma storlek ska ligga på exakt samma plats och ha samma höjd, oavsett vad som ligger på raden.
- **Flikarna Följer, Hitta och Sparat:** rubriken (`title1`) på samma y-position och raden lika hög på alla tre, även när raden har en knapp ("+" i Sparat) eller vyväljaren (Följer). Raden har en fast höjd (minst knappens 44) och innehållet centreras i den.
- **`ScreenHeader`-skärmarna** (Kategorivy, Alla kategorier, Alla områden, Områdesdetalj, Idéer, Arkiv, Notiser m.fl.): samma sak sinsemellan.
- **Hem undantas:** hälsningen har egen plats under toppraden och följer inte de andra rubrikerna.
- **Hem-toppen:** avatar 40 → **44** och notisikon 24 → **28** (samma som flikfältets ikoner). Träffytor oförändrade (44). Logotypen oförändrad.
- Lägg höjderna som tokens; inga lokala siffror.

## Verifiering

- tsc och Metro gröna efter varje del.
- Del 1: rubriken skrollar med, tillbaka står still, kanten är mjuk.
- Del 2: växla Samlingar/Önskelistor, tomlägen, "+" med rätt typ förvald.
- Del 3: långt tryck och byt flik eller skärm samtidigt, upprepa; inget fastnar.
- Del 4: skärmdumpar av Följer, Hitta och Sparat (och två ScreenHeader-skärmar) där rubriken ligger på samma pixelrad. Rapportera y-positionerna före och efter.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/design.md` §8i (Sparat), §8k (Hem-toppen), §8m och §8l (rubrikrad).
- `docs/designsystem.md` §13 och §15 (Sparat), §20 (`ScreenHeader`).
- `docs/wireframes.md` §5, §7, §8 och §10 där det berörs.

## Gör inte

- Ändra inte innehållet på Hem utöver avatar och notisikon.
- Ingen delning av önskelistor (Fas 1+).
