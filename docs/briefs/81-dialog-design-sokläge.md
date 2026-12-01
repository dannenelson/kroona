# 81 – Dialogens design och sökläget (Fas 0)

Efter Daniels test på enheten (2026-12-01). Tre delar. Committa och pusha efter varje del när tsc och Metro är gröna.

## Inventera först (kort)

1. `app/dialog.tsx`: toppen (tillbaka och avgränsningspillen), listan, bubblorna (`maxWidth`), laddningen (`ActivityIndicator`), inmatningsraden (`TextInput`, placeholder "Skriv eller prata", skicka-knappen) och hur svarstexten ritas (markdown syns som rå text, t.ex. `**Vardag och stad**`).
2. `components/AskBar.tsx`: mått och ikoner (fältet på Hem och Hitta), så att dialogens fält kan dela stil.
3. `app/search.tsx` (sökläget): ikonen i det aktiva fältet och ordningen på raderna "Sök efter …" och "Fråga om …".

## Del 1: Sökläget

- **Ikon:** det aktiva fältet i sökläget visar `find` (som fältet på Hem och Hitta), inte `search`. Samma storlek och färg som i `AskBar`.
- **Ordning (Daniel):** "Fråga om ”ord”" står **först**, "Sök efter ”ord”" under. Dialogen är det primära och nya sättet att utforska utbudet. Texterna är oförändrade.
- Enter på tangentbordet gör fortfarande en vanlig sökning (rapportera om det beter sig annorlunda idag).

## Del 2: Dialogens topp och inmatningsfält

**Rubrik:** toppen har tillbaka till vänster och en centrerad titel **"Fråga AI"** (`headline`), samma ord som pillen i Kategorivy. Är dialogen avgränsad visas avgränsningen som undertext under titeln (`caption`, `textSecondary`, t.ex. "Möbler") i stället för dagens pill. Utan avgränsning: bara titeln. Toppen ligger fast och listan skrollar bakom kantblurren (brief 80).

**Inmatningsfältet** delar stil med `AskBar`:
- 56 högt, pill (`radius.full`), `surfaceRaised`, `body`, placeholder **"Ställ en fråga"** i `textSecondary`.
- Knapparna ligger **inne i fältet**, till höger, så att allt har samma höjd:
  - **Tomt fält:** `microphone` 24 i `textSecondary`, avstängd (opacitet `disabledOpacity` 0,35, inte tryckbar, `accessibilityState.disabled`). Röst är Fas 1+.
  - **Text i fältet:** mikrofonen byts mot en rund skicka-knapp 40 (inverterad: `textPrimary` som yta, `send` 20 i `bg`), med kort tonad övergång (`motion.duration.fast`). Minska rörelse: direkt byte.
  - Medan AI:n svarar: skicka-knappen inaktiv (0,35).
- Fältet växer med texten upp till fyra rader och skrollar sedan inuti. Pillformen följer (radien kläms till halva höjden vid en rad, annars `radius.bubble` 20).
- Marginal till kanterna som skärmmarginalen (16), fältet ligger ovanför kantblurren nederst, tangentbordet hanteras som idag.

## Del 3: Bubblor, skriver-indikator och markdown

- **Bubblor:** både dina och AI:ns bubblor är högst **82 %** av bredden. AI:ns bubbla följer sitt innehåll (inte full bredd). Produktkorten ligger under bubblan i full bredd, som idag.
- **Skriver-indikator (Daniel, iMessage-mönstret):** när en fråga skickats visas en liten AI-bubbla med **tre punkter som hoppar** i stället för `ActivityIndicator`. Bubblan är bara så bred som punkterna (punkter 8, `textSecondary`, 4 mellan, bubblans padding som vanligt). Animation med Reanimated på UI-tråden: varje punkt hoppar upp och ned i tur och ordning (cykel ca 1 s, förskjutning en tredjedel per punkt, höjd ca 4 px, mjuk easing), som CSS-exemplet Daniel gav. När svaret kommer ersätts punkterna av texten **i samma bubbla** (bubblan växer, ingen ny bubbla). **Minska rörelse:** punkterna pulserar i opacitet i stället för att hoppa.
- **Markdown:** svarstexten ritas med **fet** (`**text**`) som 600 och punktlistor (`- `) som rader med punkt och indrag. Ingen annan markdown behövs (rubriker, länkar och tabeller visas som vanlig text). Skriv en liten egen tolk (ingen ny dependency) i `lib/`, och se till att den tål ofullständig markdown.
- Kontrollera om systemprompten (`lib/kroonaSystemPrompt.ts`) säger något om formatering. Om den uppmanar till rubriker eller tabeller: be i stället om korta stycken, fet text för nyckelord och punktlistor. Rapportera ändringen.

## Verifiering

- tsc och Metro gröna efter varje del.
- Sökläget: skriv ett ord, "Fråga om" står först och ikonen är `find`.
- Dialog: tomt fält visar avstängd mikrofon, text visar skicka-knappen; skicka en fråga och se punkterna hoppa och bytas mot svaret i samma bubbla; fet text och listor ritas rätt.
- Med och utan avgränsning (Fråga AI från Kategorivy och från Hitta).
- Daniel testar på enheten i ljust och mörkt läge, med Minska rörelse på och av.
- Testfrågor i dialogen sparas i arkivet: ta bort dem efteråt, eller skriv i rapporten vilka som skapades.

## Dokument

- `docs/design.md` §8l (sökläget, dialogen: topp, fält, bubblor, skriver-indikator).
- `docs/designsystem.md` §19 (sökläget) och en ny rad om dialogens fält och skriver-indikatorn.
- `docs/wireframes.md` §7 (Dialog och sökläget).

## Gör inte

- Ingen röstfunktion (mikrofonen är avstängd).
- Ingen väg från dialogen till Sökresultat (egen uppgift).
- Rör inte Hem eller Följer.
