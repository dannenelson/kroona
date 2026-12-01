# Brief 87 — Appen läser katalogen från Supabase

**Mål:** Appen hämtar katalog, företag, varumärken, områden, personer och de publika samlingarna från Supabase i stället för från `data/`. För användaren ska ingenting se annorlunda ut.

**Fas:** 0.5, steg B (del 2 av 2). Förutsätter att 86 är godkänd: schema, seed och `product_cards` finns och `npm run db:verify` visar bara ✅.

---

## Läs först

- Rapporten från 86, särskilt besluten om slug och översättningen
- `docs/fas05-datamodell.md`: tabellen "Så går dagens kod över"
- `types/catalog.ts`, `types/product.ts`, `toCardProduct`
- Alla ställen som importerar från `data/` (`git grep -n "from '@/data\|from '../data\|from './data"` eller motsvarande alias)
- Hur Supabase används från appen sedan brief 76 (klient eller ren `fetch`, och vilka miljövariabler som finns)
- Skills: `expo:expo-data-fetching`, `supabase:supabase`, `react-native-best-practices:react-native-best-practices`

## Inventera först (Plan Mode)

Rapportera innan du ändrar något:
1. Lista över alla filer som läser katalogdata från `data/`, grupperade per skärm eller hook.
2. Vilka data som är lokal användardata (sparat, egna samlingar, följningar, arkiv) och var den lagras. **Den rörs inte.**
3. Om `@supabase/supabase-js` och `@tanstack/react-query` redan finns.
4. Förslag på hur hämtningslagret ska se ut (filer och funktioner). Vänta på godkännande innan du bygger.

---

## Gör

### 1. Supabase-klient
- En klient i `lib/supabase.ts` med `EXPO_PUBLIC_SUPABASE_URL` och `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Anon-nyckeln får ligga i appen, service role-nyckeln aldrig.
- Inloggning byggs inte än, men sätt upp klienten så att steg C inte behöver ändra den: AsyncStorage som lagring och `autoRefreshToken`.
- Återanvänd det som finns från brief 76 om det redan finns en klient.

### 2. Hämtningslager
- Frågorna samlas i `lib/db/` (till exempel `products.ts`, `organizations.ts`, `collections.ts`, `areas.ts`, `people.ts`). Skärmarna pratar aldrig med Supabase direkt.
- Varje fråga returnerar **dagens typer** (`Product`, `CatalogProduct`, `Retailer`, `Collection`, `Area`, `Person` …). Översättningen från databasens rader görs i `lib/db/`, så att komponenterna inte behöver ändras.
- Hooks med TanStack Query (till exempel `useProduct(slug)`, `useProducts(filter)`, `useCollection(slug)`). Rimlig `staleTime`, så att flikbyten inte hämtar om allt.
- Filtrering (kategori, stil, varumärke, område) görs i frågan och inte genom att hämta allt och filtrera i telefonen.
- Produktkort hämtas från vyn `product_cards`.
- Rutterna använder fortfarande samma id som i dag. Dagens id är databasens `slug`.

### 3. Byt datakälla, skärm för skärm
Byt i den här ordningen och kör `tsc` efter varje steg: Produktdetalj → Partnerdetalj → Samlingsdetalj → Profildetalj → Hem → Hitta → Följer → Sparat.

- **Laddning:** använd de skeleton- eller platshållarmönster som redan finns. Finns inga, en lugn platshållare i kortets form. Ingen spinner mitt på skärmen.
- **Fel:** en kort text med en knapp för att försöka igen, med befintliga tokens och komponenter. Formuleringen ska gå att byta senare.
- **Lokal användardata** (sparade produkter, egna samlingar) innehåller produkt-id. De slås upp mot databasen via slug. En slug som inte längre finns hoppas över tyst, och appen kraschar inte.

### 4. Följarsiffror och förvalt följda
Följarsiffror som är dummy i dag förblir dummy. Lägg dem i `lib/db/` med kommentaren `// DUMMY: riktiga siffror Fas 1`. `defaultFollowed` lämnas som i dag (steg C).

### 5. Städning
- Inga katalogimporter från `data/` kvar i `app/`, `components/`, `hooks/` eller `lib/` (utom `lib/db/` om det behövs för typer). `data/` ligger kvar som källa för `scripts/seed.ts`.
- `data/notifications.ts` och `data/ideas.ts` får importeras som i dag, eftersom de fortfarande är demodata.
- Lokala produktbilder i `assets/` som inte längre refereras från appen kan tas bort, **men bara om seedskriptet inte behöver dem.** Är du osäker: låt dem ligga och skriv det i rapporten.

### 6. Dokument
- `docs/kroona_plan.md`: steg B markeras klart med datum, och kodläget uppdateras.
- `docs/fas05-datamodell.md`: en rad i statusraden överst om att steg B är byggt (86–87).

---

## Gör INTE

- Ändra layout, design eller beteende. Det här är ett byte av datakälla.
- Bygga inloggning, synk av användarens egen data eller förvalt följda (steg C).
- Ändra schemat. Behövs en ändring: stanna och beskriv den, så blir det en egen migration efter godkännande.
- Bygga paginering eller oändlig scroll i förväg. Med 20 produkter räcker enkla frågor. Skriv `// TODO Fas 1: paginering` där det kommer att behövas.
- Röra `TEMP-DEBUG-GEST` eller annan teknisk skuld.

## Klart när

- [ ] `tsc --noEmit` utan fel.
- [ ] Metro startar utan nya varningar.
- [ ] `git grep` visar inga katalogimporter från `data/` utanför `scripts/` (undantag: notiser och idéer).
- [ ] Appen fungerar i Expo Go, i mörkt och ljust läge: alla fyra flikar, Produkt-, Samlings-, Partner- och Profildetalj, Visa liknande, Följ, lightbox.
- [ ] Sparade produkter och egna samlingar från före bytet syns fortfarande.
- [ ] Flygplansläge: appen kraschar inte och visar felläget. Med nätet tillbaka fungerar "Försök igen".
- [ ] Ett pris ändrat i Supabase Studio syns i appen efter pull-to-refresh eller omstart.
- [ ] Committat och pushat, gärna en commit per skärm som klarat `tsc`.

## Rapportera

1. Vad som byttes, skärm för skärm.
2. **Dina egna beslut** i en lista (struktur i `lib/db/`, `staleTime`, hur laddning och fel ser ut, vad som hände med `assets/`).
3. Ställen där databasens data skiljer sig från `data/` och syns i appen.
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
