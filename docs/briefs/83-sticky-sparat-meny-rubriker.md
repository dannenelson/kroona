# 83 – Fast topp under flikarna, Samlingar/Önskelistor i Sparat, fastnad kontextmeny och rubrikernas läge (Fas 0)

Efter Daniels test på enheten (2026-12-01). Fyra delar. Committa och pusha efter varje del när tsc och Metro är gröna.

## Inventera först (kort)

1. Hur toppen är byggd på Arkiv, Idéer, Notiser, Inställningar och Profil efter brief 82 (rubriken skrollar med), och på skärmarna med fast topp (Produkt-, Samlings-, Partnerdetalj).
2. Sparat → Mina samlingar: verktygsraden ("N samlingar" + vyväljaren), sektionerna Samlingar och Önskelistor.
3. Kontextmenyn vid långt tryck (`hooks/useLongPressMenu`, lagret i `app/_layout`): vad som kan öppna två menyer samtidigt, och vad som stänger menyn vid navigering eller flikbyte.
4. Rubrikerna på flikarna Följer, Hitta och Sparat och på `ScreenHeader`-skärmarna: höjd, avstånd från safe area och vad som ligger på raden (knapp, vyväljare). Mät den faktiska y-positionen för rubriktexten på varje skärm och rapportera.

## Del 1: Fast tillbaka och rubrik på skärmar under flikarna

**Beslut (Daniel, slutligt):** skärmar längre ned i hierarkin har **fast (sticky) tillbaka-knapp och rubrik**, som Produkt- och Samlingsdetalj. Innehållet skrollar in bakom kantblurren under den fasta toppen (ingen hård kant, `design.md` §0).
- Gäller alla `ScreenHeader`-skärmar och motsvarande: Idéer, Arkiv, Alla kategorier, Kategorivy, Alla områden, Områdesdetalj, Notiser, Inställningar och Profil. Arkivets pillar ligger fast under rubriken. På Kategorivy ligger "Fråga AI" kvar på rubrikraden.
- Sökresultat: tillbaka och sökfältet (eller rubriken "Förslag från dialogen") ligger fast på samma sätt.
- Det ersätter brief 82, där rubriken skrollade med.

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

## Del 4: Flikarnas rubriker på samma plats

**Beslut (Daniel):** sidrubrikerna på flikarna **Följer, Hitta och Sparat** ska ligga på exakt samma y-position och ha samma höjd, så att inget hoppar när man byter flik, oavsett vad som ligger på raden ("+" i Sparat, vyväljaren i Följer). Raden har en fast höjd (minst knappens 44) och innehållet centreras i den.
- **Hem:** toppraden (avatar, logotyp, notis) ligger på samma höjd som de andra flikarnas rubrikrad, så att byte till och från Hem inte heller hoppar. Hälsningen under den har sin egen plats och följer inte de andra rubrikerna.
- **Hem-toppen:** avatar 40 → **44** och notisikon 24 → **28** (samma som flikfältets ikoner). Träffytor oförändrade (44). Logotypen oförändrad.
- Skärmarna under flikarna (del 1) ska också ha sina rubriker på samma plats sinsemellan.
- Lägg höjderna som tokens; inga lokala siffror.

## Verifiering

- tsc och Metro gröna efter varje del.
- Del 1: skrolla på skärmarna i del 1, tillbaka och rubrik står still, kanten är mjuk.
- Del 2: växla Samlingar/Önskelistor, tomlägen, "+" med rätt typ förvald.
- Del 3: långt tryck och byt flik eller skärm samtidigt, upprepa; inget fastnar.
- Del 4: skärmdumpar av Hem, Följer, Hitta och Sparat (och två skärmar från del 1) där rubriken ligger på samma pixelrad. Rapportera y-positionerna före och efter.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/design.md` §0 (fast topp under flikarna), §8i (Sparat), §8k (Hem-toppen), §8m och §8l (rubrikrad).
- `docs/designsystem.md` §13 och §15 (Sparat), §20 (`ScreenHeader`).
- `docs/wireframes.md` §5, §7, §8 och §10 där det berörs.

## Gör inte

- Ändra inte innehållet på Hem utöver avatar och notisikon.
- Ingen delning av önskelistor (Fas 1+).
