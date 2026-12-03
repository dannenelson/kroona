# Brief 96 — Hem, Följer och samlingskorten utan hela katalogen

**Mål:** Ingen skärm hämtar längre hela produktkatalogen till telefonen (dialogen undantagen till brief 97). Hem-hyllorna, Följer-flödet, samlingskorten, Sparat, "Spara i …" och Profildetalj hämtar bara det de visar, och räkningar och urval görs i databasen.

**Fas:** 0.5, steg D2b. Efter den här: **97** dialogen söker i databasen · **98** fältkällor, rangordning, låsta fält och matchningskön.

---

## Bakgrund

Brief 95 flyttade produktlistorna till listmotorn (`list_products`, `product_facets`, `search_suggestions`). Kvar som läser hela katalogen via `useCatalog()` eller `useProducts()` (inventering 95):

- **Hem:** `app/(tabs)/index.tsx` (väntar på hela katalogen innan något visas), `MixRow`, `RecommendedProductsRow`, `MoreInYourStyleRow`, `CollectionRow`, `CollectionsForYouRow`, `PopularCollectionsRow`, `DiscoverBrandsRow`, `AreaGrid`, `ContinueRow`
- **Följer:** `app/(tabs)/feed.tsx` med `lib/followFeed.ts` (`buildFollowFeed`, `getFollowedProducts`, `getInspirationProducts`)
- **Sparat** (`app/(tabs)/saved.tsx`), **"Spara i …"** (`components/saved/SaveSheet.tsx`), **Profildetalj** (`app/profile/[id].tsx`)
- **Dev-sidan** (`app/components.tsx`)
- **Dialogen** (`app/dialog.tsx`), som byts i 97

Hela produktmängden behövs i dag för tre saker: att räkna produkter och ta fram omslagsbilder för samlingar, områden och mixar; att välja produkter efter varumärke eller stil (personliga hyllor); och att bygga Följer-flödet.

## Läs först

- `docs/briefs/95-rapport.md` och migrationerna från 95 (listmotorn, `private.product_list`, synlighetsreglerna)
- `lib/db/` (alla filer), `lib/catalog.ts`, `lib/followFeed.ts`, `lib/personalizationSignals.ts`
- Komponenterna och skärmarna ovan
- `docs/wireframes.md` och `docs/ia-karta.md` för Hem och Följer (beteendet ska vara detsamma)
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`, `react-native-best-practices`

## Inventera först (Plan Mode)

1. För varje ställe ovan: vad det visar, vilken logik som väljer produkterna eller räknar dem, och hur det ska hämtas i stället. Märk det som är små listor (organisationer, samlingar, områden, personer) och får hämtas som i dag.
2. Exakt hur Följer-flödet fungerar i dag (följt, inspiration, slumpfrö, turordning, gräns 40, pillarna, pull-to-refresh), så att databasversionen ger samma resultat för samma frö.
3. Exakt hur mixarna och "Skapat för dig" väljs (signaler från följda samlingar och sparade produkter, minst 3 produkter per mix, reservlistorna, "Veckans mix").

---

## Gör

### 1. Databasen
Bygg på listmotorn från 95 och samma synlighetsregler (läser bara synliga rader). Förslag, ändra om inventeringen visar en bättre väg och motivera:

- **`collection_summaries(ids uuid[] default null)`** → per samling: antal synliga produkter och de första fyra bilderna i samlingens ordning (handplockad eller regel). Används av samlingskort på Hem, i Sparat, på Profildetalj och i "Spara i …".
- **`area_summaries()`** → per område: antal och omslagsbilder (`AreaGrid`).
- **`signal_summaries(signals jsonb)`** → per signal (varumärke eller stil): antal och fyra bilder. Används av mixarna.
- **`top_signals(exclude jsonb, limit int)`** → de varumärken och stilar som har flest produkter, utom de givna ("Veckans mix").
- **`follow_feed(params jsonb)`** → Följer-flödet sidvis: följda samlingar, områden, butiker och personers samlingar, plus inspiration (samma rot, typ eller stil som det följda), blandat i samma turordning som i dag med ett frö. Pillarna (Alla, Mode, Hem & inredning, Begagnat, följda områden) som parameter. Samma frö ger samma ordning, och en produkt förekommer högst en gång.
- Personliga produkthyllor ("Kanske intressant för dig" m.fl.) använder `list_products` med varumärke eller stil och en gräns, i stället för en egen funktion, om det går.
- Samma mål som i 95: under 50 ms per anrop med dagens data, `explain analyze` i rapporten.

### 2. Appen
- **Hem** visar varje hylla så fort dess data finns. Ingen hylla väntar på hela katalogen, och `index.tsx` har ingen gemensam laddning för katalogen längre. Varje hylla har sin platshållare (befintliga skelett), och en hylla som saknar innehåll döljs som i dag.
- **Hyllorna** hämtar bara det de visar: produkthyllor högst så många kort som visas, samlings- och områdeskort via sammanfattningarna, mixar via `signal_summaries` och `top_signals`. Signalerna (följda samlingar, sparade produkter) räknas fortfarande i telefonen, eftersom de är små.
- **Följer** använder `follow_feed` med `useInfiniteQuery` och listan från 95 (`ProductList`, virtualiserad masonry och en kolumn). Nytt frö när fliken öppnas och vid pull-to-refresh, som i dag. Den gamla `ProductListView` tas bort när inget använder den.
- **Sparat, "Spara i …" och Profildetalj** hämtar produkterna i listan via `useProductsBySlugs` och kortens antal och omslag via `collection_summaries`. Sparade produkter och egna listor filtreras fortfarande i telefonen (de är små).
- **Dev-sidan** får hämta en begränsad lista (t.ex. de 20 första via `list_products`).
- **`useCatalog`** tas bort. Dialogen får en egen tillfällig krok (`useDialogCatalog`, de 120 första produkterna som i dag, markerad `// TEMP brief 97`) så att den fungerar som förut tills 97.
- Hjälpfunktioner i `lib/catalog.ts`, `lib/followFeed.ts` och `lib/productFilters.ts` som inte längre används tas bort. Lista dem i rapporten.

