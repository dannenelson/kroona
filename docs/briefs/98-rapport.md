# Rapport brief 98: dialogen söker i databasen

Klar 2026-12-03. Lokala commits var pushade först (`43a03d4`).

## Vad som gjordes

### Databasen
- **Migration `20261203123954_list_products_detail.sql`:** `list_products` med `detail: true` ger också kategori (bladets namn), stil, färger, material och skick per produkt. Utan `detail` är svaret som förut.

### Proxyn (`claude-proxy`, deployad)
- **Verktygen:** bara `search_products` och `show_products` släpps igenom. Andra verktyg ger 400.
- **Verktygsloopen** ligger i proxyn:
  - `search_products` körs mot `list_products` **med användarens JWT** (samma synlighet som appen), och resultatet går tillbaka som `tool_result`.
  - Proxyn svarar först när modellen är klar.
  - Högst 3 sökningar och 5 anrop till modellen per svar. En fjärde sökning får svaret "gränsen nådd, svara med det du har". Blir modellen ändå inte klar kommer 502 `tool_limit`.
- **Sökresultatet till modellen** är en rad per produkt: `slug | varumärke | namn | pris (ordinarie om nedsatt) | kategori | stil | färger | material | skick | hållbarhet`, plus totalen.
- **`show_products`:** proxyn behåller bara slugs som finns och syns för användaren (`products` med användarens JWT), i modellens ordning, högst 6.
- **Korten utan text:** svarar modellen bara med korten (den väntar på verktygssvaret), skickar proxyn svaret och låter modellen skriva sin korta förklaring i en runda till.
- **Text från alla steg** slås ihop till ett svar. Formen är densamma som förut, så appen läser det som i dag.
- **Taket per dygn** räknas en gång per användarmeddelande.
- Innehållet loggas aldrig, bara antal anrop och sökningar.
- Kommentaren högst upp är uppdaterad (vad som skyddar och inte).

### Appen
- **`lib/kroonaSystemPrompt.ts`:**
  - Ingen produktlista (`MAX_PROMPT_PRODUCTS`, katalogblocket och `formatProductLine` är borttagna).
  - I stället en kort katalogguide: kategoriträdet med slugs (nivå 1–3), stilar, färger och materialgrupper. Prompten är cirka 3 400 tecken, mot cirka 20 000 förut.
  - Samma två lägen och samma ton. I matchningsläget söker AI:n först, visar bara slugs ur sökresultaten och säger ärligt till om inget passar.
  - `scope` är ett förval för sökningen.
  - `SEARCH_PRODUCTS_TOOL` och `DIALOG_TOOLS` ligger bredvid `SHOW_PRODUCTS_TOOL`.
- **`app/dialog.tsx`:**
  - `useDialogCatalog` är borttagen, och frågor skickas utan att vänta på någon katalog.
  - Korten hämtas med `useProductsBySlugs` (gamla slugs i arkivet leder vidare) och visas med tumnaglar (`cardImage`). Originalet förhämtas vid tryck.
  - Utseendet är oförändrat.
- **Borttaget i `lib/db/`:** `useDialogCatalog` och `fetchProducts({ limit })`.

### `db:verify` utan ny anonym inloggning varje körning
- **`scripts/lib/test-guest.ts`:** en återanvänd anonym testgäst.
  - Refresh-token sparas i `scripts/.verify-guest.json` (gitignorerad, skrivs aldrig ut) och förnyas varje körning.
  - En ny anonym inloggning görs bara första gången eller när token har gått ut.
  - Det kontrollerna lägger till hos gästen (sparat, följda varumärken, AI-taket) städas bort efter varje kontroll.
- **Den används** för "Anonymt konto", gästens begränsningar, följaren i delete-account-testet och `dialog:verify`.
- **Riktiga testkonton** (`newPermanent`, och "ett riktigt konto" i delete-account) skapas med `admin.createUser` och loggas in med kod, utan anonym inloggning.
- **Antalet anonyma inloggningar** per körning är nu **4** i stället för cirka 11: uppgradering, relay-adress, ihopslagning och radering av en gäst förbrukar kontot. Det räcker till cirka 7 körningar i timmen.
- **Två kontroller har ändrats:**
  - "kan logga in anonymt" kontrollerar nu att testgästens session är anonym och fungerar.
  - "raderat konto lämnar inga rader kvar" i avsnittet Anonymt konto är borttagen, eftersom delete-account-testet redan kontrollerar samma sak för en gäst.

### `npm run dialog:verify` (`scripts/dialog-verify.ts`)
Fem frågor mot proxyn som testgästen, med svarstider. Kontrollerna:
- Svaren innehåller bara synliga produkter och har text när de visar kort.
- Varje fråga räknas en gång mot taket.
- Inga dolda produkter finns i svaren.
- En produkt utanför de 120 första kan rekommenderas.
- Proxyn avvisar andra verktyg.

## Mina beslut
1. **Loopen ligger i proxyn.**
   - Appen behöver ingen loop, och ett användarmeddelande blir ett anrop.
   - Sökningen körs med användarens JWT, så modellen ser bara det användaren ser.
