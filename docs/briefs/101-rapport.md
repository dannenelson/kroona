# Rapport brief 101: fältkällor, rangordning och låsta fält

Klar 2026-12-04. Lokala commits var pushade först (`38f260b`).

## Vad som gjordes

### Databasen
| Migration | Innehåll |
|---|---|
| `20261204074653_field_sources.sql` | Tabeller, omräkning, lås, `model_unlink`, bakåtifyllnad |
| `20261204074850_field_sources_import.sql` | Rangordningen i inläsningen, fallback, regel 6 utan dolda säljare, fältkällor vid sammanslagning och delning |

- **`product_field_sources`:** en rad per produkt, fält och källa, med källans senaste värde.
  - Sort och rang: `lock` 1, `owner` 2, `retailer` 4, `seed` 5. Rang 3 är reserverad för DPP.
  - Dessutom `first_seen_at`, `updated_at` och, för lås, vem och varför.
  - Bara Kroona-admin läser.
- **`private.recompute_fields`** räknar fram produktens synliga värden.
  - Lägst rang vinner, och vid lika rang den som levererade först.
  - Fält utan källa behåller sitt värde.
  - Bilderna: den vinnande källans lista visas. Byts vinnaren tas bilderna bort och den nya listan köas (bildfasen återanvänder filer). Listorna jämförs som mängder.
- **`import_apply`:**
  - Varje rad sparar källans bidrag för namn, beskrivning, material, kategori och bilder, och därefter räknas produkten om. Det gäller både nya och befintliga produkter.
  - Ägaren (källans organisation äger varumärket) har rang 2, övriga rang 4.
  - Hållbarhetsindex sparas bara från ägaren.
  - Ett tomt värde tar bort källans bidrag för fältet.
  - Bilderna tas från källans första rad per produkt och körning (storlekar har en rad var, så att de inte skriver över varandra).
- **`import_finish`:** produkter som källan inte längre levererar (bara utgångna erbjudanden från den) tappar källans alla bidrag och faller tillbaka till nästa källa.
- **Lås:**
  - `field_lock(product, field, value, reason)` och `field_unlock(product, field)`, för Kroona-admin eller service role (samma kontroll som kön).
  - Kategori kan anges med slug och stil med namn.
  - Inläsningen sparar källans värde även för låsta fält, och loggar i `field_lock_deviations` när det skiljer sig från låset. Vyn `field_lock_report` visar låsen med avvikelser.
- **Seed:** `recompute_product_fields(ids)` (bara service role) gör seedens värden till rang 5 och räknar om. Ett lås på en dummyprodukt överlever därmed en ny seed.
- **Fynd från brief 99:**
  - Regel 6 kräver att kandidaten har ett aktivt erbjudande från en synlig organisation.
  - `model_unlink(product)` tar bort produkten ur modellen, och modellen när bara en produkt blir kvar.
- **Sammanslagning:** `match_merge` flyttar fältkällorna (utom där den kvarvarande redan har ett bidrag från samma källa) och räknar om. `match_split` flyttar tillbaka dem och räknar om båda.
- **Bakåtifyllnad, inga synliga ändringar:**
  - Dummyprodukterna fick 111 rader med rang 5.
  - HomeRoom- och Testbutiken-produkterna fick rader som återförsäljare, från den källa som levererade först (äldsta erbjudandet), med produktens `first_seen_at`.

### Edge Function och seed
- **`import-feed`** (deployad) skickar `sustainability_score` från kolumnen `kroona_sustainability`. Det är bara en överenskommelse för testdatan.
- **Ny dold organisation och källa, "Testmärket"** (`data/feedSources.ts`), som äger varumärket Testmärket. Seed skapar varumärket med `owner_organization_id`.
- **Mappning:** `Textil|kuddar-plader` är tillagd för Testbutiken och Testmärket.

### Testdata
- **`testbutiken-v3.csv`** fick kolumnen `kroona_sustainability` och raden `TB-9001`:
  - Testmärkets plaid, EAN `7350000000017`.
  - Återförsäljarens namn "Plaid Test", beskrivning och material Bomull.
  - Index 1,0, som ska ignoreras.
- **`testmarket-v1.csv`:** samma EAN (regel 2, samma produkt), ägarens namn "Plaid Ullmix", beskrivning och index 4,2, inget material.
- **`testmarket-v2.csv`:** samma rad utan beskrivning.
- **Ordning:** Testbutiken v1 → v2 → v3, sedan Testmärket v1 → v2.

**Resultat med testdatan:**
1. Efter Testbutiken v3 visade plaiden återförsäljarens namn, beskrivning och bild.
2. Efter Testmärket v1 vann ägarens namn, beskrivning, index och bild. Materialet låg kvar som Bomull.
3. Efter Testmärket v2 föll beskrivningen tillbaka till Testbutikens.

**Delad produkt:** B/O Snögubbe visar HomeRooms beskrivning (den som levererade först). Testbutikens bidrag finns sparat men vinner inte.

## Mina beslut
1. **Fältlistan:**
   - Namn, beskrivning, material, tillverkningsland, kategori, stil, kön, hållbarhetsindex och bilder.
   - Utvald, status, sammanslagning, modell, slug, betyg och Nyhet sätts bara av Kroona.
   - Filerna levererar i dag namn, beskrivning, material, kategori och bilder. Stil, kön och land kommer från seed eller ett lås tills en fil har dem.
