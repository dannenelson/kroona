# Rapport brief 136: Delade önskelistor, del 1 (databas och åtkomstregler)

Klar 2026-12-18 i koden. Migrationen är skriven men inte körd. Kontrollerna för 136 i `db:verify` hoppas över (⚠️) tills du har kört den.

## Du behöver köra
```
npx supabase db push --remote --yes
npm run db:seed
npm run db:verify
```
Öppna sedan **Security Advisor** i Supabase och jämför med listan under "Security Advisor" nedan.

## Vad som gjordes
- **Migrationen** `supabase/migrations/20261218100000_shared_wishlists.sql`:
  - Önskemål på `collection_items`: `variant_id`, `quantity` och `note`.
  - Tabellerna `wishlist_links`, `wishlist_members`, `wishlist_reservations` och `notifications`, med RLS.
  - Policyn för mottagare på `collections`.
  - Funktionerna för ägaren, mottagaren och webben.
  - Notistriggrarna.
  - `merge_guest` med en spärr.
- **Seed** (`npm run db:seed`): Majas lista "Önskelista till födelsedagen" (slug `o-maja-onskelista`), med Oskar och Sara som mottagare. Listan har fyra rader:
  - Sneakers med antal 1, reserverade av Oskar.
  - Kavaj med antal 3, varav en reserverad av Sara.
  - Poncho med vald storlek.
  - En produkt som inte säljs längre.

  Listan har en aktiv länk. Den seedas bara när migrationen är körd.
- **Kontroller:** `scripts/verify-wishlists.ts` med fallen 1–15 och seedens lista, körs av `db:verify`.
  - `rowsFor` i verify-db räknar också medlemskap, reservationer och notiser när tabellerna finns.
  - Facit för `collections` och `collection_items` räknar bara vanliga samlingar. Seedens önskelista kontrolleras i verify-wishlists.
- **Dokument:** `fas05-datamodell.md`: avsnittet är markerat som byggt och har sex nya rader i "Tillägg vid bygget". `plan.md`: del 1 är klar.

## Kontroller
- **tsc och Metro (iOS-export):** gröna.
- **`db:verify`:** grön mot nuvarande databas. Raden "Delade önskelistor" visar ⚠️ INTE KONTROLLERAT, eftersom migrationen inte är körd.
- **Migrationen är provad lokalt** i en Postgres 17 i minnet (PGlite) med en förenklad kopia av `auth`, tabellerna och de befintliga policyerna. Alla fall 1–15 gick igenom där, liksom merge_guest-spärren, att bara `read_at` går att ändra på notiser och att länkar inte kan läsas direkt.
  - Ett fel hittades och rättades: i `merge_guest` krockade ett tabellalias med en variabel.
  - Fall 4 provades bara efter varandra lokalt. Riktigt samtidiga anrop (fem omgångar) körs först i `db:verify`.

## Beslut jag tog själv
1. **`wishlist_reserve` sätter det egna antalet.** Ett nytt anrop ersätter den egna reservationen i stället för att lägga till. Det passar en stegare i 137.
   - Svaren: `ok`, `taken`, `unavailable` (säljs inte längre) eller `denied`.
   - `denied` gäller ägaren, gäster, de som inte är mottagare och rader som inte finns. Alla får samma svar, så att ägaren inte kan skilja sin egen lista från någon annans.
   - Briefen nämnde bara `ok` och `taken`.
2. **`wishlist_state` ger ägaren och de som inte är mottagare en tom mängd.** Det är samma svar som för en lista som inte finns, och inget fel.
3. **`wishlist_join` kontrollerar token först.** En ogiltig länk ger `invalid` även för en gäst. En gäst med giltig länk får `guest` och `collection_id: null`, så att gästen inte får veta vilken lista det är förrän hen har loggat in.
4. **Ingen ny policy på `collection_items`.** Den befintliga radpolicyn ("Rader i synliga samlingar") följer redan läsrätten på `collections`, så mottagaren ser raderna via den nya policyn på listan. Uppdateringspolicyn "Ändra rad i egen samling" är kontrollerad: den kräver ägaren både i `using` och `with check`.
5. **Reservationernas FK har också `on update cascade`.** Annars skulle ägarens ändring av en rad misslyckas bara när raden är reserverad, och då skulle hon kunna lista ut reservationen.
6. **Önskemål i vanliga samlingar stoppas av en trigger**, inte av en check. En check kan inte läsa listans typ. Triggern trimmar också anteckningen, och en tom anteckning blir null.
7. **Radera konto som ägare:** en before delete-trigger på `auth.users` skriver notisen `wishlist_deleted` innan cascaden börjar, medan ägarens namn finns kvar. Sedan tar den bort reservationerna, så att triggern på `collections` inte skriver en notis till. `delete-account` behövde ingen ändring: den gör ett riktigt delete i `auth.users`, så triggern körs alltid.
8. **Tar ägaren bort hela listan blir det en notis per person** (`wishlist_deleted`), inte en per rad.
9. **`merge_guest` stoppar med 55000** också om gästen har notiser eller en delad lista, inte bara medlemskap och reservationer. Inget av det kan en gäst få, så det ska aldrig hända.
10. **Seedens produkt som inte säljs längre väljs vid seedningen:** första aktiva produkten utan aktivt erbjudande, i dag en av de inlästa. Ingen av seedens egna 20 produkter är utan erbjudande, och att sätta ett erbjudande till utgånget skulle ändra listmotorn och facit. Finns ingen sådan produkt hoppas raden över, med en varning.

