# Rapport brief 94: produktfil in, HomeRoom via Awin och kategoriträdet

HomeRooms riktiga fil (43 716 rader) läses in med samma flöde som en riktig återförsäljare ska använda, med 25 produkter per kategori, och syns i appen under det nya kategoriträdet.

**Klart när:**
- ✅ `supabase db push`, och `migration list` stämmer lokalt och i projektet (17 migrationer, inga avvikelser).
- ✅ `db:seed` två gånger i rad.
- ✅ HomeRoom två gånger, där den andra gav 0 nya produkter.
- ✅ Testbutiken v1 och sedan v2.
- ✅ `feed:verify` (19 kontroller) och `db:verify` med bara ✅.
- ✅ tsc utan fel, och Metro startar utan nya varningar.
- ✅ Allt committat och pushat.

## 1. Vad som gjordes

### Migrationer (`a9abb30`, `010a133`)

**Nya tabeller** (RLS på, ingen åtkomst för klienten):
- `sources`.
- `import_runs`, `import_errors` och `import_staging`.
- `category_mappings` och `category_google_ids`.
- `product_sources`: grupp-id per källa, ersätter `products.source_group_id`.
- `import_image_queue`.

**Ändringar i befintliga tabeller:**
- `offers.source_id` och `offers.merchant_url`, med en unik regel på (källa, säljar-id).
- `product_images.source_url`, unik.
- `variants.mpn`.

**Övrigt:**
- Privat bucket `feeds`.
- Vyn `product_cards` är borttagen.
- Funktionerna `import_select`, `import_apply` och `import_finish` kan bara köras med service role.

### Kategoriträdet
- **Hela trädet** (55 kategorier, med position och Google-id) ligger i `data/categoryTree.ts`, och seed läser det.
- **Befintliga kategorier** med samma slug fick behålla sitt id och flyttades in i trädet: `klader`, `mobler`, `elektronik`, `teknik`, `bord`, `belysning`, `textil` och `dekor`.
- **Fyra gamla kategorier ersattes:** `stol` → `stolar`, `soffa` → `soffor`, `förvaring` → `forvaring` och `matta` → `mattor`. Dummyprodukterna och områdena flyttades, och de gamla kategorierna togs bort.
- **Områdena visar samma produkter som förut.** Det har jag jämfört för alla sex.
- **Rotkort:** Mode, Hem & inredning och Elektronik, plus Begagnat.
- **Appen:**
  - Kategorier och områden tar med alla nivåer under en kategori, och Kategorivyn fungerar på varje nivå.
  - Roten räknas ut genom att gå upp till tre led.
  - Katalogens ordning (utvalda först, sedan nyast, sedan namn) ersätter `bySlug`.
  - Erbjudanden från en källa slås ihop till ett per säljare.
  - Etiketterna heter Mode och Hem & inredning.
  - En produkt utan stil ger ingen tom stilpill.
  - Dialogen får högst 120 produkter i systemprompten.

### Organisation och källor
- Seed lägger in Homeroom (`network`, initialen H), Testbutiken (`direct`), källorna `homeroom-awin` och `testbutiken`, och kategorimappningen.
- Hemligheten `AWIN_HOMEROOM_FEED_URL` är satt i projektet via en tillfällig fil i scratchpad, som togs bort direkt.

### Edge Function `import-feed`
Funktionen arbetar i steg, och varje anrop gör en avgränsad del:

| Steg | Vad det gör |
|---|---|
| `start` | Hämtar filen och sparar den strömmande till `feeds`. |
| `scan` | 4 000 rader per anrop: kontroll, kategorimappning och mellanlagring. |
| `select` | Urvalet i SQL. |
| `load` | 6 000 rader per anrop. Bara de valda raderna normaliseras och skrivs med `import_apply`. |
| `finish` | Utgångna erbjudanden. |
| `images` | 12 bilder per anrop till `catalog`. |

Matchningen följer regel 1–5, och regel 6 räknas bara. Behörigheten är projektets hemliga nyckel eller en Kroona-admin.

