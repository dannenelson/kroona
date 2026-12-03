# Rapport brief 99: modeller (färger) och matchningskön

Klar 2026-12-03. Lokala commits var pushade först (`6e8ba06`).

## Vad som gjordes

### Migrationer
| Migration | Innehåll |
|---|---|
| `20261203132411_models_and_match_queue.sql` | Modeller, matchningskön, besluten, "Finns även i" |
| `20261203132552_import_rules_4b_6.sql` | Regel 4b och regel 6 i `import_apply` |
| `20261203132728_match_rule_by_source_group.sql` | Beslutet gäller raden i källan |
| `20261203132815_match_rule_survives_delete.sql` | Beslutet finns kvar om den nya produkten raderas |

- **Modeller:**
  - `product_models` (varumärke, namn utan färg, `link` = `auto`/`admin`) och `products.model_id`.
  - Bakåtifyllnaden gav **60 modeller med 161 HomeRoom-produkter**.
- **Regel 4b i `import_apply`:** samma källa, samma varumärke och samma namn, men den nya färgen finns inte på produkten. Det ger en ny produkt i samma modell (modellen skapas om den saknas). Inget förslag.
- **Regel 6 i `import_apply`:** ingen träff i 1–5 eller 4b, och samma varumärke finns från en annan källa med namnlikhet ≥ 0,5. Då skapas den nya produkten (syns direkt) och ett förslag för den bästa kandidaten. `import_runs.would_queue` räknar nu antalet skapade förslag (kommentaren på kolumnen är uppdaterad).
- **`match_suggestions`:**
  - Fält: ny produkt, kandidat, typ (`same_product`/`same_model`), poäng, underlag (`basis`: namnlikhet, kategori, pris och färger), status, körning, källa och grupp-id, vem som beslutade och när.
  - Ett par föreslås högst en gång.
  - Regel 6 föreslår aldrig samma kandidat igen för samma rad i källan, även om produkten har raderats och kommit tillbaka.
  - Bara Kroona-admin kan läsa.
- **`match_merges`:** det som behövs för att dela (id för allt som flyttades och kopior av rader som togs bort som dubbletter).
- **Besluten** (`security definer`, bara Kroona-admin, service role eller en direkt anslutning som Studio):
  - `match_merge(suggestion)`: den nya produkten slås in i kandidaten. Erbjudanden, varianter, bilder, källgrupper, certifikat, sparade produkter och samlingsrader flyttas. Den gamla slugen leder vidare. Den gamla produkten får `merged`.
  - `match_link_model(suggestion)`: båda kopplas till samma modell (`admin`). Hade båda en modell blir de en.
  - `match_reject(suggestion)`.
  - `match_split(product)`: gör om den senaste sammanslagningen där produkten ingår.
  - Alla kör `refresh_product_list()`.
- **`product_model_siblings(slug)`:** modellens andra synliga produkter (slug, färger, tumnagel, pris), cirka 1 ms. Den används inte i appen än.
- **Uppskjutbar nyckel:** `offers_variant_product_fkey` är nu `deferrable` (fortfarande `initially immediate`), så att en variant och dess erbjudanden kan flyttas i samma transaktion.

### Appen
- **`fetchProducts({ slugs })`:** slugs som inte hittas slås upp i `product_slug_redirects`, och produkten de leder till hämtas.
- Produktdetalj för en sammanslagen produkt (gammal slug) visar därför den den slogs ihop med. Det gäller även gamla dummyslugs i arkivet, som följs hela vägen. Inget annat ändras.

### Testdata
- **`supabase/fixtures/feeds/testbutiken-v3.csv`** = v2 plus fyra rader:
  - Regel 4b: `TB-7001`/`TB-7002`, "Pall Test" i Svart och Vit.
  - Regel 6, samma produkt: `TB-8001`, "AC Design Furniture - Bäddsoffa Los Angeles 3-sits", Grå, utan EAN.
  - Regel 6, samma modell: `TB-8002`, "Bäddsoffa Los Angeles" i Gul, en färg HomeRoom inte har.
- **Mappning:** `Soffor|soffor` är tillagd i Testbutikens kategorimappning (HomeRooms är orörd).
- **Ordning:** `feed:verify` förutsätter nu v1 → v2 → v3.

## Mina beslut
1. **Regel 4b:** "samma namn" är exakt samma rensade namn (gemener) hos samma källa. Färgen avgör: finns den nya färgen inte på den befintliga produkten blir det samma modell. Produkter med samma namn som delar färg med en annan i modellen (t.ex. två grå doftljus Fraga) ingår också i modellen.
2. **Samma namn och samma färg inom en källa** blir egna produkter utan modell och utan förslag. I HomeRooms fil är det olika storlekar eller längder: Duschstång 20 mm, Akustikpanel 2-pack, Ines pall och Industrivägg.
3. **Likhetspoängen:**
   - Namn (`pg_trgm`-likhet efter rensning av färgord och mått) väger 0,6.
   - Samma kategori 0,15, samma rotkategori 0,05.
   - Pris inom ±25 %: 0,15.
   - Samma färg: 0,10.
   - Tröskel för namnlikhet: 0,5.
   - Typen blir `same_model` när båda har färg och färgerna skiljer, annars `same_product`. Ett förslag per ny produkt (den bästa kandidaten).