---

## Gör INTE

- Ändra dialogen utöver den tillfälliga kroken. Det är 97.
- Ändra hur Hem, Följer, Sparat eller korten ser ut, eller vilka hyllor som finns. Shimmer, Kategorivyns flikar, varumärkessidor och storleksfiltret tas i designtråden.
- Göra personaliseringen "smartare". Samma logik som i dag, bara i databasen.
- Höja HomeRoom-urvalet (25 per kategori).

## Klart när

- [ ] `supabase db push` går igenom och `migration list` stämmer.
- [ ] `db:verify` och `feed:verify` visar bara ✅. Nya kontroller: sammanfattningarna ger samma antal och bilder som den gamla logiken för alla Kroonas samlingar och områden; `follow_feed` ger samma första sida som `buildFollowFeed` för samma frö och samma följningar (minst tre fall: bara samlingar, en butik och ett område, ingenting följt); dolda produkter syns inte i någon av funktionerna (som anon).
- [ ] `explain analyze` under 50 ms för de nya funktionerna.
- [ ] `git grep` hittar inga `useCatalog` och inga `useProducts()` / `useProducts({})` utanför `lib/db/` (dialogens tillfälliga krok undantagen).
- [ ] `tsc --noEmit` utan fel. Metro startar.
- [ ] Committat och pushat (pusha först de lokala commits som ligger före origin/main).

**Daniel testar på telefonen** (skriv en kort testlista i rapporten): Hem visar hyllorna direkt utan att vänta på något gemensamt, Följer laddar fler vid scroll och blandar om vid pull-to-refresh, samlingskorten visar rätt antal och omslag i Hem, Sparat och på en profil, "Spara i …" fungerar, dialogen fungerar som förut.

## Rapportera

Spara rapporten som `docs/briefs/96-rapport.md`.
1. Vad som gjordes, per avsnitt.
2. **Dina egna beslut** i en lista. Daniel vill kunna säga emot.
3. Siffror: `explain analyze`, och gärna tid till första hylla på Hem före och efter.
4. Det som togs bort.
5. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
