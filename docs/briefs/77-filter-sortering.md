# 77 – Filter och sortering i produktlistor (Fas 0)

Designunderlaget finns i `docs/wireframes.md` §10, `docs/designsystem.md` §26, `docs/design.md` §8n och §11 och beslut i `docs/spec-forslag.md` G. **Läs dem först. De är master.** Den här briefen säger bara i vilken ordning det ska byggas och vad som är nytt i datan. Tre delar. Committa varje del när tsc och Metro är gröna.

## Beslut bakom (Daniel, 2026-12-01)

- Kombinerbara filter i alla produktlistor: Kategorivy, Sökresultat, Områdesdetalj, Samlingsdetalj och Partnerdetalj. **Inte** Hem eller Följer.
- Dummyattribut läggs in nu, så att alla filter syns i demot. De ersätts av riktig data i Fas 0.5.
- Snabbval: Begagnat, Nedsatt och I lager (plus nivå 3 i Kategorivy). Pris är viktigt för att tjänsten ska bli använd av alla.
- Hållbarhetsfiltret döljer "Ej redovisat". Ingen sortering på hållbarhet.
- Text-flikar (TextTabs) filtrerar inte längre. De byter bara listvy (Sparat). Komponenten ligger kvar.

## Inventera först (rapportera kort om något avviker)

1. `types/catalog.ts`: `Offer` har redan `stock` och `condition`. `CatalogProduct` har `gender`, `style`, `category`, `facts.material`, `isNewArrival` och `sustainabilityScore`. Bekräfta.
2. `lib/productFilters.ts` och var `FilterPills` används idag (Kategorivy, Sökresultat, Följer, Hem). Lista skärmarna och vilka pillar de har.
3. Hur Samlingsdetalj och Partnerdetalj ritar "Produkter · N" och text-flikarna.
4. Hur Sökresultat vet att det kommer från dialogen respektive ett idékort (`data/ideas.ts`-filtret).
5. Att ikonerna `filter`, `sorting`, `close`, `check`, `chevron-down`, `masonry` och `one-column-grid` finns i `assets/svg/icons/`. Saknas någon: säg det, rita inte själv.

## Del 1: Dummyattribut och filterlogik

**Data** (märk varje nytt fält och värde med `// DUMMYDATA` och en kommentar om att det ersätts i Fas 0.5):
- `CatalogProduct`: `sizes?: string[]` (kläder: XS–XL; möbler: inga), `colors?: string[]` (svenska namn: Svart, Vit, Grå, Beige, Brun, Blå, Grön, Röd), `material` får alla produkter som saknar det (via `facts.material`, återanvänd fältet).
- `Offer`: `originalPrice?: number` (ordinarie pris, finns bara när erbjudandet är nedsatt) och `conditionGrade?: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'` (bara begagnat).
- Fördela värdena så att **varje filter får minst två värden** i Kläder, Möbler och på minst en samling, och så att Nedsatt, I lager och Begagnat ger träffar men inte alla. Ungefär en tredjedel nedsatt.
- `gender` på alla kläder.
- En färgtabell `data/colors.ts`: namn → hex för färgprovet. Hex-värden bara där (de är innehåll, inte UI-färger).

**Logik** i `lib/productFilters.ts` (rena funktioner, all data som argument, som idag):
- `ProductFilterState` och `SortKey` enligt `designsystem.md` §26. Tomt tillstånd = inga filter.
- `applyFilters(products, state)`, `sortProducts(products, sort)`, `availableFacets(products)` (bara filter med minst två värden), `countFor(products, state)` och antal per värde.
- Pris = lägsta pris bland de erbjudanden som matchar valet i Skick. Nedsatt = något matchande erbjudande har `originalPrice`. I lager = något matchande erbjudande har `stock` som inte är `out_of_stock`.
- `quickPicks(products, screen)` enligt §10 (nivå 3 i Kategorivy; Begagnat, Nedsatt, I lager; utanför Kategorivy de vanligaste märkena, högst fyra; bara snabbval som ger träffar och inte gäller alla).
- Behåll de befintliga exporterna som Följer och Hem använder. De ska inte ändra beteende.

## Del 2: Filterraden, resultatraden och sorteringen

- `FilterRow`, `FilterButton`, `CountBadge`, `ResultBar` och sorteringsmenyn (`AnchoredMenu`) enligt §26 och tokens i §8n (lägg tokens i `theme/`).
- Sätt in dem på de fem skärmarna enligt "Per skärm" i `wireframes.md` §10. Text-flikarna i Samlingsdetalj tas bort. Sökresultatets Alla/Nytt/Begagnat tas bort.
- Vyväljaren delar valet med Följer under sessionen.
- Tomläget med "Rensa filter".
- I det här steget öppnar Filter-pillen ingenting (Del 3).

## Del 3: Filter-sheeten och dialogens chips

- `FilterSheet` med sektioner, `OptionRow`, `ChipGroup`, `PriceRange` (`RangeSlider`), Visa bara-växlarna, Valda filter och "Visa alla (N)", enligt §26.
- Sheeten arbetar på en kopia. "Visa N produkter" skriver tillbaka, X kastar, Rensa tömmer kopian.
- `DialogChips` över filterraden när Sökresultat kommer från dialogen. Tryck öppnar dialogen där man var. Från idékort: idéns filter blir vanliga valda filter i stället.
- Haptik, pop och Minska rörelse enligt §8n.

## Verifiering

- tsc och Metro gröna efter varje del.
- Skriv i rapporten, per skärm: vilka snabbval som syns och hur många produkter Begagnat, Nedsatt och I lager ger.
- Kontrollera att Hem och Följer ser ut och beter sig exakt som förut.
- Daniel testar på enheten: välj filter i sheeten, se "Visa N" ändras, tryck Visa, se märket på Filter-pillen, ta bort ett val i raden, byt sortering och vy.

## Dokument

- `docs/wireframes.md` §10: status till ✅ Byggd (brief 77) och rätta det som avvek.
- `docs/designsystem.md` §26 och `docs/design.md` §8n: verkliga värden och filnamn.
- `docs/plan.md`: lägg till brief 77 i kodläget.

## Gör inte

- Rör inte Hem eller Följer.
- Ingen sortering på hållbarhet. Certifikat är inget filter.
- Ingen sökruta i sheeten.
- Inga ändringar i Supabase eller `fas05-datamodell.md` (Fas 0.5 är separat). Notera bara i rapporten att `originalPrice` och `conditionGrade` behövs där.
