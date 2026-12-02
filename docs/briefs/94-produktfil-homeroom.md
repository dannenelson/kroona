# Brief 94 — Produktfil in: HomeRoom via Awin och kategoriträdet

**Mål:** En riktig produktfil (HomeRoom by Ellos via Awin) läses in i Supabase med samma flöde som en riktig återförsäljare ska använda, med ett urval på 25 produkter per kategori, och syns i appen under det nya kategoriträdet.

**Fas:** 0.5, steg D. Ordning (plan.md, beslut 2026-12-02): **94** inläsning med litet urval → **95** appen söker, filtrerar, sorterar och sidindelar i databasen (urvalet höjs då) → **96** fältkällor, rangordning, låsta fält och matchningskön.

---

## Läs först

- `docs/fas05-datamodell.md`: Del 1a (Produkt, Variant, Erbjudande, Källa), Del 1b ("Inläsning av en fil", "Matchning", "Testdata") och **Kategoriträdet** (D0)
- `docs/plan.md`: Fas 0.5, steg D
- `supabase/mappings/homeroom-categories.csv`: kategorimappningen för HomeRoom (färdig, ändra inte utan att fråga)
- `supabase/feeds/homeroom/*.csv.gz`: en nedladdad kopia av flödet (gitignorerad). Pipe-avgränsad CSV, gzip, 43 716 rader
- `supabase/migrations/`, `scripts/seed.ts`, `scripts/verify-db.ts`, `lib/db/` (särskilt `queries.ts` och `map.ts`), `data/categories.ts`, `lib/productFilters.ts`
- `docs/briefs/86-databas-schema-seed.md` och `87-appen-laser-fran-supabase.md` för konventionerna
- Skills: `supabase:supabase` och `supabase:supabase-postgres-best-practices` innan du skriver SQL eller Edge Functions

## Inventera först (Plan Mode)

Rapportera innan du skriver något:
1. Hur kategorier, `TYPE_LABEL` och kategorislugs används i appen (Hitta, Kategorivy, områden, filter, dialogen) och vad som går sönder när träden byts.
2. Om `AWIN_HOMEROOM_FEED_URL` finns i `.env.local` (skriv aldrig ut värdet, den innehåller Daniels Awin-nyckel).
3. Storage-användning i projektet i dag (MB), så att vi ser vad inläsningen lägger till.
4. Din plan för hur inläsningen delas upp så att den håller sig inom Edge Functions gränser (tid och minne).

---

## Fakta om filen (läst 2026-12-02)

| Kolumn | Fylld | Används till |
|---|---|---|
| `merchant_product_id` | 100 % | Säljarens id per rad (= variant). `offers.seller_item_id` |
| `parent_product_id` | 100 % | Grupp-id → en produkt. 37 226 produkter, 2 785 med flera varianter (max 16) |
| `product_GTIN` | 95 % | EAN på varianten. Inga dubbletter i filen |
| `product_name` | 100 % | Smutsigt: "Dorre - Bestickset - Silver - Bestick - Från Homeroom". Se rensning nedan |
| `description` | 100 % | Produktbeskrivning |
| `brand_name` | 100 % | 224 varumärken |
| `merchant_category` | 100 % | Butikens kategoristig, `>`-separerad, upp till 4 nivåer, 319 olika. Mappas via CSV-filen |
| `search_price`, `currency` | 100 % | Pris (SEK, med decimaler) |
| `product_price_old` | 100 % | Ordinarie pris. Högre än `search_price` på 49 % → `original_price_minor` |
| `in_stock` | 100 % (alltid 1) | Filen innehåller bara varor i lager. Det som saknas i nästa fil är utgånget |
| `delivery_cost` | 100 % | T.ex. "39 SEK" → frakttext |
| `aw_deep_link` | 100 % | Awins spårningslänk → `offers.url` (köp-knappen) |
| `merchant_deep_link` | 100 % | Butikens egen länk. Spara, men länka aldrig dit |
| `merchant_image_url` | 100 % | Huvudbild (`mw=1080`) |
| `alternate_image` | 100 % | Kommaseparerad lista: samma bild i flera storlekar plus 1–2 till. Unik bild = parametern `n=` |
| `colour` | 98 % | Färg på varianten |
| `Fashion:size` | 23 % | Storlek/mått (t.ex. "133X190" för mattor) |
| `Fashion:material` | 93 % | Material |
| Tomma | 0 % | `ean`, `mpn`, `product_type`, `category_id`, `google_product_category` finns inte |

