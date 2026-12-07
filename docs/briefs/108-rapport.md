# Rapport brief 108: Kategorivyn med underkategorier som bildkort

Klar 2026-12-07. Bygget och dokumenten ligger i en commit (se `git log`). tsc är rent och Metro bygger (`expo export --platform ios`).

**Kvar för dig:**
- Testa på enheten i ljust och mörkt läge.
- Svara på frågan under "Öppet" om vad nivå 3 ska vara.

## Inventering

1. **Kategoriträdet** (`data/categoryTree.ts`, och `categories` i databasen med `parent_id` och `position`):
   - **Nivå 1:** Mode, Hem & inredning, Elektronik. Det är korten på Hitta.
   - **Nivå 2:** Mode har Kläder, Skor, Väskor och Accessoarer. Hem & inredning har Möbler, Belysning, Textil, Dekor och Kök & servering.
   - **Nivå 3:** Kläder har 12 barn, Möbler 6.
   - **Bilder:** bara rötterna har egen bild (`image_url`). Barnen hämtades inte alls tidigare, och `fetchCategory` gav bara slug och namn.
   - **Produkter per barn i dag:**
     - Mode: Kläder 2, Skor 5, Väskor 4, Accessoarer 1.
     - Kläder: bara Tröjor & stickat (1) och Kostym & kavaj (1) har produkter.
     - Hem & inredning: Möbler 179, Belysning 26, Textil 125, Dekor 125, Kök & servering 25.
     - Möbler: alla 6 har 25–28.
2. **`app/category/[id].tsx`:**
   - Visade rubrik, "Fråga AI", filterraden och alla produkter, oavsett nivå.
   - Snabbvalen för "nivå 3" kom från en tabell per slug (`LEVEL`): kön för Mode och Kläder, typ för Hem & inredning, Möbler, Textil, Dekor och Elektronik, och kategori för Begagnat.
   - Andra kategorier (t.ex. Ytterkläder, Soffor) fick bara Begagnat, Nedsatt och I lager.
   - Märken visades aldrig som snabbval i Kategorivy.
   - De här snabbvalen är attribut (`gender`, `type_key`), inte barn i trädet.
3. **Kategorikorten** på Hitta: `EditorialCard` `portraitSmall` med `findCards.category` (109 × 150) och `radius.editorialSmall`, kortavstånd `findCards.categoryGap`. Alla kategorier använder samma format, med bredden delad på tre.

## Vad som gjordes

**Kortrad i Kategorivyn**
- **Data:** `fetchCategoryChildren` och `useCategoryChildren` hämtar barnen i nästa nivå i datans ordning (`position`). Nya `useListPreviews` hämtar antal och första kort per barn (en sida med en produkt, Rekommenderat).
- **Kortraden:** visas när kategorin har barn med produkter. Den ligger under rubriken med Hittas kort, börjar vid skärmmarginalen, skrollar ut till kanten och har `findCards.categoryGap` mellan korten.
  - Barn utan produkter visas inte.
  - Bilden är kategorins egen, annars första produktens tumnagel.
  - Tryck öppnar `/category/[id]` för barnet, med samma övergång (`pushScreenOptions`) som från Hitta.
- **Avstånd:** rubrik → kortrad är `filterList.rowTop` (24). Kortrad → filterrad är nya token `filterList.cardsToRow` (`spacing.xl`).
- **Laddning:** Kategorivyn väntar på barnen innan den ritas, så att rubriken inte hoppar. Medan antalen hämtas visas en kortrad av platshållare med shimmer (`ShelfPlaceholder` har fått `title`, `gap` och `cardRadius`).

**Snabbval**
- **Med kortrad:** Begagnat, Nedsatt, I lager och de vanligaste märkena. Ny option `brandPicks` i `useListFilters` och `pickCandidates`; övriga skärmar är oförändrade.
- **Utan kortrad:** som förut, men nivå 3 ärvs från närmaste överordnade kategori i `LEVEL`. Ytterkläder får alltså kön som Kläder, och Soffor typ som Möbler. Snabbval som inte delar listan döljs som förut.

