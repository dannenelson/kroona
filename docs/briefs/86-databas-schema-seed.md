# Brief 86 — Databasen: schema, åtkomstregler och seed

**Mål:** Datamodellen i `docs/fas05-datamodell.md` (de delar som steg B använder) finns som tabeller i Supabase, är fylld med datan från `data/` och skyddad av åtkomstregler (RLS). Appen ändras inte i den här briefen.

**Fas:** 0.5, steg B (del 1 av 2). Del 2 är brief 87, där appen börjar läsa från Supabase.

---

## Läs först

- `docs/fas05-datamodell.md`: hela 1a, och 1b avsnittet "Vem får ändra vad" (för att förstå åtkomstreglerna)
- `docs/kroona_plan.md`: avsnittet Fas 0.5
- `types/catalog.ts`, `types/product.ts`, alla filer i `data/`
- Det som finns från brief 76: mappen `supabase/`, `supabase/config.toml`, eventuella `.env`-filer och hur projektet är länkat
- Skills: `supabase:supabase` och `supabase:supabase-postgres-best-practices`. Läs dem innan du skriver SQL.

## Inventera först (Plan Mode)

Innan du skriver något, rapportera:
1. Vad som finns i `supabase/` (migrationer, funktioner, config) och om CLI:t är länkat till projektet.
2. Om det finns `.env`/`.env.local` med `SUPABASE_URL`, anon-nyckel och service role-nyckel, och om de är gitignorerade.
3. Alla id-format i `data/` (exempel per fil), och vilka bilder och logotyper som är lokala filer (`require(...)`) och vilka som är adresser.
4. Antal poster per fil i `data/`. Det blir facit för kontrollen i slutet.

Om service role-nyckeln eller databaslösenordet saknas: stanna och be Daniel lägga in det i `.env.local`. Gissa inte och skriv aldrig in nycklar i koden.

---

## Gör

### 1. Migrationer i repot
Allt schema skrivs som migrationsfiler i `supabase/migrations/` med Supabase CLI och körs mot projektet med `supabase db push`. Ingenting skapas för hand i Studio. Dela upp i några få filer i logisk ordning, till exempel typer, katalog, socialt, RLS och vyer.

Namn på tabeller och fält skrivs på engelska i `snake_case`. Kommentarer i SQL får vara på svenska.

### 2. Id och slug
- Primärnyckeln är `uuid` (`gen_random_uuid()`) i alla tabeller.
- Alla offentliga entiteter (organisationer, varumärken, produkter, kategorier, stilar, områden, samlingar, certifikat) får också `slug text unique not null`.
- **Seed sätter `slug` till dagens id från `data/`.** Lokalt sparad användardata (sparade produkter, egna samlingar) och appens rutter pekar då fortfarande rätt. Det är ett avsiktligt beslut, och det ska stå i rapporten.

### 3. Tabeller som ska byggas
Fältlistorna nedan är minimum. Följ `fas05-datamodell.md` för betydelsen. Använd Postgres-enumtyper för fasta värdelistor.

**Användare och företag**
- `profiles`: `id` (FK till `auth.users`, on delete cascade), `name`, `handle` (unique), `bio`, `avatar_url`, `is_public` (bool, default false), `is_kroona_admin` (bool, default false), `created_at`.
- `organizations`: `slug`, `name`, `profile_type` (`brand` · `store` · `secondhand`), `description`, `values_text`, `logo_url`, `initial`, `is_online`, `stores` (jsonb: lista med ort, som i dag), `sustainability_score` (smallint, null = "Ej redovisat"), `sustainability_initiatives` (text[]), `status` (`active` · `hidden`). Förbereds (nullable, ingen logik): `contact_email`, `org_number`, `billing` (jsonb), `commercial_mode` (`network` · `direct` · `none`, default `none`).
- `certifications`: `slug`, `name`, `issuer`, `explanation`.
- `organization_certifications`: `organization_id`, `certification_id` (sammansatt PK).
- `memberships` (förbereds): `user_id`, `organization_id`, `role` (`admin` · `member`), `created_at`, PK (user, org).
- `brands`: `slug`, `name`, `owner_organization_id` (nullable FK), `logo_url`, `description`, `aliases` (text[]). Förbereds: `ownership_verified_at`, `ownership_verified_by`.

**Katalog**
- `categories`: `slug`, `name`, `parent_id` (nullable, självrelation), `position`.
- `styles`: `slug`, `name`, `position`.
- `products`: `slug`, `name`, `brand_id`, `category_id` (ett löv), `style_id` (nullable), `gender` och `age_group` (nullable enums, samma värden som i `types/`), `description`, `material`, `country_of_origin`, `sustainability_score` (nullable), `sustainability_source` (enum, i 0.5 bara `self_reported`), `rating` och `review_count` (dummy, nullable), `first_seen_at`, `is_featured`, `source_group_id` (nullable), `status` (`active` · `hidden` · `merged`), `merged_into_id` (nullable FK till `products`), `created_at`, `updated_at`.
  Check: `merged_into_id` är satt om och endast om `status = 'merged'`.