## Avvikelser
- **Ny funktion `wishlists_shared_with_me()`**, som inte står i briefen. Mottagaren kan inte läsa en privat ägares profil, och "Delat med mig" i 137 behöver ägarens namn och avatar. Funktionen ger också den aktiva länken, för mottagarens Dela (11c.8). Ta ställning: behåll den, eller lös det på annat sätt i 137.
- **`wishlist_reserve` har fyra svar** i stället för två (se beslut 1).
- **`shared_wishlist` ger `null`** för en okänd eller återkallad länk, i stället för ett tomt objekt. Båda fallen ger samma svar.
- **Notisernas payload innehåller också `collection_id`**, så att appen kan öppna listan från notisen.
- **`notifications.type` är text med en check**, inte en enum. Det gör nya typer lättare att lägga till senare.

## Security Advisor
Jag kan inte köra den förrän migrationen är körd. Förväntat:
- **Varningar om security definer-funktioner som går att anropa** (`wishlist_*`, `wishlists_shared_with_me`, `shared_wishlist`, `private.is_wishlist_member`): avsiktligt, enligt briefen och samma mönster som `profile_is_public`. Bara `shared_wishlist` är öppen för anon.
- **RLS på men ingen policy** för `wishlist_links`: avsiktligt (briefen), bara funktionerna läser tabellen.
- Allt annat är nytt och bör tas upp.

## Oklart / Inte provat
- **Riktig samtidighet (fall 4)** är inte provad mot Supabase förrän du kör `db:verify` efter migrationen.
- **Security Advisor** efter migrationen.
- **Seedens lista** är inte körd mot databasen.
- **Prestanda:** `wishlist_reserve` låser en rad. Det bör inte märkas med få mottagare, men det är inte mätt.

## Testlista för Daniel
1. Kör de tre kommandona ovan. `db:verify` ska sluta med "Alla kontroller gick igenom" och ha en grön rad för varje fall 1–15 under "Delade önskelistor (brief 136)", plus raden för seedens lista.
2. Titta särskilt på fall 4 ("en ok och en taken, varje gång"), fall 6 (ägarens svar identiska) och fall 15 (radera konto).
3. Öppna Security Advisor och jämför med listan ovan.
4. Valfritt i SQL-editorn: `select public.shared_wishlist(token) from public.wishlist_links where revoked_at is null;` ska visa Majas lista med fyra rader och ingen reservation.
5. Ta ställning till `wishlists_shared_with_me` och de fyra svaren från `wishlist_reserve` innan 137 skrivs.

## Tillägg 2026-12-18: db:seed stoppade efter migrationen

**Felet:** `upsert variants: permission denied for schema private`.

**Orsaken kommer från brief 109, inte från 136.** Triggern `variants_parse_size` körs med den anropandes rättigheter och slår upp `private.category_group` och `private.parse_size`. service_role har ingen USAGE på `private`; bara anon och authenticated har den. Varje skrivning i `variants` med secret key stoppas därför. Det gäller även en upsert med samma värden, eftersom triggern körs vid uppdatering av `size`.
- Seeden har troligen inte körts sedan migrationen för 109 (2026-12-07). Det syntes först nu.
- **Triggrarna från 136 är inte inblandade.** Jag provade insert, update och delete på `collection_items` som service_role, och alla gick igenom. Kopplingen `collection_items_variant_product_fkey` påverkar inte heller.
- Ingen annan trigger i `private` körs med den anropandes rättigheter och slår upp något i `private`.