### Testkällan
- `supabase/fixtures/feeds/testbutiken-v1.csv` och `-v2.csv`, med en egen mappning i `supabase/mappings/testbutiken-categories.csv`. HomeRooms fil är orörd.
- **Testfallen:**
  - En verklig HomeRoom-EAN (regel 2).
  - Ett eget märke (regel 5).
  - En matta i tre storlekar (regel 4).
  - En rad utan pris och en rad med okänd kategori.
  - I v2: ett ändrat pris och en borttagen produkt.

### Skript
- `npm run feed:import -- <källa> [fil]`.
- `npm run feed:verify`.
- `db:verify` räknar bara seedens rader.

### Sortering
`byCatalogOrder`, som beskrivet under Kategoriträdet ovan.

## 2. Resultat

| Körning | Rader | Nya produkter | Nya erbjudanden | Uppdaterade | Utgångna | Överhoppade | Fel | Till kön (regel 6) | Bilder | Tid |
|---|---|---|---|---|---|---|---|---|---|---|
| HomeRoom 1 | 43 716 | 475 | 598 | 0 | 0 | 43 118 | 0 | 107 | 854 | 884 s |
| HomeRoom 2 | 43 716 | 0 | 0 | 598 | 0 | 43 118 | 0 | 0 | 0 | 50 s |
| Testbutiken v1 | 8 | 3 | 6 | 0 | 0 | 0 | 2 | 0 | 3 | 6 s |
| Testbutiken v2 | 7 | 0 | 0 | 5 | 1 | 0 | 2 | 0 | 0 | 3 s |

- **HomeRoom** gav 19 kategorier med högst 25 produkter i var och en. Bara 854 bilder i stället för 950, eftersom en del produkter bara har en unik bild.
- **Testbutiken:**
  - Rad 1 hamnade via regel 2 på HomeRoom-produkten, som nu har två säljare.
  - Felen i båda körningarna är "pris saknas" och "okänd kategori".
  - Varje körning har sina egna fel, därför står 2 i båda.

**Storage och databas:**

| | Före | Efter |
|---|---|---|
| `catalog` | 1,07 MB (31 filer) | 119,35 MB (888 filer) |
| `feeds` (ny) | – | 7,43 MB (HomeRooms senaste fil och Testbutikens) |
| Databasen | 14,1 MB | 23,9 MB |

**Storage blev ungefär tre gånger min uppskattning.** Bilderna (`mw=1080`) är i snitt 141 kB och som mest 1,6 MB, mot omkring 40 kB i mina stickprov.

## 3. Mina egna beslut

1. **Inläsningen delas i steg.** Att tolka 80 MB okomprimerad CSV i ett anrop klarar inte Edge Functions CPU-gräns.
   - Filen hämtas en gång per körning till `feeds`.
   - Sedan läses den två gånger: en gång kompakt för urvalet och en gång för de valda raderna.
   - Varje steg går att köra om och fortsätter där det slutade.
