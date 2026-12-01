# 82 – Dialogens skroll och kantblur överallt (Fas 0)

Efter Daniels test på enheten (2026-12-01). Två delar. Committa och pusha efter varje del när tsc och Metro är gröna.

## Inventera först (kort)

1. `app/dialog.tsx`: hur listan skrollar när en fråga skickas och när svaret kommer (`scrollToEnd`?), och hur tangentbordet hanteras.
2. Vilka skärmar som har en hård kant överst i stället för `EdgeFade` (toning + blur). Kända: **Idéer** (`app/ideas.tsx`) och **Arkiv** (`app/archive.tsx`, "Tidigare" → Visa fler). Gå igenom **alla** skärmar, även Profil, Notiser, Inställningar, Alla kategorier, Alla områden, sökläget och flikarna, och lista vad du hittar.

## Del 1: Dialogens skroll och tangentbord

**Skrollposition (Daniel, mönstret från ChatGPT och Claude-appen):** när man skickat en fråga skrollar listan så att **den nyss skickade frågan ligger överst**, direkt under toppen (under kantblurren). Svaret växer fram under den. Listan skrollar **inte** med när svaret kommer, så att man kan läsa i lugn och ro och skrolla själv.
- För att frågan ska kunna hamna överst även när svaret är kort behöver listans innehåll minst vara skärmhöjden under frågan (en luft i botten som krymper när svaret växer, eller motsvarande). Ingen synlig tom yta när man skrollar upp i en lång dialog.
- Öppnar man en sparad dialog: visa den senaste frågan överst på samma sätt.

**Tangentbordet stängs när man skickar.** Det tar runt 35 % av höjden, och svaret får plats bättre utan det. Fältet ligger kvar nederst; tryck i det öppnar tangentbordet igen.

**Mindre punkter i skriver-indikatorn:** punkter 6 (i stället för 8), 3 mellan, hopp 3 px. Bubblans höjd oförändrad (en textrad).

## Del 2: Ingen hård kant överst, någonstans

**Regel (Daniel):** ingen skärm har en hård kant överst. Alla har toning och blur (`EdgeFade` topp) som Kategorivy och Produktdetalj. Tillbaka-knappen och rubriken ligger fast (sticky) ovanpå, och innehållet skrollar in bakom kantblurren.
- Laga Idéer och Arkiv, och alla andra skärmar som inventeringen hittar.
- Skärmar där rubriken idag skrollar med (Kategorivy, Sökresultat) får vara som de är, så länge kanten är mjuk. Skärmar med fast topp får `EdgeFade` bakom den fasta toppen i stället för en yta med kant.
- Pillar som ligger fast under rubriken (t.ex. Arkivets Alla / Dialoger / Sökningar) ligger också ovanpå kantblurren; kantblurren täcker hela den fasta toppen.
- Skriv regeln i `docs/design.md` §0 (Kanter) så att den gäller framöver.

## Verifiering

- tsc och Metro gröna efter varje del.
- Dialog: skicka en fråga med kort svar och en med långt svar; frågan hamnar överst båda gångerna och listan står still medan svaret kommer. Tangentbordet stängs.
- Idéer, Arkiv och övriga skärmar från inventeringen: skrolla, ingen hård kant syns.
- Daniel testar på enheten i ljust och mörkt läge.
- Ta bort testdialoger ur arkivet, eller lista dem i rapporten.

## Dokument

- `docs/design.md` §0 (Kanter: regeln), §8l (dialogens skroll, tangentbord, punkternas storlek).
- `docs/wireframes.md` §7 (Dialog).

## Gör inte

- Ändra inte dialogens utseende i övrigt.
- Rör inte Hem eller Följer utöver kantblurren om de har en hård kant.
