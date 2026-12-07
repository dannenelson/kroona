# Rapport brief 114: lager i erbjudanderaden och "Finns i N färger"

Klar 2026-12-07. Två commitar, var och en efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`:
- Del 1: lagret bara från källan.
- Del 2: Finns i N färger.

**Del 1 ändrade produktionen:** Daniel deployade Edge Function `import-feed` och pushade migrationen `20261207150000_offer_stock_from_source.sql`, i den ordningen. Migrationen provkördes först i en transaktion som rullades tillbaka.

**Kvar för dig:** testa på enheten i ljust och mörkt läge:
- **Utfällda erbjudanderader:** högerkanten ska linjera med priset.
- **Lagertext i ihopfällt läge:** syns bara på seedens erbjudanden med Slut, t.ex. på H&M:s produkter.
- **En produkt i en modell,** t.ex. Hasta Kuddfodral Ljuva 50x50 (fyra färger) eller Wikholm Form Glass Egg i låda (tre):
  - Tryck på en annan färg.
  - Bakåt ska gå till där du kom ifrån.
- **En produkt utan modell** ska inte ha någon färgrad.

## Inventering: hur `few_left` sätts
- **Inläsningen** (`import_apply`) skrev **alltid `in_stock`**, oavsett filen. Den satte aldrig "Få kvar", men påstod I lager utan stöd i källan.
- **Seeden** (`data/offers.ts` och `scripts/seed.ts`) hade påhittade "Få kvar" i dummydatan: 2 erbjudanden i filen och 13 rader i databasen (12 storlekar hos J.Lindeberg och 1 hos Royal Design).
- **Appen** härledde inget, men visade lagret direkt ur databasen.
- **HomeRoom-filen** har lagerkolumner:
  - `in_stock` är `1` på alla 43 716 rader.
  - `stock_quantity`, `stock_status` och `number_available` är tomma.
  
  Ingen rad ger alltså stöd för "Få kvar".
- **Testbutikens och Testmärkets filer** saknar lagerkolumner.

## Del 1: lager bara från källan
- **Tolkningen** (`supabase/functions/import-feed/stock.ts`, en ren modul) läser bara det filen uttryckligen anger, i den här ordningen:
  - Ett antal (`stock_quantity`, `number_available`): 0 blir slut, 1–3 blir få kvar (`FEW_LEFT_MAX` = 3), annars i lager.
  - En lagerstatus i text (`stock_status`).
  - Ja/nej-kolumnen (`in_stock`).
  - Annars okänt (null).
- **Databasen:**
  - `offers.stock` får vara tomt och har inget standardvärde.
  - `import_apply` skriver radens lager.
  - Ändringsloggen (`offer_changed`) jämför mot samma värde.
  - Seedens 13 "Få kvar" blev I lager.
  - **Effekt:** HomeRoom är I lager som förut, eftersom filen säger det. Testbutikens erbjudanden blir okända vid nästa inläsning. Seedens "Få kvar" finns inte längre.
- **Lagret i ett erbjudande som slås ihop över varianterna** (`groupStock`):
  - I lager om någon variant är det.
  - Annars okänt om någon variant saknar uppgift.
  - Annars Få kvar, och sist Slut.
  - Ett okänt lager blir alltså aldrig "Få kvar".
- **Ihopfälld rad:**
  - "Slut i lager" och "Få kvar" står i detaljraden, i `textSecondary` utan färg.
  - Lagret står direkt efter första ledet ("Ny · Få kvar · Fri frakt …"), så att en lång fraktext inte klipper bort det.
  - I lager och okänt lager: inget.
- **Utfälld rad:** Lager visas bara när det är känt.
- **Filtret "I lager"** tar bara med känt lager (I lager eller Få kvar), både i telefonen och i listmotorn (`stock_rank`).
- **Högerkanten:** faktaraderna i den utfällda delen har högermarginalen `spacing.md`, samma som prisytan.
- **Kontroller** (`scripts/verify-stock.ts`):
  - 15 lagerfall i tolkningen.
  - Ihopslagningen över varianter.
  - `import_apply` skriver radens lager och sätter aldrig `in_stock` på egen hand.
  - `offers.stock` får vara tomt.
  - Seeden har inget "Få kvar".

## Del 2: Finns i N färger
- **Data:**
  - `Product.modelId` (`model_id` i produktfrågan).
  - `fetchProducts({ model })` ger modellens produkter. Frågan har inga slugs, så produkter som inte säljs tas bort (brief 111).
  - Datan har 59 modeller med minst två synliga produkter, totalt 158 produkter.
- **`ColorSiblings`:**
  - Under pris och betyg, före Hållbarhet.
  - Rubrikrad "Finns i N färger", sedan runda miniatyrer 44 med 1 px `imageEdge`.
  - Den aktuella står först, med en ring på 2 px och 2 px luft (tokens `colorSiblings`).
  - Raden skrollar ut till skärmkanten, och bilderna linjerar med texten.
  - Etiketten är färgnamnet ur datan ("Grön, vald").
  - Raden visas bara när modellen har minst två produkter som säljs.
- **Byte:**
  - `selection`-haptik.
  - Innehållet tonas ut, produkten byts med `router.setParams` på samma skärm (bakåt går dit man kom ifrån) och tonas in. Varje halva tar `motion.duration.base / 2`. Minska rörelse: direkt.
  - Ingen zoom.
  - Skärmen skrollar till toppen, och bildbläddraren börjar om på första bilden.
  - Syskonen ligger redan i cachen, så den nya produkten visas direkt.
- **Kontroller** (`scripts/verify-colors.ts`):
  - 5 modeller: appen får modellens produkter som säljs, var och en med modellen.
  - Produktdetaljens produkt bär sin modell.
  - En produkt utan modell har ingen rad.
  - Karups sängbotten är med i kontrollen. Ett av dess syskon säljs inte längre och räknas därför inte.

## Avvikelser från briefen
- **Testet med Weekday Black Studio Sneaker säger lite.** Dess 14 erbjudanden i databasen är storlekar från en säljare. Appen visar dem som ett erbjudande, med I lager, och därför ingen lagertext i ihopfällt läge. Lagertexten syns i dag bara på seedens erbjudanden med Slut.
- **Seedens "Slut"** (14 dummyerbjudanden) står kvar. Det är dummydata utan källa, men det skapar ingen brådska. Säg till om de också ska bort.
- **"I lager" påstods utan källa.** Inläsningen satte I lager oavsett filen, och det är också borttaget, eftersom principen gäller lager generellt.
- **Gapet mellan miniatyrerna** räknas som `spacing.sm` mellan bilderna, inte mellan ringarna.
- **Tryckfeedback på miniatyrerna:** `motion.pressedOpacity`, eftersom en rund bild inte har någon `pressed`-yta.
- **Inte testat på enhet.**

## Egna beslut
- **`FEW_LEFT_MAX` = 3** (briefens exempel). Konstanten ligger i `stock.ts`.
- **Den aktuella produkten står först även om den inte säljs**, så länge minst två i modellen säljs.
- **Färgnamnet i etiketten** är produktens första färg ur varianterna, och namnet om färg saknas.
- **Bildbläddraren får `key` efter produkten**, så att den börjar om vid färgbyte. Det är den enda ändringen på Produktdetalj utöver raden och tonen.

## Dokument
- `docs/plan.md`: designpunkt 4 är klar.
- `docs/design.md`:
  - §0: principen om knapphet.
  - §8b: lager och Finns i N färger.
- `docs/spec-forslag.md` J.
- `docs/wireframes.md` §1.
- `docs/designsystem.md` §27 (OfferRow) och §28 (ColorSiblings).
- `docs/fas05-datamodell.md`: lager på erbjudandet.
