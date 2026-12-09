# 119 – Kompakt butikskort, ingen platta i ljust läge

Efter Daniels test av brief 117–118 (2026-12-08). **Designen är godkänd av Daniel 2026-12-09** i canvasen https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo, artboard **"Kompakt – ljust"** och **"Kompakt – mörkt"**. Följ dem. Den utfällda delen (brief 117) och logotypreglerna (brief 118) är oförändrade utöver det som står här. Committa och pusha när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/119-rapport.md`.

## Ändringar i det ihopfällda kortet

- **Lägre kort:** padding 12 upptill och nedtill (16 till höger, 12 till vänster om chevron), 6 mellan logotyp och signalraden.
- **Höger kolumn är en tät grupp**, vertikalt centrerad i kortet: priset och direkt under (2 px) **all extra information på en rad, högerställd, med " · " emellan**, i ordningen lager (brief 116) · begagnat · skick · auktion · frakt. Exempel: "Begagnat · Nyskick", "Få kvar · Fri frakt", "Slut i lager · + frakt". Kolumnen följer inte längre raderna till vänster.
- **Under logotypen:** bara butiksbetyg och hållbarhetsindex, med " · " emellan. Begagnat, skick och Demo flyttar till höger kolumn.
- **Ingen ikon för extern länk** efter priset (Daniel 2026-12-09): kortet öppnar butiken i appen, och mönstret är känt från prisjämförelser. Tillgänglighetsetiketten "Köp hos <butik>, <pris>" ligger kvar.
- **Ryms inte informationsraden:** lagret behålls, resten kortas med ellipsis (inte radbrytning).

## Logotypen

- **Ljust läge: ingen platta.** Logotypen ligger direkt på kortet (höjd ca 28, samma optiska yta som brief 118).
- **Mörkt läge: en tät ljus platta**, 32 hög, 6 px luft upptill och nedtill (enligt brief 118, men tätare).
- Namn i text utan logotyp: samma regler som brief 118, i ljust läge utan platta.

## Verifiering

- tsc och Metro gröna.
- Woven Leather Tote, Double-breasted Blazer och Brass Pendant Set i båda lägena: korten som i canvasen, informationen högerställd under priset, ingen extern ikon.
- Daniel testar på enheten.

## Dokument

- `docs/design.md` §8b, `docs/designsystem.md` (OfferCard, §18 logotyper), `docs/wireframes.md` §1.
