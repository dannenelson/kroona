# Rapport brief 100: AI-inställningar i databasen och Haiku

Klar 2026-12-04.

## Vad som gjordes
- **Migration `20261204063402_ai_settings.sql`:**
  - `private.ai_settings`, en rad med en kolumn per inställning: `model`, `max_tokens`, `max_searches`, `max_hits`, `max_shown`, `daily_limit` och `updated_at` (sätts av en trigger).
  - Raden har **`claude-haiku-5-5`** och i övrigt dagens värden: 1024, 3, 12, 6 och 100.
  - RLS är på och utan policyer. Anon och authenticated har inga rättigheter, och `private` nås inte via REST.
  - **`public.ai_settings()`:** proxyn läser raden här. Bara `service_role` får köra funktionen.
- **Proxyn** (`claude-proxy`, deployad):
  - Inställningarna läses via `ai_settings()` och cachas i 60 s per instans.
  - **Kontroll värde för värde:**
    - Modellen måste finnas i `ALLOWED_MODELS` (`claude-haiku-5-5`, `claude-sonnet-5-5`).
    - Talen har tak i `LIMITS`: `max_tokens` 256–2 048, `max_searches` 1–5, `max_hits` 1–20, `max_shown` 1–6 och `daily_limit` 1–1 000.
  - **Ett ogiltigt värde** ger reserven för just det värdet och en varning i loggen. Saknas raden, eller går den inte att läsa, gäller reserven för allt.
  - **Reserven (`DEFAULTS`) är Haiku 5.5** (din ändring), plus 1024, 3, 12, 6 och `AI_DAILY_LIMIT` eller 100.
  - **Svaret** har fältet `model` (den modell som svarade). Appen läser det inte, men kontrollerna använder det.
  - Kommentaren högst upp är uppdaterad: inställningarna, reserven och vad som skyddar.
- **`dialog:verify`** visar modellen per svar.
- **Nytt skript, `npm run ai:verify`** (`scripts/ai-settings-verify.ts`):
  - Kör testfrågorna med Haiku, byter raden till Sonnet, väntar tills proxyn svarar med Sonnet och kör frågorna igen.
  - Provar ett ogiltigt modell-id.
  - Återställer raden och kontrollerar behörigheten.

## Mina beslut
- **En rad med typade kolumner**, inte nyckel–värde. Varje värde får rätt typ, en grov `check` i databasen och en kommentar, och raden är lätt att ändra i Studio. De exakta taken ligger i proxyn, så att ett värde som klarar databasens kontroll men är orimligt ändå inte används.
- **Cache 60 s per instans**, som briefen föreslog. Varje instans hämtar om efter en minut, så ett byte slår igenom överallt inom cirka en minut.
- **Kontrollen görs per värde**, inte för hela raden. Ett felskrivet `max_hits` påverkar då inte modellen.
- **`daily_limit` ligger i tabellen.** `AI_DAILY_LIMIT` används bara i reserven.

## Prov
- **Byte utan deploy:** raden ändrades till Sonnet med SQL, och skriptet frågade proxyn var tionde sekund. Den svarade med `claude-sonnet-5-5` efter **59 s**.
- **Ogiltigt modell-id:** `claude-finns-inte` gav **200 med `claude-haiku-5-5`** (reserven), inget fel.
- **Behörighet:** anon och en vanlig användare får fel både på `ai_settings()` och på tabellen (42501, PGRST106), alltså varken läsa eller ändra.
- `ai:verify`: bara ✅. `migration list` stämmer, och tsc är rent.

## Haiku mot Sonnet
**Tider** (samma fem frågor, `ai:verify`):

| Fråga | Haiku 5.5 | Sonnet 5.5 |
|---|---|---|
| Grå ullmatta under 3 000 kr | 6,7 s, 2 kort | 9,2 s, 2 kort |
| Vaser i glas | 3,3 s, 6 kort | 6,1 s, 6 kort |
| Svart blazer (motfråga) | 1,9 s | 5,2 s |
| Blazrar i ullblandning under 1 500 kr | 5,4 s, 1 kort | 4,7 s, 1 kort |
| Röd motorcykel | 3,2 s | 5,2 s |
| **Totalt** | **20,5 s** | **30,4 s** |

