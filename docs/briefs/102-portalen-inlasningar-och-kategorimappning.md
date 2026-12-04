# Brief 102 — Portalen, del 1: Källor och inläsningar, Kategorimappning

**Mål:** En första version av portalen på `portal.kroona.com` där Daniel (Kroona-admin) loggar in, ser alla källor och inläsningar, startar en inläsning, ser resultatet av en körning (nya produkter, ändrade värden, utgångna, fel) och mappar butikernas kategorier till Kroonas kategoriträd utan Supabase Studio.

**Fas:** 0.5, steg D4. Flyttar två skärmar ur Fas 1 hit. Resten av portalen (företagens inloggning, Översikt, Matchningskön, Produkter och lås, Organisationer) byggs inte nu.

---

## Bakgrund

- **Teknik (beslut Daniel 2026-12-04):** statisk webbapp i React (Vite) i repots mapp `portal/`, publicerad som filer på Loopia under `portal.kroona.com`. Ingen egen server: inloggning, behörighet och allt som skriver ligger i Supabase (RLS, funktioner, Edge Functions). Samma Supabase-projekt som appen. När tjänsten växer ur Loopia flyttas portalen, så skriv koden så att det går (inget Loopia-specifikt utom `.htaccess`).
- **Behörighet:** bara användare med `profiles.is_kroona_admin = true`. Funktionen `private.is_kroona_admin()` finns. `import-feed` tar redan emot en inloggad admin.
- **Inloggning:** e-post med engångskod (`signInWithOtp`/`verifyOtp`, samma som appen och samma SMTP). Inga lösenord, ingen Apple i portalen.
- **Design:** `docs/design.md` §12 (ny, läs den). Samma logotyp, färgroller, typsnitt och ikoner som appen; portalen är desktop-first och får egen täthet. Ljust, mörkt och system.
- **Wireframes** (godkända av Daniel 2026-12-04) finns i Claude Design, som du inte kan öppna. Innehållet står nedan under "Skärmarna". Exempelsiffrorna där är påhittade.
- **Kategorimappningen** ligger i dag i `supabase/mappings/homeroom-categories.csv` och skrivs till `category_mappings` av `npm run db:seed`, som ersätter alla rader för källan. När portalen kan ändra mappningen måste databasen bli master, annars skriver nästa seed över Daniels ändringar. Se "Gör" punkt 2.
- **Spårbarhet per körning saknas delvis:** `import_runs` har räknare och `import_errors` har felraderna, men det går inte att säga vilka produkter som blev nya, vilka värden som ändrades eller vilka erbjudanden som gick ut i en viss körning. Det behövs för skärmen "En inläsning".

## Läs först

- `docs/foretagsportal-ia.md` (Kroona-admin › Källor och inläsningar, Kategorimappning; Att notera)
- `docs/design.md` §2 (färg), §4 (typografi), §12 (portalen)
- `docs/fas05-datamodell.md` (Inläsning av en fil, Kategoriträdet, Fältkällor)
- `docs/briefs/94-rapport.md`, `99-rapport.md`, `101-rapport.md`
- `supabase/functions/import-feed/index.ts`, `scripts/feed-import.ts` (stegloopen), `scripts/seed.ts` (kategorimappning), senaste `import_apply` och `import_finish`
- `theme/colors.ts`, `theme/typography.ts`, `assets/logos/kroona.svg`, `assets/svg/icons/`
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`

## Inventera först (Plan Mode)

1. Hur portalen läser datan utan att exponera hemligheter. `sources.url_secret` får aldrig nå webbläsaren. Förslag: inga direkta tabellrättigheter för `authenticated`, utan `security definer`-funktioner som kontrollerar `is_kroona_admin()` och bara returnerar säkra kolumner (t.ex. `admin_sources()`, `admin_runs(source, limit)`, `admin_run(run)`, `admin_run_errors(run)`, `admin_unmapped(source)`, `admin_mappings(source)`). Motivera om du väljer annat.
2. Hur körningens händelser sparas (nya produkter, ändrade produktvärden, utgångna erbjudanden). Förslag: en tabell `import_run_events (run_id, kind, product_id, offer_id, field, old_value, new_value)` som `import_apply` och `import_finish` skriver till, med en gräns per körning så att en stor första körning inte blir tung. Bara framåt, ingen bakåtfyllning.
3. Hur "Saknar mappning" räknas fram: grupperat på butikens kategoristig från felen "okänd kategori" i källans senaste körning, med antal rader och 2–3 exempelnamn.
4. Hur färgerna kommer från `theme/` utan att kopieras för hand. Förslag: ett litet skript som skriver `portal/src/theme.css` (CSS-variabler för ljust och mörkt) från `theme/colors.ts` vid build, eller import av `theme/colors.ts` direkt i Vite. Ikoner och logotyp importeras från `assets/` på samma sätt.
5. Hur en inläsning drivs från webbläsaren: samma stegloop som `scripts/feed-import.ts` (start → scan → select → load → finish → images) med admin-JWT. Vad händer om fliken stängs mitt i? Förslag: körningen står kvar i sin fas och kan fortsättas från skärmen ("Fortsätt körningen").
6. CORS i `import-feed` för `https://portal.kroona.com` och `http://localhost:5173`.