2. **Varje källas värde sparas per fält.** Det är det som gör fallback möjlig. `docs/fas05-datamodell.md` (Spårbarhet och överstyrning) är uppdaterad.
3. **Att sluta leverera:** både ett tomt värde i raden och att produkten försvinner ur filen tar bort källans bidrag.
4. **Bilder:** hela listan från den vinnande källan, aldrig blandad.
   - Seedens lokala bilder har ingen rad (ingen källadress) och byts bara om en högre källa levererar bilder.
   - Bilder kan inte låsas.
   - Bara källans första rad per produkt och körning räknas, och listorna jämförs som mängder, så att produkter med flera storlekar inte laddar om bilder.
5. **Bakåtifyllnaden** sätter bara den källa som levererade först. Andra källors bidrag kommer in vid deras nästa körning, då med en senare tidpunkt, så att den första fortsätter att vinna.
6. **Testdatan:** en tredje dold källa, Testmärket, plus en rad i Testbutiken v3. Kolumnen `kroona_sustainability` är bara en överenskommelse för testdatan.

## HomeRoom-körningen
- **Första körningen i dag gav 5 nya produkter**, och 5 försvann ur filen (6 erbjudanden blev utgångna). HomeRooms fil hämtas direkt från Awin och hade ändrats sedan i går (43 747 → 43 682 rader), så urvalet bytte ut några produkter.
- **Samma körning ändrade 5 produkters texter**, eftersom HomeRoom hade rättat dem i sin fil: "Social Säng" → "Social säng", och nya beskrivningar för Social säng, Juna handduk och Fluffy pläd. Rangordningen gör att den vinnande källans ändringar nu följer med. Före brief 101 sattes texterna bara när produkten skapades.
- **En andra körning mot samma fil gav 0 nya produkter, 0 ändrade värden och 0 bilder att hämta.** Mekanismen i sig ändrar alltså inga synliga värden.
- **Följder i kontrollerna:**
  - `feed:verify` räknar urvalet på det som finns i filen nu (475 produkter, högst 25 per kategori). Produkter som försvunnit kontrolleras på att de har utgångna erbjudanden.
  - `db:verify` jämför Hem- och Följer-funktionerna med den gamla logiken bara för produkter med aktiva erbjudanden. Nyhet-kontrollen gäller bara produkter från första inläsningen; de 5 nya är Nyhet, som de ska.

## Verifiering
- `db push` och `migration list` stämmer.
- **`feed:verify`:** bara ✅. Ny sektion "Fältkällor och rangordning":
  - Ägarens namn och index vinner.
  - Återförsäljaren fyller material.
  - Fallback när ägaren slutade leverera beskrivningen.
  - En återförsäljare har aldrig ett indexbidrag.
  - Den som levererade först vinner på den delade produkten.
- **`db:verify`:** bara ✅. Ny sektion "Fältkällor och lås" (i en transaktion som rullas tillbaka):
  - Anon och vanliga användare kan inte låsa eller läsa.
  - Ett lås ändras inte av en inläsning, och avvikelsen loggas.
  - Upplåsning ger ägarens värde.
  - En återförsäljares index sparas inte.
  - Regel 6 föreslår inte den dolda Testbutikens "Bäddsoffa Los Angeles 3-sits".
  - `model_unlink` med två och med tre produkter i modellen.
  - Sammanslagning och delning flyttar fältkällorna (i `verify-match`).
  - Facit för varumärken är 10 (Testmärket).
- tsc är rent och Metro bygger. Edge Function `import-feed` är deployad.

## Lås och avvikelser i Studio
Öppna Supabase Studio › SQL Editor. Hämta produktens id med `select id, name from products where slug = '<slug>';`.

**Låsa ett fält** (värdet som JSON; kategori med slug, stil med namn):
```sql
select field_lock('<id>', 'name', '"Rätt namn"', 'Felstavat i filen');
select field_lock('<id>', 'category_id', '"fatoljer"', 'Felmappad');
select field_lock('<id>', 'sustainability_score', '4', 'Bekräftat av varumärket');
```
Låsbara fält: `name`, `description`, `material`, `country_of_origin`, `category_id`, `style_id`, `gender`, `sustainability_score`.

**Låsa upp** (rangordningens värde gäller igen):
```sql
select field_unlock('<id>', 'name');
```

**Se låsen och avvikelserna** (där en källa nu säger något annat än låset):
```sql
select * from field_lock_report order by seen_at desc nulls last;
```

**Se varifrån ett fält kommer:**
```sql
select field, kind, rank, value, first_seen_at from product_field_sources where product_id = '<id>' order by field, rank, first_seen_at;
```

**Ta bort en produkt ur sin modell:** `select model_unlink('<id>');`

## Fynd utanför uppgiften (inte åtgärdade)
- **HomeRoom rättar sina texter.** Med rangordningen följer ändringarna nu med vid varje inläsning (5 produkter i dag). Det är rätt enligt reglerna, men det betyder också att en ändring i HomeRooms fil syns i appen utan granskning.
- **Utgångna produkter syns inte i listorna**, men finns kvar och nås via en direkt länk (Produktdetalj visar dem utan aktiva erbjudanden). Det är som i brief 94, men urvalet kommer att byta produkter oftare nu när filen ändras.
- **Kategorin från en fil kan inte låsas bort från återförsäljarna** annat än med ett lås per produkt. En regel per källa och kategori vore en senare förbättring.
