# Brief 136: delade önskelistor, del 1 (databas och åtkomstregler)

*Från Claude (designtråden), 2026-12-18. Beslut i `spec-forslag.md` K (Daniel 2026-12-15 och 2026-12-18), design i `wireframes.md` §11, riktning i `fas05-datamodell.md` › Delade önskelistor. Fas 0.5, före lansering. Del 1 av fyra: databasen här, sedan appen (137), webbsidan på kroona.com (138) och länken genom installation (139).*

**Mål:** allt som delning och reservation behöver i Supabase, med åtkomstregler som gör att ägaren aldrig kan se en reservation, och tester som visar det. Inget i appen ändras i den här briefen.

## Läs först
- `fas05-datamodell.md` › Delade önskelistor (tabeller, regler, vad som händer vid ändringar).
- `wireframes.md` §11 (vad appen och webben ska kunna visa).
- Befintligt: `collections` (`kind`, `collections_wishlist_private_check`), `collection_items` (primärnyckel `collection_id, product_id`, ingen egen id), policyerna i `20261201135511_rls.sql` och `20261202105106_guest_limits_private_profiles.sql`, `merge_guest` och Edge Function `delete-account`.

## Gör

### 1. Önskemål per rad
Lägg till tre kolumner på `collection_items`:
- `variant_id`: valfri, FK till `variants` med `on delete set null`.
- `quantity`: 1–10, standard 1.
- `note`: valfri, högst 140 tecken efter trim.

Gör tre kontroller:
- Varianten hör till radens produkt.
- Kolumnerna får bara ha andra värden än standard när samlingen är en önskelista (trigger eller check via funktion, välj det enklaste som håller).
- Bara ägaren kan ändra dem. Det sköts redan av "Ändra rad i egen samling"; verifiera det.

### 2. Delningslänk
Tabellen `wishlist_links` har kolumnerna:
- `id`
- `collection_id` (FK, cascade)
- `token`, unik. Minst 128 bitar från `gen_random_bytes`, kodad URL-säkert (base64url eller base62, ca 22 tecken).
- `created_at`
- `revoked_at`

Högst en aktiv länk per lista (partiellt unikt index där `revoked_at is null`). RLS är på, och inga policyer ger direkt åtkomst: allt går via funktionerna nedan.

### 3. Mottagare
Tabellen `wishlist_members` har kolumnerna:
- `collection_id` (FK, cascade)
- `user_id` (FK `auth.users`, cascade)
- `link_id`
- `joined_at`

Primärnyckeln är `(collection_id, user_id)`. RLS:
- En mottagare läser sina egna rader.
- Ägaren läser raderna för sina listor (namn och avatar hämtas via funktion).
- Ingen direkt insert, update eller delete.

### 4. Reservationer
Tabellen `wishlist_reservations` har kolumnerna:
- `collection_id`
- `product_id`
- `user_id`
- `quantity`
- `created_at`

FK till `collection_items (collection_id, product_id)` med cascade, och till `auth.users` med cascade. Primärnyckeln är `(collection_id, product_id, user_id)`.

RLS: en användare läser bara sina egna rader. Inga direkta skrivningar. Ägaren får aldrig läsa något, inte heller via en vy.

### 5. Läsning för mottagare
Lägg till en policy på `collections` och `collection_items` som låter en mottagare (rad i `wishlist_members`) läsa en delad önskelista och dess rader. Använd en `security definer`-hjälpare i `private` (`private.is_wishlist_member(collection_id)`), i samma mönster som `profile_is_public`.

### 6. Funktioner
Alla är `security definer` med `search_path = ''`, och användaren läses ur JWT:n. De tar aldrig emot ett användar-id.

**Ägaren**, bara för egna önskelistor:
| Funktion | Gör | Returnerar |
|---|---|---|
| `wishlist_share_link(collection_id)` | Skapar en länk om ingen aktiv finns | Den aktiva tokenen |
| `wishlist_rotate_link(collection_id)` | Återkallar den aktiva länken och skapar en ny. Mottagarna ligger kvar | Den nya tokenen |
| `wishlist_stop_sharing(collection_id)` | Återkallar länken, tar bort alla mottagare och deras reservationer, utan notis | – |
| `wishlist_members_list(collection_id)` | – | Mottagarnas id, visningsnamn, avatar och när de gick med. Inga reservationer |
| `wishlist_remove_member(collection_id, user_id)` | Tar bort mottagaren och hennes reservationer, utan notis | – |

**Mottagaren:**
- `wishlist_join(token)` returnerar `{ status, collection_id }`. Status:
  - `joined` eller `already`
  - `owner`: ägaren själv, läggs inte till
  - `guest`: anonymt konto, läggs inte till
  - `invalid`: okänd eller återkallad token
- `wishlist_leave(collection_id)` tar bort medlemskapet och de egna reservationerna.
- `wishlist_state(collection_id)` returnerar per rad: `product_id`, `quantity`, `reserved_total`, `reserved_by_me`. Funktionen nekar ägaren, och svaret för ägaren får inte gå att skilja från en lista som inte finns.
- `wishlist_reserve(collection_id, product_id, quantity)`:
  - Låser raden (`for update`) och kontrollerar att det som är ledigt räcker.
  - Returnerar `ok` eller `taken`.
  - Nekar ägaren, en gäst, en icke-mottagare och en produkt som inte säljs längre.
- `wishlist_unreserve(collection_id, product_id)` tar bort den egna reservationen.