**Rättelse:** ny migration `20261218120000_variants_parse_size_definer.sql`, en rad: `alter function private.variants_parse_size() security definer`.
- **Triggerfunktionen körs som sin ägare.** Den kan inte anropas direkt: en triggerfunktion går bara att köra som trigger, och execute är redan återkallat. search_path är tom, och funktionen läser bara produktens kategori.
- **service_role får inga nya rättigheter.**
- **Reglerna för reservationer är orörda.**
- Provad lokalt (PGlite): som service_role stoppade samma upsert före rättelsen och gick igenom efter den. Ett direkt anrop av funktionen nekas fortfarande.

**Ny kontroll i db:verify** (under "Storlek och mått"): "service role kan skriva varianter som seeden gör". Den gör samma upsert som seeden med secret key, med samma värden, och kontrollerar att storleken tolkas likadant efteråt.
- I dag är den röd (❌ permission denied for schema private), tills du har kört migrationen. Därför är `db:verify` röd på just den raden.

**Kontroller:**
- **tsc:** grön.
- **db:verify:** allt grönt utom den nya raden (väntat, se ovan).
- **Kontrollerna för 136** körs nu mot den migrerade databasen, och fall 1–15 är gröna. Fall 4 gav "ok + taken" i alla fem omgångarna med samtidiga anrop.
- **Seedens lista** visar ⚠️ tills seeden har gått igenom.

**Du behöver köra:**
```
npx supabase db push --remote --yes
npm run db:seed
npm run db:verify
```
Efter det ska `db:verify` vara helt grön, inklusive raden för seedens delade önskelista.

## Tillägg 2 (2026-12-18): seedens delade önskelista blev bara till hälften

**Antagandet stämde inte helt, så rättelsen är en annan än den du föreslog.** Seeden stannade mycket riktigt på steget `länk`. Men felet var `permission denied for function new_wishlist_token`, inte `permission denied for schema private`.
- Standardvärdet pekar på funktionen direkt, så schemat slås inte upp, och USAGE på `private` spelar ingen roll här. Det som saknas är EXECUTE: den är återkallad från public och ges till ingen. Jag bekräftade det som service_role i en transaktion som rullades tillbaka.
- Att bara ge USAGE skulle därför inte rätta felet. Att ge EXECUTE på funktionen hade varit en ny rättighet, och det ville du inte.

**Rättelse:** ny migration `20261218140000_wishlist_token_default.sql`.
- **Standardvärdet för `wishlist_links.token` räknas fram direkt** med `extensions.gen_random_bytes(16)`, som alla roller redan kan anropa. Värdet är detsamma som förut: 128 bitar, base64url, 22 tecken.
- **`private.new_wishlist_token()` tas bort**, eftersom inget längre använder den.
- **Ingen roll får nya rättigheter.** service_role får varken USAGE eller EXECUTE.
- Rättelsen för `variants_parse_size` ligger kvar, och reglerna för reservationer är orörda.
- **Provad lokalt (PGlite):**
  - service_role skapar en länk direkt med en token på 22 tecken.
  - Hela fall 1–15 går fortfarande igenom.
  - Testmiljön har nu BYPASSRLS för service_role, som i Supabase.

**Seeden avbryter vid fel.** Varje steg går genom `check`, som kastar ett fel. Felet skrivs då ut och processen avslutas med kod 1. Seeden avbröt alltså redan förra gången, men raderna i listan hade hunnit skrivas.
- Nytt: tydligare utskrift, "❌ db:seed avbröts. <steg>: <fel>", och att inget efter steget har körts.
- Två läsningar i önskelistans steg gick inte genom `check` och gör det nu.
- Kontrollen om migrationen är körd hoppade tyst över listan vid alla fel. Nu hoppar den bara över när tabellen saknas, och andra fel avbryter.
- **Kontrollerat** genom att köra seeden med en ogiltig nyckel. Den skrev "❌ db:seed avbröts. ladda upp products/1/1.jpeg: Invalid Compact JWS" och avslutades med kod 1, utan att något skrevs.

**Ny kontroll i db:verify** (under "Delade önskelistor"): service role skapar en länk direkt i `wishlist_links` som seeden gör, kontrollerar token och tar sedan bort länken.
- I dag är den röd ("permission denied for function new_wishlist_token"), tills du har kört migrationen.

**Kontroller:**
- **tsc:** grön.
- **db:verify:** två röda rader, båda väntade:
  - den nya kontrollen för länken;
  - seedens lista (`members 0, links 0`).
- Kontrollen för varianter från förra tillägget är nu grön.

**Du behöver köra:**
```
npx supabase db push --remote --yes
npm run db:seed
npm run db:verify
```
Efter det ska `db:verify` vara helt grön. Seeden gör om listan från början, så halva listan från förra körningen behöver inte städas bort för hand.