- `product_images`: `product_id`, `url`, `position`, `aspect_ratio` (numeric).
- `variants`: `product_id`, `size`, `size_system`, `color`, `ean` (nullable, unique när satt), `image_url` (nullable). Varje produkt har minst en variant. Seed skapar en variant `standard` (storlek null) per produkt.
- `offers`: `product_id`, `variant_id` (nullable), `seller_organization_id`, `seller_item_id` (nullable), `condition_type` (`new` · `used`), `condition_grade` (`A`–`F`, nullable), `condition_text` (nullable), `price_mode` (`fixed` · `auction`, default `fixed`), `price_minor` (integer, ören), `currency` (char(3), default `SEK`), `stock` (`in_stock` · `low` · `out`), `shipping`, `url`, `last_seen_at`, `status` (`active` · `expired` · `error`).
  Checks: `condition_grade` är satt om och endast om `condition_type = 'used'`. `price_mode = 'auction'` bara för begagnat. `variant_id` krävs när `condition_type = 'new'`. Om `variant_id` är satt hör varianten till samma produkt (lös med trigger eller sammansatt FK, välj själv och motivera).
  **Ingen `source_id` än.** Den läggs till i steg D tillsammans med tabellen för källor.

**Taxonomi och urval**
- `areas`: `slug`, `name`, `description`, `image_url`, `position`.
- `area_categories` och `area_styles`: kopplingstabeller som ersätter `AreaFilter`.

**Samlingar, sparat och följningar**
- `collections`: `slug`, `name`, `description`, `cover_url`, `kind` (`collection` · `wishlist`), `owner_user_id`, `owner_organization_id`, `owner_is_kroona` (bool), `visibility` (`private` · `public`), `selection_mode` (`handpicked` · `rule`), `rule_brand_id`, `rule_style_id`, `created_at`.
  Checks: exakt en ägare. `wishlist` är alltid `private`. `rule` kräver precis en av `rule_brand_id` och `rule_style_id`, och `handpicked` kräver att båda är null. `kind` kan inte ändras efter att raden skapats (trigger).
- `collection_items`: `collection_id`, `product_id`, `position`, `added_at`, PK (collection, product).
- `saved_products`: `user_id`, `product_id`, `saved_at`, PK (user, product).
- `follows`: `user_id`, `target_type` (`brand` · `store` · `collection` · `area` · `person`), `target_id` (uuid), `created_at`, PK (user, type, id). Ingen FK på `target_id`, eftersom målet kan ligga i olika tabeller. Skriv det som kommentar i SQL.

Index på alla FK-kolumner och på de fält appen filtrerar på (`products.category_id`, `products.brand_id`, `products.style_id`, `offers.product_id`, `offers.seller_organization_id`, `follows.user_id`). `updated_at` sätts med trigger.

### 4. Åtkomstregler (RLS)
RLS ska vara påslaget på **alla** tabeller. Grundregeln är att bara service role (seed, Studio) skriver i katalogen.

| Tabell | Läsa | Skriva |
|---|---|---|
| organizations, brands, products, variants, product_images, offers | Alla (anon + inloggad). Organisationer och varumärken med `status = 'active'`. Produkter med `active` eller `merged` (så att en sammanslagen produkt kan peka vidare). Erbjudanden med `active` eller `expired`. | Ingen via API |
| categories, styles, areas, area_*, certifications, organization_certifications | Alla | Ingen via API |
| collections, collection_items | Publika samlingar: alla. Privata: bara ägaren (användaren, eller en medlem i ägarorganisationen via `memberships`) | Användaren får skapa, ändra och ta bort sina egna samlingar och rader. Organisationer och Kroona: ingen via API i 0.5 |
| saved_products, follows | Bara egna rader | Bara egna rader |
| profiles | Publika profiler och den egna | Den egna, utom `is_kroona_admin` (skydda med trigger eller kolumnrättigheter) |
| memberships | Egna rader | Ingen via API |

Skriv hjälpfunktionerna `is_org_member(org uuid)` och `is_kroona_admin()` som `security definer` med `set search_path = ''`. `is_kroona_admin()` används inte i någon regel än, men ska finnas så att Fas 1 kan bygga på den.

### 5. Vy för produktkortet
Skapa vyn `product_cards` med `security_invoker = true`. Den ska ge allt som `toCardProduct` behöver för att bygga dagens `Product` (läs `types/product.ts` och funktionen), till exempel slug, namn, varumärkets namn och slug, första bilden och dess proportion, lägsta nya pris, lägsta begagnade pris, antal begagnade erbjudanden, `is_new` (`first_seen_at` inom 30 dagar), hållbarhetsindex, betyg, kategori, stil, kön och åldersgrupp. Kolumnerna bestäms av vad kortet faktiskt behöver. Lägg inte till något i förväg.