4. **Vid sammanslagning blir den befintliga produkten (kandidaten) kvar.**
   - Varianter med samma EAN, eller samma storlek och färg, slås ihop: erbjudandena flyttas och dubbletten tas bort (sparas).
   - Bilder med samma källadress hoppas över.
   - Sparade produkter och samlingsrader som redan finns på den kvarvarande tas bort (sparas).
   - Följningar pekar aldrig på produkter och påverkas inte.
5. **Delning** gäller den senaste sammanslagningen per produkt. Erbjudanden som en senare inläsning har lagt på den kvarvarande produkten (via den flyttade källgruppen) flyttas inte tillbaka.
6. **Beslutet som regel:** både paret och raden i källan (`source_id` + `source_group_id`) räknas. Raden behövs för att en produkt som försvinner och kommer tillbaka får ett nytt id. Ett förslag finns därför kvar även om den nya produkten raderas (`product_id` blir `null`).
7. **Testdatan** ligger i v3 av den dolda Testbutiken. Allt syns bara i databasen, inte i appen. En ny källa hade krävt en egen organisation, mappning och seed.
8. **Besluten provas i `db:verify` i en transaktion som rullas tillbaka**, så att Testbutikens två förslag står öppna till nästa körning.

## Antal efter körningarna
- **Modeller:** 61. Det är 60 HomeRoom-modeller (161 produkter) och "Pall Test" hos Testbutiken (2 produkter).
  - Exempel: Bäddsoffa Los Angeles (Grå, Grön, Rosa), Stol Zara (Blå, Grön, Rosa), Set med 3 Vaser Nona (Flerfärgad, Grå, Vit), Kontorsstol Laura (Brun, Grå) och Fåtölj med fotpall Lexus (Beige, Grå).
- **Förslag:** 2, båda öppna:

  | Ny produkt | Kandidat | Typ | Poäng | Namnlikhet |
  |---|---|---|---|---|
  | `ac-design-furniture-baddsoffa-los-angeles-3-sits` (Grå, Testbutiken) | HomeRooms grå Los Angeles | `same_product` | 0,889 | 0,815 |
  | `ac-design-furniture-baddsoffa-los-angeles-4` (Gul, Testbutiken) | HomeRooms grå Los Angeles | `same_model` | 0,900 | 1,0 |

- **HomeRoom:** en ny körning gav 0 nya produkter och 0 förslag.

## Verifiering
- `db push` och `migration list` stämmer.
- **`feed:verify`:** bara ✅. Nya kontroller:
  - Regel 4b ger en modell utan förslag.
  - Regel 6 ger `same_product` respektive `same_model` mot HomeRoom.
  - HomeRooms färgsyskon har modeller och inga förslag.
- **`db:verify`:** bara ✅ (körd två gånger). Ny sektion "Matchningskön (brief 99)":
  - Anon och vanliga användare kan inte besluta i eller läsa kön.
  - `match_merge` flyttar erbjudanden, varianter, bilder, källor och användardata, och den gamla slugen leder vidare.
  - `match_split` återställer allt.
  - `match_link_model` kopplar.
  - `match_reject`: samma förslag kommer inte tillbaka när raden läses in igen (produkten raderas och läses in på nytt med `import_apply`).
  - Appen: en sammanslagen produkts slug visar produkten den slogs ihop med.
- tsc är rent och Metro bygger.

## Instruktion: gå igenom kön i Studio
Öppna Supabase Studio › SQL Editor (projektet Kroona). Studio kör som databasägaren och får besluta.

**1. Öppna förslag**, bäst först:
```sql
select s.id, s.kind, s.score,
       n.name as ny, n.slug as ny_slug, src.slug as ny_kalla,
       c.name as kandidat, c.slug as kandidat_slug,
       s.basis
from match_suggestions s
join products n on n.id = s.product_id
join products c on c.id = s.candidate_id
left join sources src on src.id = s.source_id
where s.status = 'open'
order by s.score desc;
```
`basis` visar namnlikheten, kategorin, priserna och färgerna. Jämför gärna produkterna i appen med `/product/<slug>`.

**2. Besluta** ett förslag i taget, med `id` från listan:
```sql
select match_merge('<id>');       -- samma produkt: slå ihop (kandidaten blir kvar)
select match_link_model('<id>');  -- samma modell, annan färg: koppla ihop
select match_reject('<id>');      -- olika produkter: stäng, föreslås inte igen
```

**3. Ångra en sammanslagning:**
```sql
select match_split('<produktens id>');  -- id för den kvarvarande eller den sammanslagna
```
Se tidigare sammanslagningar med `select * from match_merges order by created_at desc;`.

**4. Se en modells färger:** `select product_model_siblings('<slug>');`

## Fynd utanför uppgiften (inte åtgärdade)
- **Kandidater från en dold källa:** regel 6 kan också hitta kandidater hos en dold säljare. Inget förslag syns för vanliga användare, men en admin kan få förslag mellan en synlig och en dold produkt.
- **"Finns även i":** `product_model_siblings` ger färgerna som en lista per produkt. Varianterna har färgen per storlek, så en produkt kan i sällsynta fall ha flera färger.
- **Exempel som kan vara olika modeller:** "Stol Zara" Rosa finns i två artiklar med olika pris (1 599 och 1 919 kr) och ligger nu i samma modell. Är det olika modeller kan de delas upp med en enkel uppdatering av `model_id`, men det finns ingen funktion för det än.
