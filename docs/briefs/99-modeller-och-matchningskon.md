# Brief 99 — Modeller (färger) och matchningskön

**Mål:** Produkter som är samma modell i olika färger kopplas ihop, och produkter från olika källor som kan vara samma vara hamnar som förslag i en matchningskö som Kroona-admin kan besluta om. Inget syns ännu i appen utöver att sammanslagna produkter leder vidare.

**Fas:** 0.5, steg D3 (del 1 av 2). Del 2 är **brief 101**: fältkällor, rangordning mellan källor och låsta fält. Gränssnittet för kön kommer i portalen (D4); i 0.5 används SQL-funktioner via Supabase Studio.

---

## Beslut (Daniel, 2026-12-03)

**Varje färg är en egen produkt, och färgerna hör ihop som en modell** (`fas05-datamodell.md`, Del 1a "Modell", matchningsregel 4b och beslut 3 i 1b). I listor och sökningar har varje färg ett eget kort ("soffbord vitt" ger det vita). Produktdetalj ska senare visa "Finns även i" (designtråden, inte här). Storlek är fortfarande en variant inom produkten.

## Bakgrund

- `import_apply` räknar i dag bara regel 6 (`import_runs.would_queue`): en ny produkt där samma varumärke redan har en produkt med samma rensade namn. HomeRooms första körning gav 107 sådana, nästan alla samma modell i en annan färg från samma källa.
- `products.status` har redan `merged` och `merged_into_id` (brief 86). `product_slug_redirects` (brief 95) leder gamla slugs vidare.

## Läs först

- `docs/fas05-datamodell.md`: Modell, Matchning (regel 1–6, 4b), Matchningskön, besluten i 1b
- Migrationerna för inläsningen och listmotorn (94, 95, 97), särskilt `import_apply`, `private.product_list`, `product_sources`, `product_slug_redirects`
- `docs/foretagsportal-ia.md` (Kroona-admin › Matchningskön), för vad portalen senare ska kunna visa
- `docs/briefs/94-rapport.md` till `98-rapport.md`
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`

## Inventera först (Plan Mode)

1. De 107 fallen från HomeRoom: hur många är samma namn med annan färg (regel 4b), och hur många är något annat? Visa tio exempel av varje.
2. Vad som pekar på en produkt i dag (erbjudanden, varianter, bilder, `product_sources`, sparade produkter, samlingsrader, följningar, arkivet i telefonen, slugs) och vad som måste flyttas eller ledas vidare när två produkter slås ihop.
3. Hur likhet mellan två produkter bäst räknas med det vi har (varumärke, rensat namn med `pg_trgm`, färg, kategori, pris).

---

## Gör

### 1. Modeller
- Tabell `product_models` (varumärke, namn utan färg, hur kopplingen kom till: `auto` eller `admin`) och `products.model_id` (valfri).
- **Regel 4b i `import_apply`:** samma källa, samma varumärke och samma rensade namn som en befintlig produkt, men annan färg → ny produkt som kopplas till samma modell (modellen skapas om den saknas). Ingen kö. Ordningen blir 1, 2, 3, 4, 4b, 5, 6.
- **Fyll i bakåt** för det som redan är inläst, så att de befintliga fallen får sin modell.
- `list_products` och kortraden ändras inte (varje färg är ett eget kort). Lägg till en funktion som ger en produkts syskon i modellen (slug, färg, tumnagel, lägsta pris) för den kommande "Finns även i". Den används inte i appen än.

### 2. Matchningskön
- Tabell `match_suggestions`: den nya produkten, kandidaten, typ (`same_product` eller `same_model`), likhetspoäng och vad den bygger på, status (`open`, `merged`, `linked`, `rejected`, `split`), vem som beslutade och när.
- Tabell (eller kolumner) för **beslut som regler**, så att samma par inte föreslås igen vid nästa inläsning.
- **Regel 6 i `import_apply`:** ingen träff i 1–5, och samma varumärke finns redan från en annan källa med ett liknande namn → ny produkt (syns direkt, beslut 1b) plus ett förslag. Typ `same_model` när namnen liknar varandra men färgen skiljer, annars `same_product`. Räknaren `would_queue` ersätts av antalet skapade förslag.
- **Besluten**, som funktioner som bara service role och Kroona-admin får köra (används från Studio tills portalen finns):
  - `match_merge(suggestion)`: produkterna slås ihop. Erbjudanden, varianter (utan dubbletter på EAN), bilder och `product_sources` flyttas till den som blir kvar. Den andra får `status = 'merged'` och `merged_into_id`. Sparade produkter, samlingsrader och följningar pekar om, och den gamla slugen leder vidare (`product_slug_redirects`).
  - `match_link_model(suggestion)`: produkterna kopplas till samma modell.
  - `match_reject(suggestion)`: förslaget stängs och kommer inte tillbaka.
  - `match_split(product)`: en tidigare sammanslagning görs om. Det räcker att det fungerar för den senaste sammanslagningen av en produkt; spara det som behövs för att kunna dela.
- `refresh_product_list()` körs efter varje beslut.

### 3. Appen
- Produktdetalj för en sammanslagen produkt (gammal slug eller `merged`) visar den produkt den slogs ihop med. Inget annat ändras i appen.

### 4. Testdata
- Utöka Testbutikens fixtures (en `testbutiken-v3.csv` eller en tredje dold testkälla, välj och motivera) med: en produkt utan EAN med samma varumärke och liknande namn som en HomeRoom-produkt (regel 6, `same_product`), och en i en annan färg (regel 6, `same_model`).
- Samma modell i två färger inom Testbutiken (regel 4b).

---

## Gör INTE

- Fältkällor, rangordning mellan källor och låsta fält. Det är brief 101.
- Gränssnitt för kön i appen eller portalen (D4).
- "Finns även i" eller annan ändring av Produktdetalj än vidareledningen. Det utformas i designtråden.
- Slå ihop produkter automatiskt mellan olika källor utan EAN eller MPN.
- Ändra urvalet för HomeRoom.

## Klart när

- [ ] `supabase db push` och `migration list` stämmer.
- [ ] En ny HomeRoom-körning ger 0 nya produkter, och de befintliga färgsyskonen har en modell.
- [ ] `feed:verify` och `db:verify` visar bara ✅. Nya kontroller: regel 4b ger en modell utan förslag; regel 6 ger ett förslag av rätt typ; `match_merge` flyttar erbjudanden, varianter, bilder och användardata och den gamla slugen leder vidare; `match_link_model` kopplar; `match_reject` gör att samma förslag inte kommer tillbaka vid nästa inläsning; `match_split` återställer; anon och vanliga användare kan inte köra besluten.
- [ ] En kort instruktion i rapporten för hur Daniel går igenom kön i Studio (vilka frågor och funktioner).
- [ ] `tsc --noEmit` utan fel. Metro startar.
- [ ] Committat och pushat.

## Rapportera

Spara rapporten som `docs/briefs/99-rapport.md`.
1. Vad som gjordes.
2. **Dina egna beslut** i en lista (likhetspoängen, vad som flyttas vid sammanslagning, hur delning sparas, testdatan). Daniel vill kunna säga emot.
3. Antal modeller och förslag efter körningarna, med exempel.
4. Instruktionen för kön i Studio.
5. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
