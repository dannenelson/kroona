# Brief 98 — Dialogen söker i databasen

**Mål:** Dialogen kan rekommendera vilken produkt som helst i katalogen. I stället för att få 120 produkter i systemprompten söker AI:n själv i databasen med ett verktyg och visar bara produkter som faktiskt finns och syns.

**Fas:** 0.5, steg D2c. Efter den här: **99** fältkällor, rangordning, låsta fält och matchningskön.

---

## Bakgrund

- I dag bygger appen systemprompten med de 120 första produkterna (`lib/kroonaSystemPrompt.ts`, `useDialogCatalog`, `// TEMP brief 97`), eftersom proxyn tar högst 20 000 tecken. Resten av katalogen (cirka 375 produkter) kan dialogen inte se.
- AI:n väljer produkter med verktyget `show_products` (id ur katalogblocket). Proxyn (`supabase/functions/claude-proxy`) släpper bara igenom det verktyget och känner inte till databasen.
- Listmotorn från brief 95 (`list_products`) kan redan söka, filtrera och sortera i hela katalogen, med samma synlighetsregler som appen.

## Läs först

- `app/dialog.tsx`, `lib/kroonaSystemPrompt.ts`, `lib/db/` (särskilt `list_products`, `useProductsBySlugs` och den tillfälliga `useDialogCatalog`)
- `supabase/functions/claude-proxy/index.ts` (behörighet, tak per dygn, storleksgränser, tillåtna verktyg)
- Migrationerna för listmotorn (brief 95) och `docs/briefs/95-rapport.md` (sökningens beteende och synonymerna)
- `docs/spec-forslag.md` G6 (dialogens tolkning fyller i filtren) och `docs/wireframes.md` för dialogen
- Anthropics dokumentation om tool use (verktygsanrop i flera steg, `tool_result`). Skills: `supabase:supabase`

## Inventera först (Plan Mode)

1. Hur ett svar går i dag: från `sendMessage` via proxyn till `show_products`, och hur produkterna visas och sparas i arkivet (`productIds` som slugs).
2. Var verktygsloopen ska ligga. **Förslag:** i proxyn. Klienten skickar som i dag; proxyn kör `search_products` mot databasen när modellen ber om det, skickar resultatet tillbaka till modellen och returnerar först när modellen svarar med text och eventuellt `show_products`. Då behöver appen ingen loop, och AI:n kan bara se produkter som är synliga. Motivera om du väljer annat.
3. Hur taket per dygn ska räknas när ett svar kräver flera anrop till modellen (förslag: ett användarmeddelande = ett anrop mot taket), och ett tak för antal sökningar per svar (förslag: 3).
4. Om `G6` (dialogens tolkning fyller i filtren) använder något av det som ändras här.

---

## Gör

### 1. Verktyget `search_products`
- AI:n får verktyget `search_products` med parametrar som motsvarar listmotorn: fritext, kategori (slug ur trädet), stil, pris min/max, skick (nytt/begagnat/båda), kön, färg, material, nedsatt, i lager, sortering, och högst cirka 12 träffar.
- **Svaret till modellen** är kort och strukturerat, en rad per produkt: slug, varumärke, namn, pris, kategori, stil, färg, material, skick och hållbarhetsindex. Samma information som i dag, plus det filtren behöver.
- Sökningen går genom `list_products` (samma synonymer, böjningar och synlighet som i appen). Dolda produkter och organisationer kan aldrig komma med.
- **Kategoriträdet** (nivå 1–3 med slugs) och stillistan står kort i systemprompten, så att AI:n kan välja rätt kategori. Ingen produktlista i systemprompten.

### 2. `show_products`
- Oförändrat för appen: AI:n anropar `show_products` med slugs, högst 6. Proxyn (eller appen, enligt din plan) tar bort slugs som inte finns eller inte syns, så att ett påhittat id aldrig ger ett tomt kort.
- Appen hämtar korten med `useProductsBySlugs` och visar dem med tumnaglar (brief 97). Det rättar att dialogens kort i dag visar originalbilderna.

### 3. Proxyn
- Tillåt verktygen `search_products` och `show_products`, inga andra.
- Verktygsloopen (om den läggs i proxyn): högst 3 sökningar per svar, och ett tydligt fel om modellen inte blir klar inom gränsen. Sökningen körs med användarens JWT (samma synlighet som appen).
- Taket per dygn räknas per användarmeddelande, inte per anrop till modellen.
- Fortsätt att aldrig logga innehållet i meddelandena.
- Uppdatera kommentaren högst upp i filen (vad som skyddar och inte).

### 4. Systemprompten
- Samma två lägen och samma ton som i dag (rådgivande och matchning). I matchningsläget söker AI:n med `search_products` innan den visar något, och säger ärligt till om inget passar.
- Avgränsningen (`scope`) från dialogens öppning blir ett förval för sökningen, som i dag i texten.
- Ta bort `useDialogCatalog`, `MAX_PROMPT_PRODUCTS` och katalogblocket.

---

## Gör INTE

- Ändra hur dialogen ser ut, arkivet eller hur svar visas.
- Ändra modell eller ton.
- Ge AI:n något annat verktyg än `search_products` och `show_products`.
- Låta AI:n se dolda produkter, priser från dolda organisationer eller annan data än katalogens synliga del.

## Klart när

- [ ] `claude-proxy` är deployad, och migrationer (om några) stämmer med `migration list`.
- [ ] Ett testskript (`npm run dialog:verify` eller i `db:verify`) kör minst fyra frågor mot proxyn och kontrollerar att svaren bara innehåller synliga produkter: "en grå ullmatta under 3 000 kr", "vaser i glas", "en svart blazer" (dummyprodukt), och en fråga utan träff ("en röd motorcykel") där inga produkter visas. Varje svar räknas en gång mot taket per dygn.
- [ ] En produkt som inte fanns bland de 120 första i dag kan rekommenderas (visa ett exempel i rapporten).
- [ ] `git grep` hittar inga `useDialogCatalog` eller `MAX_PROMPT_PRODUCTS`.
- [ ] `tsc --noEmit` utan fel. Metro startar.
- [ ] Committat och pushat.

**Daniel testar på telefonen** (kort testlista i rapporten): ställ några frågor i dialogen, både vaga (rådgivande läge) och specifika (matchning), öppna dialogen från en kategori (avgränsning), och kontrollera att korten visar rätt produkter med tumnaglar och att gamla dialoger i arkivet fortfarande öppnas.

## Rapportera

Spara rapporten som `docs/briefs/98-rapport.md`.
1. Vad som gjordes.
2. **Dina egna beslut** i en lista (var loopen ligger, taket, verktygets parametrar, hur ogiltiga slugs hanteras). Daniel vill kunna säga emot.
3. Svarstider för testfrågorna (från fråga till svar).
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