Awin-format, inte Google-format. Kategorin mappas därför via butikens kategoristig, inte via Google-id.

---

## Gör

### 1. Migrationer
Nya tabeller och fält, som migrationer i `supabase/migrations/` (namn på engelska, kommentarer på svenska). RLS på allt; bara service role skriver.

- `sources`: `slug`, `organization_id`, `type` (`direct` · `network` · `manual`), `format` (`awin_csv` nu; lämna plats för `google_xml`/`google_csv` som enumvärden utan parser), `url_secret` (namnet på hemligheten med adressen, aldrig själva adressen), `storage_path` (för testfiler), `network`, `program_id`, `selection` (jsonb, t.ex. `{"per_category": 25, "images_per_product": 2}`), `is_active`, `last_run_at`.
- `import_runs`: källa, start, slut, status, antal rader, nya produkter, nya och uppdaterade erbjudanden, utgångna, överhoppade (utanför urval eller mappat till `-`), fel, och hur många som hade gått till matchningskön (regel 6, bara räknas i 94).
- `import_errors`: körning, säljarens id (om det finns), fält, orsak, rådata (jsonb).
- `category_mappings`: källa, butikens kategoristig (prefix), Kroona-kategori (null = hoppa över). Unik per källa och prefix.
- `category_google_ids`: kategori, Google-id. Fylls från tabellen i datamodellen. Används inte av HomeRoom men av Google-format senare.
- `offers.source_id` (FK, nullable för seedade erbjudanden) och `offers.merchant_url`.
- `product_images.source_url`, så att samma bild inte laddas ner igen.
- Unikt: (källa, `seller_item_id`) på erbjudanden. Grupp-id ska vara unikt per källa (välj själv hur, motivera).
- **Ta bort vyn `product_cards`** (används inte sedan 87).

### 2. Kategoriträdet
- Seed hela trädet ur `fas05-datamodell.md` (Kategoriträdet): Mode och Hem & inredning, nivå 2 och nivå 3, med `position` i tabellens ordning och Google-id i `category_google_ids`. Slug = namnet i gemener, å/ä→a, ö→o, `&` och mellanslag → `-`, dubbla bindestreck bort (t.ex. `kuddar-plader`, `hem-inredning`, `kok-servering`). Det är samma slugs som i mappningsfilen.
- Elektronik › Teknik ligger kvar utanför trädet (testkategori).
- Flytta dagens 20 dummyprodukter till de nya kategorierna: kläder → Mode › Kläder, möbeltyperna till närmaste nya kategori (stol → Stolar, soffa → Soffor, bord → Bord, förvaring → Förvaring, belysning → Belysning, matta → Mattor, textil → Textil, dekor → Dekor). Ta sedan bort de gamla kategorierna. Uppdatera `area_categories` så att områdena visar samma produkter som förut.
- Rotkorten på Hitta: Mode, Hem & inredning, Elektronik och Begagnat (som i dag). Kortbild: en produktbild ur Storage. Uppdatera `data/categories.ts` och seed.
- **Appen:** kategorifrågorna i `lib/db/queries.ts` ska ta med alla nivåer under en kategori (i dag bara en nivå). Kategorivyn ska fungera för alla nivåer. Behåll dagens utseende; flikar och pillar enligt spec-forslag F2 tas i designtråden. Rapportera vad som ser konstigt ut.