Haiku är cirka en tredjedel snabbare.

**Kvalitet:** båda klarade kontrollerna i `ai:verify`, men Haiku är ojämnare på sökningen. Frågan "Visa blazrar i ullblandning under 1 500 kr" provades sex gånger med varje modell:
- **Sonnet hittade blazern 6 av 6 gånger.**
- **Haiku 3 av 6.** De andra gångerna filtrerade Haiku på kategorin "Kostym & kavaj". Dummyns blazer ligger i rotkategorin "Kläder", så sökningen gav noll träffar, och Haiku svarade ärligt att inget fanns. `dialog:verify` föll därför på den frågan en av två körningar med Haiku.

**Två svar sida vid sida:**

| | Haiku | Sonnet |
|---|---|---|
| Grå ullmatta | "Jag hittade ingen grå ullmatta under 3 000 kr just nu. Den närmaste är Ullmatta Ganga, som är av ull och bomull men i naturfärg, och den kostar 2 624 kr. Ryamattan Shiva är grå men av bomull och polyester, för 1 679 kr." | "Jag hittade ingen matta som är både grå och av ull under 3 000 kr. Den här ullmattan i naturfärg ligger inom budget, och den gråa är en mjuk matta där materialet inte framgår, så den är troligen inte ull." |
| Röd motorcykel | "En röd motorcykel har jag tyvärr inget att erbjuda. Kroona handlar om kläder, skor, väskor, accessoarer, hem och inredning samt en del elektronik …" | "Tyvärr säljs det inga motorcyklar hos oss. Vi har kläder, skor, väskor och accessoarer, möbler och inredning samt en del elektronik …" |

Tonen är densamma. Haiku är ofta mer konkret (namn och priser i texten), och Sonnet mer försiktig i sina slutsatser. Den tydliga skillnaden är att Haiku ibland avgränsar sökningen för snävt och då missar en produkt som finns.

**Förslag (inte gjort, ditt beslut):**
1. Lägg dummyprodukterna i sina bladkategorier. Blazern ligger i "Kläder" i stället för "Kostym & kavaj" sedan seeden i brief 94, så kategorifilter missar dem. Det är en dataändring i seed.
2. Eller lägg en mening i systemprompten: "ger ett kategorifilter inga träffar, sök igen med bara fritext". Briefen sa att prompten inte fick ändras här.

## Så ändrar du inställningarna i Studio
Öppna Supabase Studio › SQL Editor och kör till exempel:
```sql
select * from private.ai_settings;                              -- se värdena
update private.ai_settings set model = 'claude-sonnet-5-5';     -- eller 'claude-haiku-5-5'
update private.ai_settings set daily_limit = 200, max_searches = 2;  -- gränser
```
Ändringen slår igenom inom cirka en minut. Ett värde utanför proxyns tak, eller en modell som inte finns i listan, ger reserven (Haiku och dagens värden) och en varning i funktionsloggen.

## Uppföljning 2026-12-04: bladkategorier och sökning utan kategori

**1. Dummyprodukterna i sina bladkategorier** (`scripts/seed.ts`, `DUMMY_LEAF`):