**Hur det blir med dagens data**
- Mode får 4 kort och Hem & inredning 5.
- Kläder får 2 kort, Möbler 6 och Elektronik 1 (Teknik).
- Ytterkläder, Soffor och Belysning har inga barn och får ingen kortrad.

## Egna beslut
- **Regeln är "har barn med produkter".** Briefens exempel (Kläder och Möbler med kortrad, "en kategori utan barn: ingen kortrad") följer den regeln. Rubriken "utan underkategorier med egna barn" kan också läsas som "barn som själva har barn", men då skulle Kläder och Möbler inte få någon kortrad.
- **Nivå 3 ärvs uppifrån** för kategorier utan kortrad. Utan det skulle underkategorin man öppnar från ett kort (t.ex. Tröjor & stickat) inte ha några nivå 3-snabbval, och briefens verifiering kräver det.
- **"Mest populära produkten" är den första i Rekommenderat** (katalogens ordning). Det finns ännu inget popularitetsmått i listmotorn. Bilden är stabil.
- **Rubrik → kortrad är 24**, samma som rubrik → filterrad förut. Briefen anger inget här.
- **Platshållarrad med fyra kort** medan antalen hämtas, i stället för ingenting. Annars hoppar listan ned när raden dyker upp.
- **Väntan på barnen:** Kategorivyn visar sitt skelett tills barnfrågan svarat, en liten fråga. Listan hämtas samtidigt.

## Avvikelser från briefen
- **Nivå 3 som pillar är fortfarande attributen (kön och typ), inte trädets nivå 3.** Briefen säger "som idag", så de ligger kvar. Att filtrera på en underkategori som pill (t.ex. Kläder › Ytterkläder) kräver ett nytt filter i listmotorn (en migration), och det ingår inte här.
- **Nivå 3 blir kort, inte pillar.** I trädet är Kläder och Möbler nivå 2, så deras barn (nivå 3) syns som bildkort i Kläders och Möblers Kategorivy, inte som pillar. Det följer briefens exempel, men inte ordalydelsen "nivå 3 är snabbval" om man räknar nivåerna i trädet. Se frågan nedan.

## Öppet (fråga till dig)
- **Ska Kategorivyn för nivå 2 (Kläder, Möbler) visa sina barn som pillar i stället för kort?** Det vore spec-forslag F1 punkt 3 strikt, med kort bara på Mode och Hem & inredning. Då behövs:
  - ett underkategorifilter i listmotorn
  - antal per barn i `product_facets`
  
  Jag har byggt efter briefens exempel tills vidare.

## Verifiering
- tsc är rent och Metro bygger.
- **Databasen:** jag frågade databasen med appens anon-nyckel om barn och antal för Mode, Kläder, Hem & inredning, Möbler, Ytterkläder, Elektronik och Belysning. Utfallet står under "Hur det blir med dagens data".
- **Inte testat på enhet eller simulator:** att trycka på ett kort, att tillbaka går till föräldern, och ljust och mörkt läge.

## Dokument
- `docs/plan.md`: designpunkt 1 bockad, med det nya beslutet (bildkort i stället för flikar).
- `docs/wireframes.md` §10 (Per skärm: Kategorivy) och §7 (Kategorier).
- `docs/design.md` §8l (Kategorivy med underkategorier).
- `docs/spec-forslag.md` F1 punkt 1 och 3.

## Utanför uppgiften
- `docs/wireframes.md` §7 listar fortfarande Hittas kort som "Kläder, Möbler, Elektronik, Begagnat", men datan har Mode, Hem & inredning, Elektronik och Begagnat (inte ändrat).
- Mode har bara 12 produkter i dag, och 10 av Kläders 12 underkategorier är tomma. Kortraden blir därför kort i Mode tills det finns modedata.