2. **Taket:** ett användarmeddelande räknas en gång, oavsett antal steg. Högst 3 sökningar och 5 modellanrop per svar.
3. **Verktygets parametrar** följer listmotorns filter: fritext, kategori-slug, stil, pris min/max, skick, kön, färg, materialgrupp, nedsatt, i lager, sortering och högst 12 träffar. Stil, färg och material har fasta val (`enum`), så att modellen inte hittar på värden.
4. **Ogiltiga slugs** filtreras bort i proxyn mot det användaren får se. Ett påhittat id ger aldrig ett tomt kort.
5. **Svar med kort men utan text** får en extra runda till modellen. Det kostar 3–6 s, men utan den visades bara korten, och svaret ska förklara varför de passar. Prompten ber om texten i samma svar, men modellen väljer ändå oftast att vänta på verktygssvaret.
6. **Testfrågan "en svart blazer":** dummyns blazer är röd, och enligt den oförändrade regeln för lägena räcker kategori + färg inte för matchning. Modellen ställer därför en motfråga. Kontrollen kräver bara att svaret är giltigt. Jag lade till "Visa blazrar i ullblandning under 1 500 kr", som ska visa dummyns blazer, och gör det.

## Svarstider (från fråga till svar, `dialog:verify`)

| Fråga | Tid | Produkter |
|---|---|---|
| "Jag letar efter en grå ullmatta under 3 000 kr till vardagsrummet." | 11,6 s | 2 (Ganga, Shiva) |
| "Visa vaser i glas." | 9,1 s | 6 |
| "Jag vill ha en svart blazer." | 5,9 s | 0 (motfråga) |
| "Visa blazrar i ullblandning under 1 500 kr." | 12,2 s | 1 (Lindex-blazern) |
| "Jag letar efter en röd motorcykel." | 6,2 s | 0 |

Utan den extra textrundan tog sökningarna 5–10 s.

**Exempel på en produkt som inte gick att rekommendera förut:** "Ullmatta Ganga" (Venture Home) har plats 475 i katalogordningen, och Lindex-blazern plats 478. Dialogen såg bara de 120 första, så inte heller dummyprodukterna, som ligger sist eftersom de är äldst.

## Verifiering
- `migration list` stämmer, och `claude-proxy` är deployad.
- `dialog:verify`: bara ✅ (9 kontroller).
- `db:verify`: bara ✅, med den återanvända testgästen och 4 anonyma inloggningar.
- `feed:verify`: bara ✅.
- `git grep` hittar inga `useDialogCatalog` eller `MAX_PROMPT_PRODUCTS`.
- tsc är rent och Metro bygger.
- Skärmdump av dialogen ("Visa vaser i glas"): glasvaserna visas med tumnaglar.

## Din testlista (telefon)
1. En vag fråga ("vill fräscha upp vardagsrummet"): rådgivande svar, en motfråga och inga kort.
2. En specifik fråga ("en grå ullmatta under 3 000 kr"): en kort förklaring och kort med tumnaglar. Tryck på ett kort för att öppna Produktdetalj.
3. Öppna dialogen från en kategori (Fråga AI i Hem & inredning): svaren håller sig inom kategorin.
4. Fråga om något som inte finns ("en röd motorcykel"): ett ärligt svar utan kort.
5. Öppna en gammal dialog i arkivet (Fortsätt där du var): korten visas, även för gamla dummyslugs.
6. Svarstiden är 5–12 s. Säg till om den känns för lång (se Fynd).

## Fynd utanför uppgiften (inte åtgärdade)
- **Svarstiden.** Varje steg är ett helt anrop till modellen. Strömmande svar eller en snabbare modell för sökstegen skulle korta tiden, men modellen och tonen fick inte ändras här.
- **Följdfrågor ser inte tidigare sökresultat.** Appen skickar bara text i historiken, så modellen måste söka igen för att referera till produkter från ett tidigare svar. Det fungerar, men kostar en sökning.
- **De gamla oanvända importerna** finns kvar (se rapport 96).

## Uppföljning 2026-12-03: texten som parameter i `show_products`

- **Den extra rundan är borttagen.** `show_products` har i stället en obligatorisk parameter, `message`: en kort förklaring till användaren (1–3 meningar) om varför produkterna passar. Proxyn använder den som svarets text när modellen inte har skrivit någon egen. Har modellen skrivit egen text används den, som förut.
- Systemprompten och verktygsbeskrivningen är uppdaterade, och proxyn är deployad. Appen är oförändrad, eftersom texten kommer i samma fält som förut.
- `dialog:verify` kräver fortfarande att svar med kort har text: bara ✅.

**Svarstider efter ändringen** (`dialog:verify`, från fråga till svar):

| Fråga | Före (extra runda) | Efter | Produkter |
|---|---|---|---|
| "Jag letar efter en grå ullmatta under 3 000 kr till vardagsrummet." | 11,6 s | 7,5 s | 2 |
| "Visa vaser i glas." | 9,1 s | 5,6 s | 6 |
| "Jag vill ha en svart blazer." | 5,9 s | 4,5 s | 0 (motfråga) |
| "Visa blazrar i ullblandning under 1 500 kr." | 12,2 s | 4,9 s | 1 |
| "Jag letar efter en röd motorcykel." | 6,2 s | 5,2 s | 0 |

Beslut 5 ovan gäller inte längre.