### 3. Organisation och källor
I seed (går att köra om):
- Organisation **Homeroom** (`homeroom`, profiltyp `store`, kommersiellt läge `network`, ingen logga än → initial).
- Källa `homeroom-awin`: typ `network`, format `awin_csv`, nätverk `awin`, program-id `12846`, `url_secret` = `AWIN_HOMEROOM_FEED_URL`, urval 25 per kategori och 2 bilder per produkt.
- Kategorimappningen läses in från `supabase/mappings/homeroom-categories.csv` (`-` = hoppa över).
- Lägg in hemligheten i projektet med `supabase secrets set` från `.env.local`. Den får aldrig hamna i git, i loggar eller i rapporten.

### 4. Edge Function `import-feed`
Samma väg för alla källor. Får bara anropas med service role eller av en användare med `is_kroona_admin`.

1. **Hämta** filen (adressen ur hemligheten, eller från Storage för testkällor), packa upp gzip och **läs strömmande**. Hela filen får inte ligga i minnet.
2. **Kontrollera raden.** Obligatoriskt: säljarens id, grupp-id, namn, varumärke, pris, länk, minst en bild, kategori. Fel → `import_errors`, raden hoppas över.
3. **Mappa kategorin**: längsta prefix i `category_mappings` vinner. `-` → överhoppad (inte fel). Ingen träff → fel med orsak "okänd kategori".
4. **Urval** (bara för källor med `selection`): högst `per_category` produkter (grupp-id) per Kroona-kategori.
   - Produkter som redan finns från källan och fortfarande finns i filen **behåller sin plats först**, så att samma produkter kommer tillbaka vid varje körning.
   - Resten fylls på i fast ordning: fördela jämnt över butikens kategoristigar (turvis), och inom varje stig i ordning på grupp-id. Ingen slump.
   - Alla varianter till en vald produkt tas med.
5. **Matcha** (datamodellen 1b) i ordning: regel 1 (samma källa + säljar-id → uppdatera erbjudandet), regel 2 (samma EAN på en variant → samma produkt), regel 3 (varumärke + MPN, om MPN finns), regel 4 (grupp-id från samma källa → samma produkt), regel 5 → ny produkt. **Regel 6 byggs i 96:** skapa en ny produkt och räkna bara hur många som hade gått till kön.
6. **Skriv** produkt, variant, erbjudande och bilder. Varumärke matchas på namn och alias (skiftläge och mellanslag spelar ingen roll), annars skapas ett oägt varumärke. `first_seen_at` sätts bara när produkten skapas.
7. **Utgånget**: erbjudanden från källan som inte fanns i den här körningen får `status = 'expired'`. Inget raderas. En produkt utan aktiva erbjudanden ligger kvar (datamodellen 1a, beslut 4).
8. **Spara resultatet** i `import_runs`.

**Bilder** (normaliserad data: appen ska aldrig länka till butikens bildserver):
- Unika bilder = unika värden på parametern `n=` i `merchant_image_url` och `alternate_image`. Ta de första `images_per_product` i filens ordning, i storleken `mw=1080`.
- Ladda ner och spara i bucketen `catalog` under `products/<produkt-slug>/<n>.jpg`. Hoppa över bilder vars `source_url` redan finns.
- Bildnedladdningen får gå i en egen fas eller funktion med omgångar, så länge den går att köra om och fortsätter där den slutade.

**Rensning av produktnamn**: dela på " - ". Ta bort leden som är varumärket, färgen, butikens sista kategorinivå eller börjar med "Från ". Det som blir kvar är namnet. Visa 20 exempel före och efter i rapporten.

**Slug för nya produkter**: läsbar, av varumärke och namn (`dorre-bestickset`), med tillägg vid krock. Dummyprodukternas slugs ändras inte i 94.

**Erbjudandet**: pris och ordinarie pris i ören, valuta, lager `in_stock`, frakt från `delivery_cost`, `url` = `aw_deep_link`, `merchant_url` = `merchant_deep_link`, `last_seen_at` = körningen, `condition_type = 'new'`.