### 6. Bilder till Supabase Storage
Lokala bilder och logotyper som `data/` refererar laddas upp till en publik bucket, `catalog`, med sökvägar som `products/<slug>/<n>.jpg` och `organizations/<slug>.png`. Tabellerna sparar den publika adressen. Filerna i `assets/` ligger kvar tills 87 är godkänd.

### 7. Seedskript
Skriv `scripts/seed.ts`. Det läser **direkt från `data/*.ts`** och skriver till Supabase med service role-nyckeln från `.env.local`. Ingen handskriven seed-SQL med kopierad data, eftersom `data/` är källan.

- Det ska gå att köra flera gånger utan dubbletter. Uppdatera på `slug` (upsert), eller töm katalogtabellerna först. Välj själv och motivera i rapporten.
- Översättningen följer tabellen "Så går dagens kod över" i datamodellen. Särskilt:
  - J.Lindeberg, Filippa K, Weekday, H&M och Lindex blir en organisation (`brand`) och ett varumärke som den äger. Nordic Nest och Royal Design blir `store`. Sonora, Ljusverket, Ekens Verkstad och Nordform blir oägda varumärken. Återbruket och Budrummet blir `secondhand`. Stämmer inte `data/` med detta: stanna och fråga.
  - `category` + `type` blir ett löv i kategoriträdet. Begagnat blir **ingen** kategori.
  - `isNewArrival: true` → `first_seen_at` = nu. Övriga → 60 dagar sedan.
  - `conditionNote` → `condition_text`, och ett rimligt `condition_grade` A–F. Lista dina val i rapporten.
  - Dagens `Person`-poster blir påhittade användare: skapa dem med `auth.admin.createUser` (e-post `<slug>@test.kroona.invalid`, slumpat lösenord som inte sparas) och en profil med `is_public = true`.
  - Kroonas samlingar och företagens samlingar seedas. Användarens egna samlingar, sparade produkter och följningar seedas **inte**, eftersom de ligger kvar lokalt i telefonen tills steg C.
  - Skapa två påhittade företagsanvändare med medlemskap (en `admin` och en `member`) i en av organisationerna, så att reglerna för medlemmar går att testa.
- Lägg in `npm run db:seed` i `package.json`.

### 8. Kontrollskript
Skriv `scripts/verify-db.ts` (`npm run db:verify`). Det ska skriva ut ✅ eller ❌ per kontroll och avslutas med felkod om något fallerar.

- Antal rader per tabell stämmer med facit från inventeringen.
- Varje produkt har minst en variant och minst en bild. Varje nytt erbjudande har en variant.
- `product_cards` ger en rad per aktiv produkt.
- **Som anon:** kan läsa produkter och publika samlingar. Kan **inte** skriva i `products`, kan **inte** läsa privata samlingar och kan **inte** läsa `saved_products`.
- **Som påhittad användare** (logga in med en testanvändare som skriptet skapar och tar bort): kan skapa och ta bort en egen samling och spara en produkt. Kan inte läsa en annan användares sparade produkter. Kan inte sätta `is_kroona_admin` på sig själv.
- Constraints: en önskelista med `public`, ett begagnat erbjudande utan skick och en samling med två ägare avvisas alla.

---

## Gör INTE

- Ändra något i appen (`app/`, `components/`, `hooks/`, `lib/`, `types/`). Det görs i 87.
- Bygga tabeller för steg D och E (källa, fältkälla, matchningskö, klick, konvertering, avvisad rapport). De får egna migrationer i sina steg.
- Bygga inloggning i appen eller förvalt följda (`defaultFollowed`). Det hör till steg C.
- Flytta användarens egen data (sparat, egna samlingar, följningar) från telefonen.
- Ta bort `data/` eller bilderna i `assets/`.
- Lägga service role-nyckeln någonstans där den kan hamna i appen eller i git.
- Skapa schema eller data för hand i Studio.

## Klart när

- [ ] `supabase db push` går igenom, och `supabase migration list` visar samma migrationer lokalt och i projektet.
- [ ] `npm run db:seed` går igenom två gånger i rad utan fel och utan dubbletter.
- [ ] `npm run db:verify` visar bara ✅.
- [ ] RLS är påslaget på alla tabeller i `public` (kontrollera mot `pg_tables.rowsecurity`). Supabases Security Advisor visar inga fel för de nya tabellerna.
- [ ] `git grep` hittar ingen service role-nyckel, och `.env.local` är gitignorerad.
- [ ] `tsc --noEmit` utan fel (skripten ska typkontrolleras).
- [ ] Committat och pushat.

## Rapportera

1. Vad som gjordes, migration för migration.
2. **Dina egna beslut**, i en lista (till exempel: check eller trigger för variant mot produkt, upsert eller tömning i seed, översättningen av skick till A–F, enumvärden). Daniel vill kunna säga emot.
3. Avvikelser mellan `data/` och datamodellen.
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