**Webben och gästen:**
`shared_wishlist(token)` får anropas av anon. Den returnerar:
- ägarens visningsnamn
- listans namn
- raderna i listans ordning, med önskemål (storlek som etikett, antal, anteckning), kortdata som appens produktkort (slug, märke, namn, tumnagel, pris)
- för köplänken: det billigaste aktiva erbjudandets id och säljarens namn
- produkter som inte säljs längre, märkta, utan erbjudande

Den returnerar aldrig reservationer eller mottagare. En okänd eller återkallad token ger samma tomma svar.

### 7. När ägaren ändrar något
Gör det med triggrar på `collection_items` och `collections`, så att det gäller oavsett hur ändringen görs:
- **Rad tas bort, eller listan tas bort:** reservationerna försvinner via cascade. Före det skrivs en notis till var och en som reserverat. Använd en `before delete`-trigger, eftersom listans namn och produktens namn behövs i notisen.
- **Antalet sänks under det reserverade:** reservationerna tas bort med senaste först tills summan ryms, och de berörda får en notis.
- **Storleken byts:** reservationerna ligger kvar och de som reserverat får en notis.
- Ägaren får aldrig någon notis eller något svar som avslöjar detta.

### 8. Notiser (bara tabellen)
Tabellen `notifications` har kolumnerna:
- `id`
- `user_id` (FK, cascade)
- `type`, som text eller enum: `wishlist_item_removed` · `wishlist_quantity_reduced` · `wishlist_size_changed` · `wishlist_deleted`
- `payload` (jsonb: ägarens namn, listans namn, produktens namn och slug, ny storlek, antal borttagna)
- `created_at`
- `read_at`

RLS:
- En användare läser och markerar som läst bara sina egna notiser.
- Inga inserts från klienten; triggrarna skriver.

Appen läser inte tabellen än. Det görs i 137.

### 9. Konton
- **Radera konto:** medlemskap, reservationer och notiser tas bort via cascade. Ägarens listor tas bort som förut, och notisen till dem som reserverat skrivs av triggern i punkt 7. Kontrollera att `delete-account` inte går förbi triggern.
- **`merge_guest`:** en gäst kan inte vara mottagare eller ha reservationer. Lägg ändå en kontroll som stoppar sammanslagningen med ett tydligt fel om det skulle finnas rader, så att inget tappas tyst.

### 10. Migration
- Skriv migrationen eller migrationerna men kör dem inte.
- Daniel kör dem själv, med ett kommando per rad i rapporten.
- Uppdatera `db:seed` med en påhittad delad önskelista. Ägare är en dummyperson, och mottagarna är två andra dummypersoner. Listan ska ha:
  - en reserverad rad
  - en rad med antal 3 där en är reserverad
  - en rad med vald storlek
  - en produkt som inte säljs längre

## Inte
- Inget i appen: inga skärmar, inga sheets och ingen notislista (137).
- Ingen webbsida och ingen `/o/`-route (138).
- Inga universal links, ingen urklippskontroll och ingen Install Referrer (139).
- Ingen push.
- Ingen "köpt"-status, och inget som visar vem som reserverat (idébanken).
- Ingen spärr på `go` via GET. Den är en egen punkt i plan.md men behövs före 138.

## Kontroll
`db:verify` ska täcka minst de här fallen:

**Delning**
1. Ägaren skapar en länk. Det andra anropet ger samma token. Rotera ger en ny, och den gamla blir `invalid`.
2. En mottagare går med (`joined`), och gör det igen (`already`).
3. Ägaren använder sin egen länk (`owner`). En gäst (`guest`). En återkallad länk (`invalid`).

**Reservationer**
4. Två mottagare reserverar samma rad med antal 1 samtidigt: en får `ok` och en får `taken`. Testa med två parallella anrop.
5. Antal 3: 2 + 1 går, men 2 + 2 nekas.
6. Ägaren kan inte läsa någon reservation via:
   - en select på tabellen
   - `wishlist_state`
   - selects på `collection_items` och `collections`
   - någon av ägarfunktionerna

   Svaren ska vara identiska före och efter en reservation.
7. En mottagare ser andras reservationer bara som antal, aldrig ett användar-id.
8. En icke-mottagare kan varken läsa listan eller reservera.

**Webben**
9. `shared_wishlist` som anon visar listan utan reservationer. En återkallad token ger tomt svar.

**Ändringar och konton**
10. Ägaren tar bort en reserverad rad: reservationen försvinner och notisen skrivs.
11. Ägaren sänker antalet: senaste reservationen tas bort, och notis skrivs.
12. Ägaren byter storlek: reservationen ligger kvar, och notis skrivs.
13. Sluta dela och ta bort mottagare: medlemskap och reservationer försvinner, utan notis.
14. Önskemål på en vanlig samling nekas. En variant från en annan produkt nekas. En anteckning över 140 tecken nekas.
15. Radera konto som mottagare: inga rader blir kvar. Som ägare: notiserna skrivs.

**Övrigt**
- tsc, Metro och `db:verify` ska vara gröna.
- Kör Security Advisor efter migrationen. Gå igenom nya varningar i rapporten.

## Docs
- `fas05-datamodell.md`: avsnittet Delade önskelistor från "riktning" till byggt, med de namn som valdes. Rader i "Tillägg vid bygget".
- `plan.md`: punkten Delade önskelistor, del 1 klar.

Rapport: `docs/briefs/136-rapport.md`.
