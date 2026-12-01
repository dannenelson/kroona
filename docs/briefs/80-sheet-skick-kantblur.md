# 80 – Mörkare sheets, skick i klartext och kantblur på Sökresultat och Dialog (Fas 0)

Efter Daniels test på enheten (2026-12-01). Tre delar. Committa per del när tsc och Metro är gröna. Dialogens övriga design (rubrik, inmatningsfält, skriver-indikator) är **inte** med här; den kommer i en egen brief.

## Inventera först (kort)

1. `sheetScrim` i `theme/colors.ts` och vad mer som använder den.
2. Var skick A–F visas: `FilterSheet` (`GRADES`), valda filter (pillar och Valda filter i sheeten) och om skicket visas någon annanstans (Produktdetalj, erbjudanderader).
3. Vilka skärmar som har `EdgeFade` topp och botten idag. Sökresultat (`app/results.tsx`) och Dialog (`app/dialog.tsx`) har det inte.

## Del 1: Mörkare sheets

- Läsbarheten i helskärms-sheets är inte bra nog i mörkt läge: skärmen under syns för mycket.
- `sheetScrim` mörkt: `rgba(8,9,11,0.72)` → **`rgba(8,9,11,0.88)`**. Ljust: `rgba(245,246,248,0.80)` → **`0.90`**. Blur oförändrad.
- Kontrollera Filter-sheeten, Skapa samling och "Så räknar vi" i båda lägena. Rapportera om något blev för tungt.

## Del 2: Skick i klartext

**Beslut (Daniel):** ingen förstår A–F. Visa Svensk Handels namn på skicket (skickgraderingsskalan för mode) i stället för bokstaven, överallt i UI:t:

| Data | Visas som |
|---|---|
| A | Nyskick |
| B | Mycket bra |
| C | Bra |
| D | Okej |
| E | Dåligt |
| F | (visas inte) |

- F betyder "Återvinning" i skalan och säljs inte till konsumenter. Ta bort F ur filtret och ur dummydatan (byt till E eller D).
- Rubriken i sheeten: "Skick" (för begagnat), värdena som pillar i ordningen ovan.
- Valda pillar i filterraden: "Mycket bra skick" (med ordet skick, så att pillen förstås ensam). Övriga: "Nyskick", "Bra skick", "Okej skick", "Dåligt skick".
- Bokstäverna ligger kvar i datan (`conditionGrade`). En mappning i en fil (t.ex. `lib/conditionGrade.ts`).
- Visas skicket på Produktdetalj eller i erbjudanderader: samma namn där.

## Del 3: Kantblur på Sökresultat och Dialog

- **Sökresultat** (vanlig sökning och "Förslag från dialogen"): samma `EdgeFade` topp som Kategorivy, så att innehållet skrollar bakom statusfältet och tillbaka-knappen på samma sätt.
- **Dialog:** `EdgeFade` topp och **botten**, eftersom inmatningsfältet ligger fast nederst. Botten som flikfältets kantblur (samma höjd och stopp), med inmatningsfältet ovanpå och tangentbordet hanterat. Meddelandena ska kunna skrollas fram fritt ovanför fältet (marginal i listan som motsvarar fältet + kantblurren).

## Verifiering

- tsc och Metro gröna efter varje del.
- Sheeten i båda lägena. Begagnat i Kläder: skick visas i klartext i sheeten och i raden.
- Sökresultat och Dialog: skrolla innehållet bakom toppen; i Dialog också bakom fältet nederst, med och utan tangentbord.
- Daniel testar på enheten.

## Dokument

- `docs/design.md` §2 (`sheetScrim`), §8h, §8l och §8n.
- `docs/designsystem.md` §26 (skick).
- `docs/wireframes.md` §10 (Skick).
- `docs/spec-forslag.md` G2: lägg till "Skick visas med Svensk Handels namn (Nyskick, Mycket bra, Bra, Okej, Dåligt). F (Återvinning) visas inte."

## Gör inte

- Ändra inte dialogens rubrik, inmatningsfält, knappar eller laddning (egen brief).
- Rör inte Hem eller Följer.