| Produkt | Kategori (slug) |
|---|---|
| Fringe Knit Poncho | Mode › Kläder › Tröjor & stickat (`trojor-stickat`) |
| Double-breasted Blazer i ullblandning | Mode › Kläder › Kostym & kavaj (`kostym-kavaj`) |
| Black Low Sneaker, Black Studio Sneaker, Orange Air Sneaker, Red Runner Sneaker | Mode › Skor › Sneakers (`sneakers`) |
| Suede Ankle Boots | Mode › Skor › Kängor & boots (`kangor-boots`) |
| Saddle Shoulder Bag, Woven Leather Tote | Mode › Väskor › Handväskor (`handvaskor`) |
| Leather Backpack, Navy Daypack | Mode › Väskor › Ryggsäckar (`ryggsackar`) |
| Classic Sunglasses | Mode › Accessoarer › Solglasögon (`solglasogon`) |
| Bentwood Lounge Chair, Rattan Lounge Chair, White Armchair | Hem & inredning › Möbler › Stolar (`stolar`), oförändrat |
| Oak Coffee Table | … › Möbler › Bord (`bord`), oförändrat |
| Brass Pendant Set | Hem & inredning › Belysning (`belysning`), oförändrat |
| Over-ear Headphones, Retro Headphones, Smart Speaker | Elektronik › Teknik (`teknik`), oförändrat |

**Ändrat på köpet:** områdena med en kategori (Vardagsuniform, Utomhusklart) pekar nu på roten Mode i stället för Mode › Kläder. Annars hade skor och väskor i sina blad fallit ur dem. Det motsvarar hur appen tolkar "kläder".

**Mitt beslut:** de tre fåtöljerna ligger kvar i Stolar, som också är ett blad. Fåtöljer hade passat bättre, men då faller de ur områdena Hemmakontor och Mjukt hem, som bara har Stolar. Säg till om du vill flytta dem.

**2. Sökning utan kategori i proxyn:** ger `search_products` med ett kategorifilter 0 träffar körs samma sökning utan kategori (övriga filter kvar). Modellen får det resultatet med noteringen *Inga träffar i kategorin "…". Sökte i stället utan kategori (övriga filter kvar)*. Det räknas som samma sökning mot taket. Proxyn är deployad.

**Resultat:**
- **`dialog:verify` med Haiku, tre körningar:** blazerfrågan klarade alla tre (3,3 s, 3,3 s och 4,2 s, varje gång med Lindex-blazern).
  - Körning 2 och 3 gick helt igenom.
  - **I körning 1 föll "grå ullmatta under 3 000 kr"**: Haiku visade inga kort (9,9 s). Katalogen har ingen grå ullmatta, så ett svar utan kort är ärligt, men kontrollen kräver kort. I körning 2 och 3 visade Haiku de närmaste alternativen (3 respektive 1 kort). Sonnet visar alltid alternativ här. Ska svaret utan kort räknas som godkänt kan frågans krav ändras till "får visa kort", men det har jag inte gjort.
- **`db:verify` och `feed:verify`:** bara ✅ efter ny seed. tsc är rent.

## Justering 2026-12-04: ullmattsfrågan och fåtöljerna

- **`dialog:verify`:** ullmattsfrågan får visa kort men måste inte. Katalogen har ingen grå ullmatta, så ett ärligt "finns inte" är rätt. Visade kort måste vara synliga produkter, och ett svar med kort måste ha text, som för övriga frågor.
- **Fåtöljerna:** Bentwood Lounge Chair, Rattan Lounge Chair och White Armchair ligger i Hem & inredning › Möbler › **Fåtöljer** (`fatoljer`).
- **Områdena:** Hemmakontor och Mjukt hem har Fåtöljer i `area_categories`. I seeden omfattar typen "stol" nu både Stolar och Fåtöljer.
- **`area_categories`:** 11 → 13. Facit i `db:verify` är uppdaterat.

| Område | Före | Efter |
|---|---|---|
| Hemmakontor | 108 | 133 |
| Mjukt hem | 278 | 303 |
| Övriga (Skandinavisk stil, Vardagsuniform, Utomhusklart, Vintage) | oförändrade | oförändrade |

Ökningen är HomeRooms 25 fåtöljer. Dummyfåtöljerna fanns redan med via Stolar. Antalen är nu desamma som Hems gamla räkning i telefonen (133 och 303, rapport 96).

**Verifiering:** `db:verify`, `feed:verify` och `dialog:verify` (Haiku) visar bara ✅.
