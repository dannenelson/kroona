# Rapport brief 111: sparade produkter som inte längre säljs

Klar 2026-12-07. En commit (se `git log`). tsc är rent, Metro bygger (`expo export --platform ios`) och `feed:verify` är grön.

**`db:verify` gick inte att köra hela vägen.** Den stoppas vid Riktigt konto (brief 89) av Supabases gräns för anonyma inloggningar ("Request rate limit reached"). Alla avsnitt före stoppet var gröna. Avsnitten efter som rör den här ändringen (Listmotorn, Hem och Följer, Storlek och mått, Säljs inte längre) kördes separat mot databasen och är gröna. En hel körning görs med brief 112.

**Ingen migration.** Databasen gav redan appen det som behövdes, så det fanns inget att provköra eller pusha.

**Kvar för dig:** testa på enheten. Spara en av produkterna nedan (sök fungerar inte, eftersom de inte finns i katalogen), eller öppna en egen lista där en sådan produkt redan ligger:
- `karup-japan-sangbotten-3`
- `rowico-home-bank-confetti-2-lador-2`
- `ac-design-furniture-skrivbordsstol-wilton`
- `ac-design-furniture-stol-zara-4`
- `ac-design-furniture-kontorsstol-laura`

De fem är riktiga produkter som saknar aktivt erbjudande sedan HomeRooms senaste fil. Se Öppet om hur du når dem.

## Inventering
- **Databasen:**
  - RLS visar en aktiv produkt så länge den har minst ett erbjudande som anon får läsa. Utgångna erbjudanden från en aktiv organisation är läsbara. En produkt vars erbjudanden alla har gått ut syns därför fortfarande för appen.
  - Listmotorns vyer (`list_offers`, `product_list`) har bara aktiva erbjudanden. Produkten finns alltså inte i katalogen, sök, Liknande eller kuraterade samlingar.
- **Appen:**
  - Varför produkten försvann ur egna listor: `toOffers` tar bara med aktiva erbjudanden, så produkten fick priset 0. Telefonens filter (`matchesState`) släppte sedan bara igenom produkter med ett pris, så den filtrerades bort tyst.
  - Produktdetalj klarade en produkt utan erbjudanden, men visade varken pris eller Köp hos, och ingen förklaring.
- **Bekräftat i data:**
  - 5 aktiva produkter har bara utgångna erbjudanden från en aktiv säljare.
  - 2 produkter (Testbutiken, dold) syns inte alls.

## Vad som gjordes
- **Markeringen:** `Product.unavailable` sätts i `toCardProduct` när produkten saknar aktivt erbjudande. Utgångna erbjudanden visas aldrig.
- **Synlighetsregeln (bara i appen):**
  - `useProductsBySlugs(slugs, { includeUnavailable })` släpper bara igenom produkter som inte säljs när en egen lista ber om dem:
    - Sparade produkter (`SavedProductsContext`)
    - egna samlingar och önskelistor (Samlingsdetalj)
    - Sparats rader
    - Spara i …
  - Övriga anropare får dem aldrig: dialogen, Fortsätt där du var, mixar och Kanske intressant.
  - `fetchProducts` utan slugs (urval ur katalogen) tar bort dem. Produktdetalj slår upp via slug och får dem.
- **Kortet** (`ProductCard`, `ProductCardText`):
  - bilden nedtonad
  - "Säljs inte längre" i prisets plats och storlek, `textSecondary`
  - ingen betygsrad och inga märken
  - skärmläsaren läser "…, säljs inte längre"
- **Kontextmenyn:**
  - **Ta bort ur listan** (`trash`): i Sparade produkter tar den bort bokmärket, i en samling eller önskelista tar den bort produkten. Snackbaren säger "**<produkt>** togs bort från **<lista>**".
  - **Visa liknande**.
  - Handlingen går via `ProductList` och `FilteredProducts` (`onRemoveItem`). Den finns bara i egna listor.
- **Produktdetalj:**
  - "Säljs inte längre" i prisets plats.
  - Rubriken Köp hos med "Ingen butik säljer den just nu." (`body`, `textSecondary`).
  - Finns begagnad hos visas som vanligt. Med ett aktivt begagnat erbjudande räknas produkten som såld.
  - Liknande: produkten finns inte i listmotorn, så Liknande hämtas ur samma kategori utan likhetsordningen. Provat på sängbotten: 25 sängar.
- **Filter i egna listor:**
  - Utan filter syns produkten och räknas i "N produkter".
  - Pris, skick, butik, i lager eller nedsatt döljer den.
  - Den hamnar sist vid prissortering.
  - Den påverkar inte prisintervallet eller om Pris visas.
- **Kontroller** (`scripts/verify-unavailable.ts`, i `db:verify`):
  - De 5 riktiga produkterna:
    - hämtas via slug som appen gör, och är markerade
    - har inga aktiva erbjudanden
    - finns inte i listmotorn
  - En produkt i katalogen görs utgången i en transaktion som rullas tillbaka:
    - som anon syns den fortfarande
    - den finns inte i kategorins lista, inte som liknande och inte i vyn efter uppdateringen
  - Telefonens filter: syns utan filter, döljs av vart och ett av de fem erbjudandefiltren.

## Avvikelser från briefen
- **Bildens opacitet är 0,5, ny token `motion.unavailableOpacity`.** `disabledOpacity` (0,35) blev för mörk mot mörk bakgrund. Briefen tillät båda.
- **Liknande på Produktdetalj tas ur samma kategori, inte i likhetsordning.** Likhetsordningen kräver att produkten finns i listmotorn, och det gör den inte när den inte säljs.
- **Hur produkten testades:** briefen föreslog att göra en sparad produkt utgången i testdata. Det behövdes inte, eftersom 5 riktiga produkter redan saknar aktivt erbjudande och används i kontrollerna. Den utgångna produkten prövas dessutom i en transaktion som rullas tillbaka, så ingen data ändrades och inget behövde återställas.
- **Kortet, Produktdetalj och menyn är inte testade på enhet.** De är prövade med tsc och Metro.

## Egna beslut
- **Utan migration.** Regeln ligger i appens datalager (`includeUnavailable`, `fetchProducts`). Databasen gav redan produkten via RLS och höll den utanför katalogen.
- **Sist vid prissortering**, eftersom produkten inte har något pris.
- **Produktdetaljens ⋯-meny är oförändrad** (Spara i …, Följ, Dela, Visa liknande). Briefens menyregel gäller kortet.

## Öppet
- **Säljs produkten bara av en dold eller inaktiv organisation syns den inte alls, inte heller i egna listor.** RLS kräver ett erbjudande som anon får läsa. Det gäller i dag bara Testbutikens två testprodukter. Om en riktig återförsäljare inaktiveras försvinner deras produkter ur folks listor. Det kräver en ändring i RLS eller en egen uppslagsfunktion. Vill du det?
- **De fem produkterna går bara att spara om de redan ligger i en lista**, eftersom de inte finns i katalogen. För att se kortet på enheten kan jag lägga en av dem i en egen samling åt dig via dev-sidan, eller så sparar du en produkt som går ut i nästa inläsning.

## Dokument
- `docs/plan.md`: designpunkt 8 är bockad.
- `docs/fas05-datamodell.md`: synlighetsregeln under Listmotorn och synlighet.
- `docs/wireframes.md` §1 och §8.
- `docs/design.md` §8i.

## Utanför uppgiften
- Gränsen för anonyma inloggningar slog till eftersom `db:verify` kördes många gånger i rad, och varje körning skapar gästkonton. Tål du en högre gräns i Supabase (Auth › Rate limits) för utvecklingen?
