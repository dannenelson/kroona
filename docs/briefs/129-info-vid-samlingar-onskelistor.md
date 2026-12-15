# Brief 129: infoknappen bredvid Samlingar | Önskelistor, och tydligare text

*Från Claude (UX-tråden), 2026-12-15. Rättar brief 127, punkt 6. Där stod fel placering, och det var Claudes miss.*

## 1. Placering
- Flytta infoknappen (`info`) från flikarna Mina listor | Följer till **precis höger om segmentet Samlingar | Önskelistor** i verktygsraden, alltså samma rad som segmentet.
- Vyväljaren (rader | kort) står kvar längst till höger.
- Tryckytan är 44, och ikonen följer samma vertikala centrering som segmentet.
- Knappen syns bara i Mina listor, eftersom segmentet bara finns där.

## 2. Text i sheeten (ersätter texten från brief 127)
Rubrik: **Samlingar och önskelistor**

**Samling**
För att samla produkter kring en idé, ett rum eller en stil. Håll den privat eller gör den publik, så kan andra hitta och följa den. Bra för inspiration och för att jämföra alternativ innan du bestämmer dig.

**Önskelista**
För saker du själv önskar dig, till exempel inför en födelsedag, jul eller ett bröllop. Listan är privat, men du kan dela den med vänner och familj. De kan reservera det de tänker köpa utan att du ser vad, så överraskningen finns kvar.

*(Daniel 2026-12-15: texten beskriver delning och reservation innan de är byggda; avsiktligt, funktionen prioriteras upp, se spec-forslag.md K.)*

**Så sparar du**
Tryck på bokmärket för att spara en produkt i Sparade produkter. Håll inne bokmärket eller välj Spara i … för att lägga den i en samling eller önskelista.

- Underrubrikerna sätts i `headline` och brödtexten i `body` `textSecondary`. Avstånden följer de andra sheetarna.
- Kontrollera att "Håll inne bokmärket" stämmer, alltså att ett långt tryck på bokmärket öppnar Spara i … både på Produktdetalj och på kortens runda knapp. Stämmer det inte: skriv det i rapporten och ändra inte texten själv.

## Docs
Uppdatera wireframes.md (Sparat) och design.md §8n, där verktygsraden beskrivs.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.

Rapport: `docs/briefs/129-rapport.md`.