---

## Gör

### 1. Databasen
- Läsfunktioner för Kroona-admin enligt Inventera 1. Allt annat nekas (anon, vanliga användare).
- `import_run_events` (eller det du föreslår) och att `import_apply`/`import_finish` skriver till den.
- Skrivfunktioner för mappningen: sätt (prefix → kategori eller "hoppa över"), ändra och ta bort en regel. Bara bladkategorier får väljas. Vem och när sparas på regeln.

### 2. Kategorimappningen: databasen blir master
- `db:seed` skriver bara prefix som saknas för källan (ingen ersättning av befintliga rader). CSV-filen blir därmed bara startvärden för en ny miljö.
- Skriv det i en kommentar överst i CSV-filen och i `fas05-datamodell.md` (Kategoriträdet).

### 3. Portalappen (`portal/`)
- Vite + React + TypeScript, `@supabase/supabase-js` (samma version som appen), TanStack Query, en router. Inget komponentbibliotek; egen CSS med variablerna från `theme/`.
- Miljövariabler för Supabase-adress och publik nyckel (aldrig den hemliga). `.env.example` i `portal/`.
- Inloggning med e-postkod. Inloggad men inte admin: en tydlig sida "Du har inte åtkomst" med Logga ut.
- Delad ram: sidomeny enligt `design.md` §12 (logotyp, "Portal", rubriken Kroona-admin, menyraderna nedan, avdelaren "Senare" med gråa ej klickbara rader, temaväxlare och inloggad användare med Logga ut längst ner). Breddas fönstret under cirka 900 px läggs menyn ovanför innehållet.
- Menyrader och ikoner: Källor och inläsningar (`document-1`), Kategorimappning (`tag`). Under Senare: Översikt (`home`), Matchningskön (`layers`), Produkter och lås (`shopping-bag`), Organisationer (`folder`). Tema: `moon`/`sun`. Logga ut: `log-out`.
- Ljust, mörkt eller system. Valet sparas i `localStorage`.

### 4. Skärmarna

**Källor och inläsningar** (`/`)
- Rubrik och en rad förklaring.
- Tabellen Källor: namn och slug (med "Dold" om organisationen är dold), typ och format, senaste körning (tid, status, tid det tog), antal produkter från källan, antal fel i senaste körningen (i `danger` om fler än 0). Knappar per rad: **Läs in nu** (primärknapp bara på den källa som är aktiv i Kroona, annars sekundär) och **Visa körning**.
- **Läs in nu** startar stegloopen och visar fas och förlopp i raden. Bara en körning per källa åt gången. Fel visas i raden med "Försök igen".
- Tabellen Senaste körningar med filter per källa: tid (länk till körningen), källa, rader, nya, uppdaterade, utgångna, överhoppade, fel, tid det tog. En förklaring under: "Överhoppade = rader utanför urvalet eller i kategorier som mappas till Hoppa över."

