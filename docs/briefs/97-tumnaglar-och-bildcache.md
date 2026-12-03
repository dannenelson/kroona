# Brief 97 — Tumnaglar för korten och bättre bildcache

**Mål:** Produktkort, mosaiker och miniatyrer laddar en liten bild i stället för originalet, och bilder cachas på disk, så att listor och hyllor drar ungefär 70 % mindre data och känns snabbare.

**Fas:** 0.5, steg D2b (prestanda). Efter den här: **98** dialogen söker i databasen · **99** fältkällor, rangordning, låsta fält och matchningskön.

---

## Bakgrund

- Alla bilder i Storage (`catalog`) är originalen från inläsningen, 1 080 px breda och i snitt 141 kB (rapport 94). Rutnät, hyllor och mosaiker laddar samma fil som Produktdetalj, trots att ett kort i masonry bara är cirka 180 pt brett (cirka 540 px på en iPhone med 3x-skärm).
- En sida med 24 kort blir därför cirka 3,4 MB.
- Appen använder React Natives `Image`, som cachar sämre än `expo-image` (disk-cache, mjuk övergång, platshållare).
- Supabase kan skala om bilder vid hämtning, men det ingår såvitt vi vet inte i gratisnivån, som Daniel delar med andra projekt. Därför skapas tumnaglarna vid inläsningen och sparas som egna filer.

## Läs först

- `docs/briefs/94-rapport.md` (bildfasen), `docs/briefs/95-rapport.md`, `docs/briefs/96-rapport.md`
- `supabase/functions/import-feed/`, `scripts/seed.ts`, migrationerna för `product_images` och `private.product_list`
- `lib/db/` (kortraden, sammanfattningarna), och komponenterna som visar produktbilder: `ProductCard`, `ProductContextMenu`, `CollectionMosaic`, `CollectionCard`, `MixCard`, `EditorialCard`, `LinkCard`, `Snackbar`, `PopularCollectionsRow`, `components/product/HeroPager.tsx`, `app/lightbox/[id].tsx`, `app/(tabs)/saved.tsx`, `app/collection/[id].tsx`, `app/partner/[id].tsx`
- `docs/design.md` §8 (övergången kort → Produktdetalj, zoom och heron)
- Skills: `supabase:supabase`, `expo:expo-overview`, `react-native-best-practices`

## Inventera först (Plan Mode)

1. Alla ställen som visar en produktbild, och vilken storlek de visas i (bredd i pt). Märk vilka som ska få tumnageln och vilka som ska ha originalet (Produktdetaljs hero, lightboxen).
2. Hur övergången kort → Produktdetalj delar bilden i dag (samma `source`, `Transition.Boundary`). Din plan för att den inte flimrar när kortet har tumnageln och heron originalet.
3. Hur tumnaglar skapas bäst inom Edge Functions gränser (CPU cirka 2 s per anrop, 256 MB). Alternativ: skala om i funktionen (t.ex. ett WASM-bibliotek), eller använda källans egen storleksparameter när den finns (HomeRooms bildserver tar `mw=`). Föreslå en lösning som fungerar för alla källor, även de utan storleksparameter.
4. Storage i dag (MB) och uppskattat tillskott.

---

## Gör

### 1. Tumnaglar i databasen och Storage
- `product_images` får `thumb_url` (nullable). Tumnageln är cirka **540 px bred**, samma proportion som originalet, JPEG eller WebP med rimlig kvalitet (sikta på 30–50 kB). Välj format och motivera.
- **Inläsningen** skapar tumnaglar i bildfasen, för alla bilder eller bara den första per produkt (välj och motivera; korten och mosaikerna använder bara den första). Sökväg t.ex. `products/<slug>/<n>-thumb.jpg`. Det ska gå att köra om utan dubbletter.
- **Seed** skapar tumnaglar för dummyprodukternas bilder.
- **Ett skript** (`npm run images:thumbs`) skapar tumnaglar för befintliga bilder som saknar dem, så att dagens 475 + 20 produkter får dem utan ny inläsning.
- **Kortraden** (`list_products`, `follow_feed`) och sammanfattningarna (`collection_summaries`, `area_summaries`, `signal_summaries`) ger tumnageln, med originalet som reserv när tumnagel saknas. `private.product_list` uppdateras.

### 2. Appen
- Installera `expo-image` (`npx expo install expo-image`) och byt ut React Natives `Image` för produktbilder. Disk-cache, kort övertoning (`motion.duration.fast`, ingen övertoning med Minska rörelse).
- **Kort, mosaiker, miniatyrer** (snackbar, kontextmeny, samlingskort, mixar, egna listor) använder tumnageln.
- **Produktdetaljs hero och lightboxen** använder originalet. Övergången kort → Produktdetalj ska se ut som i dag: heron visar tumnageln direkt (redan i cachen) och byter till originalet när det har laddats, utan flimmer eller hopp. Samma tillbaka.
- Förhämtning: när Produktdetalj öppnas från ett kort får originalet börja hämtas direkt.

---

## Gör INTE

- Ändra layout, storlekar eller övergångar.
- Använda Supabases bildomvandling vid hämtning (ingår inte i gratisnivån).
- Höja HomeRoom-urvalet.
- Röra dialogen (98).

## Klart när

- [ ] `supabase db push` och `migration list` stämmer.
- [ ] `npm run images:thumbs` går igenom, och en andra körning skapar inget nytt.
- [ ] `db:verify` och `feed:verify` visar bara ✅. Nya kontroller: alla synliga produkter har en tumnagel, kortraden och sammanfattningarna ger tumnageln, tumnaglarna är högst cirka 600 px breda.
- [ ] En ny HomeRoom-inläsning och Testbutiken v1/v2 går igenom och skapar tumnaglar för nya produkter.
- [ ] Siffror i rapporten: Storage före och efter (MB), snittstorlek på tumnaglarna, och data för första sidan i Hem & inredning före och efter.
- [ ] `tsc --noEmit` utan fel. Metro startar.
- [ ] Committat och pushat.

**Daniel testar på telefonen** (kort testlista i rapporten): listorna laddar bilderna snabbare, kort → Produktdetalj ser ut som förut utan flimmer, lightboxen visar skarpa bilder, bilder som redan visats laddas direkt efter att appen startats om.

## Rapportera

Spara rapporten som `docs/briefs/97-rapport.md`.
1. Vad som gjordes.
2. **Dina egna beslut** i en lista (hur tumnaglarna skapas, format och kvalitet, första bilden eller alla, övergången). Daniel vill kunna säga emot.
3. Siffrorna ovan.
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