### 5. Testkälla med styrda fall
En påhittad butik, **Testbutiken** (`testbutiken`, profiltyp `store`, kommersiellt läge `direct`), med en källa som läser filer i Awin-format från en privat bucket `feeds`. Filerna ligger i repot under `supabase/fixtures/feeds/` (inte i den gitignorerade `feeds/`):
- `testbutiken-v1.csv`: en produkt med samma GTIN som en inläst HomeRoom-variant (regel 2), ett eget märke som bara Testbutiken har (regel 5), ett plagg eller en matta i tre storlekar med samma grupp-id (regel 4), en rad utan pris (fel) och en rad med en kategori som saknas i mappningen (fel: okänd kategori).
- `testbutiken-v2.csv`: samma, men ett pris ändrat och en produkt borttagen.
Testbutiken har inget urval.

### 6. Skript
- `npm run feed:import -- <källa>`: anropar funktionen (och bildfasen) tills allt är klart och skriver ut resultatet från `import_runs`.
- `npm run feed:verify`: ✅/❌ per kontroll, felkod om något fallerar:
  - HomeRoom: högst 25 produkter per Kroona-kategori, varje produkt har minst en variant, ett aktivt erbjudande och minst en bild i Storage. Ingen bildadress pekar på butikens server.
  - En andra körning av HomeRoom ger 0 nya produkter och 0 dubbletter.
  - Testbutiken v1 → v2: regel 2 gav ett andra erbjudande på samma produkt, regel 4 gav en produkt med tre varianter, felraderna finns i `import_errors`, priset uppdaterades och den borttagna produktens erbjudande är `expired`.

### 7. Sortering
`bySlug` i `lib/db/map.ts` bygger på att slugs är tal och fungerar inte med de nya produkterna. Ersätt den med: utvalda först, sedan `first_seen_at` (nyast först), sedan namn. Den riktiga sorteringen per lista görs i 95.

---

## Gör INTE

- Flytta sökning, filter, sortering eller sidindelning till databasen. Det är 95.
- Fältkällor, rangordning mellan källor, låsta fält eller matchningskön. Det är 96.
- Designa om Kategorivyn eller Hitta (flikar och pillar). Det tas i designtråden.
- Schemalägga inläsningen (pg_cron). Den körs med skriptet i 0.5 tills vidare.
- Bygga parser för Google-format.
- Höja urvalet över 25 per kategori, ta med Barnrum, Utemöbler eller kategorier mappade till `-`. Daniel delar gratisnivån med andra projekt.
- Länka till `merchant_deep_link` eller till butikens bilder från appen.
- Lägga Awin-adressen eller nyckeln i git, loggar, rapporten eller klienten.
- Ändra `supabase/mappings/homeroom-categories.csv` utan att fråga.

## Klart när

- [ ] `supabase db push` går igenom; `supabase migration list` stämmer lokalt och i projektet.
- [ ] `npm run db:seed` går igenom två gånger i rad.
- [ ] `npm run feed:import -- homeroom-awin` går igenom, och en andra körning ger 0 nya produkter.
- [ ] `npm run feed:import -- testbutiken` med v1 och sedan v2 går igenom.
- [ ] `npm run feed:verify` och `npm run db:verify` visar bara ✅.
- [ ] I appen: Hitta visar Mode, Hem & inredning, Elektronik och Begagnat. Hem & inredning visar HomeRoom-produkter, Produktdetalj visar bilder från Storage, och köp-knappen öppnar Awins länk.
- [ ] Security Advisor visar inga fel för de nya tabellerna. `git grep` hittar ingen Awin-adress eller nyckel.
- [ ] `tsc --noEmit` utan fel. Metro startar.
- [ ] Committat och pushat.

## Rapportera

Spara rapporten som `docs/briefs/94-rapport.md`.
1. Vad som gjordes, per avsnitt ovan.
2. Resultatet från `import_runs` för båda källorna, och Storage-användning före och efter (MB).
3. **Dina egna beslut** i en lista (uppdelningen av inläsningen, unikhet för grupp-id, bildfasen, slugregeln, hur dummyprodukterna flyttades). Daniel vill kunna säga emot.
4. 20 exempel på rensade produktnamn, före och efter.
5. Vad som ser konstigt ut i appen med det nya trädet.
6. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
