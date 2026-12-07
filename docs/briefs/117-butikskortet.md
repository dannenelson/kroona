# 117 – Butikskortet enligt designen, Säljs hos på Filippa K och färgraden

Ersätter radens utseende från brief 115–116 (logiken för lager, sortering och "Inkl. frakt" står kvar). **Designen är godkänd av Daniel 2026-12-07** i canvasen "Kroona – butiksraden på Produktdetalj": https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo (artboard "Köp hos – ihopfällt" och "Utfällt B – lista med ikoner"; variant A används inte). Följ den; mått som inte står där tas från tokens. Tre delar. Committa och pusha efter varje del när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/117-rapport.md`. Behövs en migration: provkör i en transaktion som rullas tillbaka och fråga Daniel, han kör pushen själv.

## Del 1: Butikskortet

**Kort, inte grupperad lista:** varje erbjudande är ett eget kort (`surface`, `radius.card`, **ingen kant**, padding 16 runt om), 8 mellan korten. Gäller "Köp hos" och "Finns begagnad hos".

**Ihopfällt kort**, två rader som linjerar:
- **Rad 1, centrerad i höjd:** chevron-knappen (32, träffyta 44, `surfaceRaised`, `chevron-down` 16) · **logotypen på en platta 112 × 40**, radie 10 · priset till höger (`body` 17/600, "kr" mindre) med `link-external` 14.
- **Rad 2:** under logotypen **butiksbetyg** (`star` 12 + värde) och **hållbarhetsindex** (`leaf` 12 + värde eller "Ej redovisat"), sedan ev. Begagnat/skick/Demo; under priset, högerställt, frakt/lager enligt brief 116. `caption`, `textSecondary`, samma baslinje vänster och höger.
- **Plattan:** ljus i **båda** lägena (nära vit, som i canvasen; en egen token, inte `textPrimary`, som blir mörk i ljust läge). I ljust läge får plattan en hårlinje (`border`) om den annars smälter in i kortet. Logotypen i **mörk variant**. Butiker med bara vit logotyp: behåll den mörka plattan tills vidare (plan.md: logotypvarianter i portalen). Saknas logotyp: namnet i text på plattan (`label` 600, versaler som i canvasen).
- **Tryck på kortet (utom chevron) = köp** som idag. Långt tryck som idag.

**Utfällt kort:**
- Under en hårlinje: **en lista med ikon och text**, ikonerna i en egen kolumn (20 px), all text börjar på samma linje, `body` 14/20, `spacing.md` mellan raderna. Ordning, bara det som har data: **leverans** (frakt och tid) · **lager** · **retur** · **betalning** (en textrad) · **butiksbetyg** ("Butiksbetyg 4,6 av 5 (1 240 omdömen)") · **hållbarhet** (index med "Så räknar vi", eller "Hållbarhet ej redovisat. Butiken har inte redovisat sin hållbarhet hos Kroona än." i samma textstil som övriga rader).
- Sist, under en hårlinje, navigeringsraden **"<Butik> i Kroona ›"** till butikens sida. **Ingen knapp till butiken** i den utfällda delen (tas bort).
- Inga rubriker, inget indrag: listan börjar vid kortets vänsterkant (padding 16).

**Butiksbetyg (demo):** lägg `rating` (0–5, en decimal) och `review_count` på butiken/organisationen, märkta DUMMYDATA, för alla butiker och tjänster med erbjudanden. Byts mot riktig källa i Fas 1 (`spec-forslag.md` B2).

**"Inkl. frakt"** blir en **pill** (Pill `filter`, vald = inverterad) till höger om "Sorterat på lägsta pris" i stället för växeln, som i canvasen.

## Del 2: Säljs hos på Filippa K

Daniel ser ingen Säljs hos på Filippa K i appen, fast rapport 112 säger Återbruket och Budrummet. Ta reda på varför (öppnas sidan från en annan väg, filtreras erbjudandena, är det begagnat som inte räknas?) och rätta. Rapportera orsaken.

## Del 3: Färgraden ("Finns i N färger")

- **Fast ordning:** färgerna står i samma ordning oavsett vilken som visas (modellens ordning, t.ex. efter färgnamn eller importordning, stabil). Den aktuella markeras där den står, flyttas inte först. Raden skrollar så att den aktuella syns.
- **Blinket:** ibland syns en vit bakgrund vid bytet. Ta bort det (t.ex. bilden förladdas innan bytet, eller skärmbilden från korstoningen ligger kvar tills den nya bilden har ritats). Rapportera orsaken.

## Verifiering

- tsc och Metro gröna.
- Oak Coffee Table och Weekday Black Studio Sneaker: korten som i canvasen i båda lägena; chevron, logotyp och pris på en rad; utfällt utan knapp; "Inkl. frakt"-pillen.
- Filippa K: Säljs hos syns.
- Hasta Kuddfodral Ljuva: samma ordning på färgerna på alla fyra; inget vitt blink.
- Daniel testar på enheten.

## Dokument

- `docs/design.md` §8b, `docs/designsystem.md` (OfferCard), `docs/wireframes.md` §1: kortet enligt canvasen, med länk till den.