2. **Grupp-id per källa** lagras i en egen tabell, `product_sources`, med nyckeln (källa, grupp-id). En produkt kan få erbjudanden från flera källor (regel 2), och varje källa har sitt eget grupp-id. Kolumnen `products.source_group_id` är borttagen, eftersom ingen använde den.
3. **Bildfasen är egen.** Bilderna köas när produkten skapas och hämtas sedan i omgångar. En bild vars adress redan finns hämtas inte igen. Sökvägen är `products/<slug>/<position>.jpg` (1 och 2).
4. **Slug för nya produkter** är varumärket och det rensade namnet, med `-2`, `-3` vid krock (`dorre-glasunderlagg-6-pack`).
5. **Dummyprodukterna** flyttades genom typen: stol → Stolar, soffa → Soffor, förvaring → Förvaring, matta → Mattor och övriga oförändrade. Kläder ligger i Mode › Kläder.
6. **Slug för "Kuddar & plädar":** jag satte `kuddar-plader` som i mappningsfilen. Regeln i briefen (ä → a) hade gett `kuddar-pladar`.
7. **Storlek som reserv:** när `Fashion:size` är tom och färg och storlek krockar inom en grupp tas storleken ur säljarens id, till exempel `1745524-01-LXL` → LXL eller posters med `-118`. Det gällde 669 grupper i filen. Annars hade varianterna krockat.
8. **Typ ur kategorin:** appen räknar fortfarande med kläder, möbler och elektronik plus typ. Bladen mappas till typer: Fåtöljer → stol, Gardiner/Kuddar/Sängkläder → textil, Vaser/Ljus/Tavlor/Krukor → dekor. Sängar, Möbler (allmänt) och Kök & servering får ingen typ.
9. **Etiketterna** byttes till Mode och Hem & inredning, i filtret, i Begagnats pillar och i Hems pillar.
10. **Dialogen** begränsas till 120 produkter. Annars blir systemprompten större än proxyns gräns på 20 000 tecken. Det gäller tills sökningen görs i databasen i brief 95.
11. **Erbjudanden från en källa** slås ihop till ett per säljare med lägsta priset. Annars hade varje variant visats som ett eget erbjudande från Homeroom.
12. **Frakttexten** blir "Frakt 39 kr", eller "Fri frakt" när kostnaden är 0.
13. **Material** med flera värden (`Polyester|Polyeterskum`) delas med komma. 152 redan inlästa produkter rättades i databasen.
14. **Behörighet:** `verify_jwt = false` för `import-feed`. Funktionen tar emot projektets hemliga nyckel (`sb_secret_`) eller en Kroona-admins JWT. En extra token behövdes inte.

## 4. Rensade produktnamn (20 exempel)

| Före | Efter |
|---|---|
| Dorre - Glasunderlägg 6-pack - Silver - Bar- & drinktillbehör - Från Homeroom | Glasunderlägg 6-pack |
| PR Home - Lampskärm Stella Plissé 25 cm - Svart - Lampskärmar - Från Homeroom | Lampskärm Stella Plissé 25 cm |
| Venture Home - Matgrupp Dipp med 6st matstolar Velvet Deluxe - Svart - Matgrupp 6 personer - Från Homeroom | Matgrupp Dipp med 6st matstolar Velvet Deluxe |
| Hanah Home - Skrivbord Melis - Brun - Skrivbord - Från Homeroom | Skrivbord Melis |
| Venture Home - Matgrupp Dipp med 6st matstolar Polar - Svart - Matgrupp 6 personer - Från Homeroom | Matgrupp Dipp med 6st matstolar Polar |
| Conceptum Hypnose - Matta (120 x 180) - Flerfärgad - Slätvävda mattor - Från Homeroom | Matta (120 x 180) |
| OBH Nordica - Smörgåsgrill Onyx Panini 1000W 6889 - Silver - Smörgås- & våffeljärn - Från Homeroom | Smörgåsgrill Onyx Panini 1000W 6889 |
| Mattbolaget - Matta Carmencita - Flerfärgad - Slätvävda mattor - Från Homeroom | Matta Carmencita |
| Horredsmattan - Plastmatta Rosa - Blå - Plastmattor - Från Homeroom | Plastmatta Rosa |
| InHouse Group - Matta i ull Salem - Grå - Ullmattor - Från Homeroom | Matta i ull Salem |
| EGLO - Plafond Valcasotto D37 - Beige - Plafonder - Från Homeroom | Plafond Valcasotto D37 |
| KM Home - Ullmatta Sydney - Natur - Ullmattor - Från Homeroom | Ullmatta Sydney |
| Spinder Design - Klädhängare Sensu S - Svart - Krokar - Från Homeroom | Klädhängare Sensu S |
| Fritab - Soffa Easy 3-sits - Beige - Soffmoduler - Från Homeroom | Soffa Easy 3-sits |
| KM Home - Flatvävd matta Hawaii - Gul - Utemattor - Från Homeroom | Flatvävd matta Hawaii |
| Dorel Home - Alicia bäddsoffa 3-sits i corduroy - Grå - Bäddsoffor - Från Homeroom | Alicia bäddsoffa 3-sits i corduroy |
| Opviq - Kristallkrona Veysel - Orange - Taklampor - Från Homeroom | Kristallkrona Veysel |
| Lama - Dekorativ figur - Peso - Svart - Inredningsdetaljer - Från Homeroom | Dekorativ figur - Peso |
| Mattbolaget - Matta Maddox - Grå - Lugg & ryamattor - Från Homeroom | Matta Maddox |
| Globen Lighting - Vägglampa/takplafond Hubble 12 IP44 - Vit - Badrumsbelysning - Från Homeroom | Vägglampa/takplafond Hubble 12 IP44 |

