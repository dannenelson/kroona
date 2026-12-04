# Brief 101 — Fältkällor, rangordning mellan källor och låsta fält

**Mål:** Varje produktfält vet vilken källa värdet kom från. När flera källor beskriver samma produkt vinner den som står högst i rangordningen, och Kroona-admin kan rätta och låsa ett fält så att nästa inläsning inte skriver över det.

**Fas:** 0.5, steg D3 (del 2 av 2). Efter den här återstår **D4**, första delen av portalen. Gränssnitt för lås och fältkällor kommer där; i 0.5 används SQL-funktioner via Supabase Studio.

---

## Bakgrund

- Regler och rangordning står i `docs/fas05-datamodell.md`, Del 1b: "Vem får ändra vad", "Rangordning mellan källor (produktfält)" och "Spårbarhet och överstyrning". Läs dem först, de är facit.
- I dag sätter `import_apply` produktens fält (namn, beskrivning, material, kategori, bilder) bara när produkten skapas. En senare inläsning eller en annan källa ändrar dem aldrig, och ingenstans sparas varifrån ett värde kom.
- Erbjudandets fält (pris, lager, länk, frakt, skick) kommer alltid från säljarens egen fil och berörs inte av den här briefen.
- Rangordningen, högst först: (1) Kroonas låsta rättelse, (2) varumärkesägarens egen fil, (3) DPP (Fas 1+, finns inte än), (4) återförsäljares filer, som bara fyller tomma fält och där den som levererade först vinner, (5) manuell inmatning/seed. En lägre källa skriver aldrig över en högre. Slutar en högre källa leverera ett värde faller fältet tillbaka till nästa källa i stället för att bli tomt.
- Hållbarhetsindex för en produkt får bara komma från varumärkets ägare (eller DPP senare), aldrig från en återförsäljare.

## Läs först

- `docs/fas05-datamodell.md` (Del 1b i sin helhet, Modell och Matchningskön)
- `docs/briefs/94-rapport.md` till `100-rapport.md`, särskilt 99 (sammanslagning, `match_merge`, `match_split`)
- Den senaste versionen av `import_apply` (`supabase/migrations/20261203132728_match_rule_by_source_group.sql`) och `private.product_list` / `refresh_product_list()`
- `docs/foretagsportal-ia.md` (Producent › Produktdetalj med källa per fält, Kroona-admin › Produkter med lås), för vad portalen senare ska visa
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`

## Inventera först (Plan Mode)

1. Vilka produktfält som ska ha fältkälla (förslag: namn, beskrivning, material, tillverkningsland, kategori, stil, kön, bilder, hållbarhetsindex) och vilka som bara Kroona sätter (utvald, status, modell).
2. Hur "varumärkesägarens fil" känns igen: källans organisation äger produktens varumärke (`brands.owner_organization_id`).
3. Hur fallback ska fungera praktiskt: ska varje källas senaste värde sparas per fält, så att nästa källa kan ta över när den högre slutar leverera? Föreslå den enklaste modellen som klarar regeln, och motivera.
4. Hur bilder passar in: bilder är flera värden per produkt, inte ett fält.
5. Hur testdatan ska se ut för att pröva rangordningen. Förslag: en tredje dold testkälla, "Testmärket", som äger ett varumärke och levererar en produkt som även Testbutiken säljer (samma EAN), med annan beskrivning och annat hållbarhetsindex.

---

## Gör

### 1. Fältkällor
- En tabell (förslag `product_field_sources`) med en rad per produkt, fält och källa: värdet källan senast levererade, när, och källans rang. Produktens synliga värde ligger kvar i `products`, men räknas fram från raderna enligt rangordningen.
- Seedens värden får rang 5 (manuell/seed), så att dummyprodukterna har fältkällor från start.
- Befintliga HomeRoom- och Testbutiken-produkter fylls i bakåt med sina nuvarande värden som återförsäljarkälla.

### 2. Rangordningen i inläsningen
- `import_apply` sparar varje rads produktvärden som källans bidrag och räknar om produktens synliga värden enligt rangordningen. Gäller både nya och befintliga produkter.
- Återförsäljare fyller bara tomma fält; finns flera återförsäljare vinner den som levererade först (äldsta raden).
- Varumärkesägarens fil skriver över återförsäljarnas värden.
- Hållbarhetsindex sätts bara från ägaren.
- Slutar en källa leverera ett fält (raden saknar värdet, eller produkten försvinner ur filen) faller fältet tillbaka till nästa källa.
- Kategori: källans mappade kategori är ett bidrag som andra; låset nedan går före.
- `refresh_product_list()` efter körningen, som i dag.

### 3. Låsta fält
- Funktioner för service role och Kroona-admin: `field_lock(product, field, value, reason)` sätter värdet och låser det, `field_unlock(product, field)` tar bort låset så att rangordningen gäller igen. Vem, när och varför sparas.
- Nästa inläsning hoppar över låsta fält men sparar källans värde, och loggar om det skiljer sig från låset (en vy eller tabell som Daniel kan fråga i Studio), så att det syns om låset fortfarande behövs.

### 4. Två fynd från brief 99
- Regel 6 ska inte föreslå kandidater som bara säljs av dolda organisationer.
- En funktion `model_unlink(product)` som tar bort en produkt ur sin modell (och tar bort modellen om bara en produkt blir kvar), för fall som "Stol Zara" i rosa.

### 5. Sammanslagning
- `match_merge` slår ihop fältkällorna, och produktens värden räknas om enligt rangordningen. `match_split` återställer dem.

---

## Gör INTE

- Röra erbjudandets fält (pris, lager, länk, frakt, skick).
- Bygga gränssnitt för lås eller fältkällor (portalen, D4).
- DPP. Rang 3 finns bara som plats i ordningen.
- Ändra hur appen visar produkter.
- Ändra urvalet för HomeRoom.

## Klart när

- [ ] `supabase db push` och `migration list` stämmer.
- [ ] En ny HomeRoom-körning ger 0 nya produkter och ändrar inga synliga värden (alla HomeRoom-värden är redan återförsäljarvärden).
- [ ] `feed:verify` och `db:verify` visar bara ✅. Nya kontroller med testdatan:
  - varumärkesägarens beskrivning och hållbarhetsindex vinner över återförsäljarens,
  - en återförsäljare fyller ett tomt fält men skriver inte över ett ifyllt,
  - när ägaren slutar leverera ett fält tar nästa källa över,
  - ett låst fält ändras inte av en inläsning, och avvikelsen loggas,
  - upplåsning ger tillbaka rangordningens värde,
  - en återförsäljare kan aldrig sätta hållbarhetsindex,
  - regel 6 föreslår inga dolda säljare, och `model_unlink` fungerar,
  - anon och vanliga användare kan inte köra lås-funktionerna eller läsa fältkällorna.
- [ ] En kort instruktion i rapporten för hur Daniel låser och låser upp ett fält i Studio, och hur han ser avvikelser.
- [ ] `tsc --noEmit` utan fel. Metro startar.
- [ ] Committat och pushat.

## Rapportera

Spara rapporten som `docs/briefs/101-rapport.md`.
1. Vad som gjordes.
2. **Dina egna beslut** i en lista (fältlistan, hur fallback sparas, bilder, testdatan). Daniel vill kunna säga emot.
3. Instruktionen för lås och avvikelser i Studio.
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
