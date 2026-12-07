# Rapport brief 107: shimmer, produkthylla i dialogen och startförslag per kategori

Klar 2026-12-07. Tre commitar, var och en efter grön tsc och Metro (`expo export --platform ios`):
- `d7d2539` del 1: shimmer på skelettet.
- `d73e880` del 2: produkthylla i dialogen.
- `ca6c931` del 3: startförslag och text per kategorigrupp.

Dokumenten ligger i en egen commit efter dessa.

**Kvar för dig:** testa på enheten i ljust och mörkt läge (punkterna under Verifiering).

## Inventering

1. **`components/LoadState.tsx`:** skelettet bestod av vanliga `View` med `styles.block` (`colors.placeholder`) i tre former: `ProductGridPlaceholder` (två kolumner: bild och två textrader), `ShelfPlaceholder` (rubrikrad och en rad kort) och `ScreenPlaceholder` (bild överst och tre rader). Används på Kategorivy, Område, Samling, Sparat, Följer (feed), Partner, Produktdetalj, dev-sidan och `FilteredProducts`, och `ShelfPlaceholder` i alla hyllor på Hem.
2. **`app/dialog.tsx`:** produkterna visades med `ProductGrid compact` (masonry i två kolumner) i en rad i full bredd, inne i `ProductGridErrorBoundary`. `SCOPED_STARTERS` (fyra förslag för alla avgränsningar) och `GENERAL_STARTERS` låg i skärmen. Tomlägets text var "Berätta mer, så hjälper jag dig välja inom X."
3. **Hems "Kanske intressant för dig"** (`RecommendedProductsRow`): en egen horisontell `ScrollView` med `ProductCard` med `fixedHeight` 148 och bredd 140 (lokala konstanter i filen).
4. **Kategoriträdet** (`data/categoryTree.ts`): tre rötter på nivå 1: Mode (Kläder, Skor, Väskor, Accessoarer), Hem & inredning (Möbler, Belysning, Textil, Dekor, Kök & servering) och Elektronik (testkategori). Begagnat är ingen kategori i trädet. Kategorivyn öppnar dialogen med `scope` = kategorins namn.

## Vad som gjordes

### Del 1: Shimmer
- Ny `SkeletonBlock` i `LoadState.tsx` ersätter alla block i de tre platshållarna. Inga anropare ändrades.
- En gemensam klocka (`makeMutable`) på UI-tråden går så länge minst ett block finns, så alla block har samma fas. Varje block mäter sin plats i fönstret (`measureInWindow`), och bandet räknas i skärmkoordinater. Det ser alltså ut som ett band som sveper över hela skärmen, inte ett per block.
- Bandet är en `LinearGradient` (genomskinligt → `colors.placeholderShimmer` → genomskinligt), 140 brett och lutat 20°. Svepningen tar 1 400 ms, sedan en paus på 600 ms, och upprepas.
- **Minska rörelse:** inget band. Blocken pulserar i opacitet 1 → 0,6 → 1 (1 100 ms per halva) med en egen gemensam klocka.
- Tokens: `motion.shimmer` (`sweep`, `pause`, `angle`, `band`, `pulse`, `pulseMinOpacity`) och färgrollen `placeholderShimmer` i `theme/colors.ts` (vit 5 % i mörkt, vit 55 % i ljust).

### Del 2: Produkthylla
- Ny delad komponent `components/ProductShelf.tsx`: en horisontell `ScrollView` med `ProductCard` (`fixedHeight`) och `spacing.gutter` emellan, som börjar vid skärmmarginalen. Den används nu på två skärmar.
- Kortmåtten flyttade till temat som `productCard.shelf` (140 / 148).
- `RecommendedProductsRow` använder `ProductShelf`, och utseendet är oförändrat.
- I dialogen ligger hyllan under bubblan (`spacing.md`) med negativ marginal (`-spacing.screenMargin`), så att den skrollar ut till skärmkanten. Felgränsen ligger kvar runt hyllan.
- Tryck och långt tryck sköts av `ProductCard` som på Hem (zoom till Produktdetalj, kontextmenyn).
- Skrollankaret från brief 82 är orört. Det mäter frågans rad, och hyllan har fast höjd.

### Del 3: Startförslag och text
- Ny datafil `data/dialogStarters.ts` med `GROUP_STARTERS` per nivå 1, `GENERAL_STARTERS` och `startersFor(scope)`.
- Tomlägets text är nu "Berätta vad du letar efter inom X, så hjälper jag dig att utforska." Utan avgränsning är texten oförändrad.
- Uppslaget kontrollerades med ett skript: Mode, Kläder och Sneakers ger Mode-förslagen. Möbler, Belysning och Kök & servering ger Hem-förslagen. Elektronik, Begagnat, en sökterm och ingen avgränsning ger de allmänna.

## Egna beslut
- **Gruppen slås upp på namnet.** Avgränsningen är kategorins namn (det är den som visas i toppen och sparas i arkivet), så `startersFor` letar upp namnet i trädet och tar roten. Då fungerar det också för sparade dialoger utan att arkivets format ändras. Namnen i trädet är unika.
- **En sökterm som avgränsning ger nu de allmänna förslagen.** Det gäller dialogen från Sökresultat. Förut fick den samma förslag som en kategori. Briefen säger "annat eller okänt: de allmänna".
- **"Jag vet inte än" försvann** ur förslagen, eftersom den inte finns i briefens listor.
- **Färgrollen `placeholderShimmer` ligger i `colors.ts`, inte i `motion.ts`.** Färger hör hemma där, och rörelsevärdena ligger i `motion.shimmer`.
- **Bandets plats mäts när blocket läggs ut.** Om skelettet sedan skrollas (t.ex. under en övergång) kan bandets fas skilja lite mellan block. Skelett syns kort, så jag har inte lagt till mätning vid skroll.

## Avvikelser från briefen
- Inga mot innehållet. Hyllans kort är exakt Hems (140 / 148), och värdena för shimmern är mina förslag (se ovan) för dig att justera på enheten.

## Verifiering
- tsc är rent och Metro bygger efter varje del.
- **Inte testat på enhet eller simulator.** Det gäller shimmern (ljust och mörkt läge, Minska rörelse), hyllan (sidledsskroll, frågan överst) och förslagen från en Mode- och en Hem-kategori. Därför finns inga testfrågor i arkivet att ta bort.

## Dokument
- `docs/plan.md`: punkt 2, 6 och 7 under Designtråden är bockade.
- `docs/design.md`: shimmer-raden i §8 (och en hänvisning i raden "Ny hämtning"). Hyllan, tomläget och förslagen står i §8l.
- `docs/wireframes.md` §7 (Dialog) är uppdaterad.

## Utanför uppgiften
- `components/ProductGrid.tsx` har prop:en `compact` som bara dialogen använde. Den kan tas bort om ingen annan använder den (inte gjort).