Namn som själva innehåller " - " får behålla resten, som "Dekorativ figur - Peso".

## 5. Vad som ser konstigt ut i appen med det nya trädet

- **Allt nytt är "Nyhet".** Alla 475 HomeRoom-produkter har märket, eftersom de lästes in i dag (`first_seen_at`). Hem & inredning blir en vägg av Nyhet-märken.
- **Testbutikens produkter syns i appen** ("Ljuslykta Test" av Testbutikens Egna under Hem & inredning, och Matta Test och Vas Test). De är testdata men ser ut som riktiga produkter.
- **Typpillarna på Hem & inredning** (Stolar, Soffor, Bord, Förvaring …) är de gamla möbeltyperna. Fåtöljer, sängar och kök saknas, och Textil och Dekor täcker flera nivå 3-kategorier. Flikar och pillar enligt F2 tas i designtråden.
- **Djupare nivåer** (till exempel Vaser) får bara de generella snabbvalen, som Nedsatt, och inga nivå 3-pillar.
- **Kategorivyn för Hem & inredning (482 produkter) laddar långsamt** och visar tomma bildrutor en stund, eftersom hela katalogen hämtas till telefonen. Det löses i 95.
- **Kategorier sorteras A–Ö på Alla kategorier:** Begagnat, Elektronik, Hem & inredning, Mode. Mode hamnar sist.
- **Färger som saknar färgruta i filtret** (Natur, Silver, Transparent, Flerfärgad) visas som text.
- **"Från"-pris:** Produktdetalj visar "Från 5 290 kr" när varianterna har olika pris, vilket är rätt. Men ett erbjudande per säljare betyder att variantens pris inte syns förrän man väljer storlek (som för dummyprodukterna).
- **Hems pillar** heter nu Mode och Hem & inredning, men filtrerar fortfarande inget (som sedan brief 46).

## 6. Fynd utanför uppgiften

- **Storage:** 118 MB för 475 produkter, med bilder på i snitt 141 kB. För att hålla gratisnivån kan bildstorleken sänkas (till exempel `mw=720`) eller bilderna komprimeras vid uppladdning.
- **Matchningskön (regel 6)** hade fått 107 produkter. Det är nästan bara samma produkt i olika färger, som HomeRoom har som egna grupper (till exempel "Matgrupp Dipp … Velvet Deluxe" och "… Polar"). Det är värt att ha med i 96.
- **`supabase db advisors`** frågar efter ett lösenord och går inte att köra utan interaktion. Jag gjorde motsvarande kontroller med SQL:
  - RLS är på överallt i `public`.
  - Alla funktioner har fast `search_path`.
  - De nya tabellerna kan inte läsas av klienten.
  - Importfunktionerna kan bara köras med service role.
  - Inga vyer finns kvar.
- **Supabase-CLI:ns inloggning gick ut under arbetet**, och en deploy fick vänta tills du loggat in igen.
- **`source_url` är unik på bilder.** Två produkter kan alltså inte dela samma bild. Testbutikens fixtures fick därför olika bilder. Riktiga flöden har sällan samma bild på två produkter, men det kan hända.
- **Awin-flödet** har även `rrp_price`, `saving` och `savings_percent`. De används inte i dag.