**En inläsning** (`/korning/:id`)
- Brödsmula tillbaka, rubrik "<Källa>, <datum tid>", status och format. Knappen **Läs in igen**. Har körningen stannat mitt i: **Fortsätt körningen**.
- Räknarkort: rader i filen, nya produkter, uppdaterade erbjudanden, utgångna, ändrade produktvärden, överhoppade, fel, till matchningskön.
- **Nya produkter:** rutnät med tumnagel, varumärke, namn, pris och kategori, som i appen. Inte klickbara i den här briefen.
- **Ändrade produktvärden:** produkt, fält, förut, nu, källa.
- **Utgångna:** produkt och hur många användare som har sparat den.
- **Fel:** grupperade efter feltyp med antal rader och en mening om hur det rättas i butikens fil. "Visa raderna" fäller ut raderna (säljar-id, fält, värde). Gruppen "okänd kategori" har knappen **Mappa kategorin** som öppnar Kategorimappning för källan.
- Tomma lägen med en kort mening ("Inga fel i den här körningen").

**Kategorimappning** (`/kategorier`, valfri `?kalla=`)
- Rubrik och förklaring: "Butikens kategorier kopplas till Kroonas träd. Längsta prefix vinner. Ändringar gäller från nästa inläsning."
- Val av källa (pillar med antal som saknar mappning) och vy: Saknar mappning | Alla regler | Överhoppade.
- **Saknar mappning:** butikens kategori, antal rader, exempelnamn, en sökbar väljare med hela trädet (bara blad valbara) plus "Hoppa över", och Spara per rad.
- **Alla regler / Överhoppade:** prefix, Kroona-kategori (eller etiketten "Hoppa över"), antal produkter, ändrad. Sök, Ny regel, Ändra och Ta bort.

### 5. Publicering
- `npm run build` i `portal/` ger `portal/dist/`. Lägg en `.htaccess` (Apache på Loopia) som skickar alla vägar till `index.html`, och HTTPS-omdirigering.
- Skriv i rapporten hur Daniel laddar upp `dist/` till Loopia (FTP eller filhanteraren), vad som ska ställas in för subdomänen `portal`, och vad som behöver läggas till i Supabase (Auth: tillåtna adresser om det krävs för koden; CORS i `import-feed`).
- Lokalt: `npm run dev` i `portal/`.

---

## Gör INTE

- Inloggning eller sidor för företag, Översikt, Matchningskön, Produkter och lås, Organisationer, "Testa filen".
- Redigera källor (adress, urval) i portalen.
- Ändra appen, utom om något i `theme/` måste exporteras annorlunda för att portalen ska kunna läsa det (inga synliga ändringar).
- Bakåtfylla händelser för gamla körningar.
- Ändra hur inläsningen matchar eller mappar.
- Ladda upp till Loopia själv.

## Klart när

- [ ] `supabase db push` och `migration list` stämmer. `import-feed` deployad med CORS.
- [ ] Daniel kan logga in med e-postkod lokalt; en icke-admin ser "Du har inte åtkomst".
- [ ] Kontroller (nytt verify-skript eller i `feed:verify`): anon och vanliga användare får inget ur admin-funktionerna; ingen funktion returnerar `url_secret`; en mappning som sätts via funktionen används i nästa körning; `db:seed` skriver inte över en ändrad mappning; en körning skriver händelser.
- [ ] En Testbutiken-körning startad från portalen går klart och visar nya, utgångna, ändrade och fel.
- [ ] Ljust och mörkt fungerar, och sidan går att använda med tangentbord (fokus syns).
- [ ] `tsc --noEmit` rent i appen och i `portal/`. `npm run build` i `portal/` utan fel. Metro startar.
- [ ] Committat och pushat.

## Rapportera

Spara rapporten som `docs/briefs/102-rapport.md`.
1. Vad som gjordes.
2. **Dina egna beslut** i en lista (funktioner kontra RLS, händelsetabellen, hur färger och ikoner delas, router, hur en avbruten körning hanteras). Daniel vill kunna säga emot.
3. Instruktionen för publicering på Loopia och vad Daniel ställer in i Supabase och för subdomänen.
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
