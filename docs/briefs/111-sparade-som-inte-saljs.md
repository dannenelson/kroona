# 111 – Sparade produkter som inte längre säljs (designpunkt 8)

Designpunkt 8 i `docs/plan.md` (fynd brief 101). En sparad produkt som ingen butik säljer längre (inget aktivt erbjudande) försvinner idag ur Sparat utan förklaring. **Beslut (Daniel, 2026-12-07):** den ligger kvar **på sin plats** i listan och markeras. Annars är det konstigt att den försvinner och sedan dyker upp igen om en butik börjar sälja den. Committa och pusha när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/111-rapport.md`.

**Databasen:** behövs en migration, provkör den i en transaktion som rullas tillbaka och fråga sedan Daniel. Han kör pushen själv (`! npx supabase db push --remote --yes`).

## Inventera först (kort, i rapporten)

1. Var regeln "en produkt syns bara med ett aktivt erbjudande" sitter (vy, RLS, listmotorn, appen) och hur Sparade produkter, egna samlingar och önskelistor hämtar sina produkter.
2. Vad som händer med en produkt och dess erbjudanden när den försvinner ur en butiks fil (utgånget, borttaget?), och om produktens bild och fakta finns kvar.
3. Hur Produktdetalj beter sig för en produkt utan aktiva erbjudanden idag.

## Ändringar

**Synlighet:** i **egna listor** (Sparade produkter, egna samlingar, önskelistor) visas produkten även utan aktivt erbjudande, på sin plats i ordningen. **Ingen annanstans:** inte på Hem, i Följer, kategorier, sök, dialogen, liknande eller andras samlingar. Kommer produkten tillbaka i en fil blir den vanlig igen, utan att något behöver göras.

**Kortet** (alla vyer i egna listor, även en kolumn och mosaikens omslag är oförändrat):
- Bilden tonas ned (opacitet `disabledOpacity` 0,35 eller ett eget värde runt 0,5; välj det som läses bäst i båda lägena och lägg det som token).
- Priset ersätts av **"Säljs inte längre"** i `textSecondary`, samma storlek som priset. Betygsraden döljs.
- Inga märken på bilden (Nyhet, rabatt).

**Produktdetalj** för en sådan produkt öppnas som vanligt (bild, märke, namn, hållbarhet, fakta):
- Priset överst ersätts av "Säljs inte längre".
- Under rubriken "Köp hos": raden **"Ingen butik säljer den just nu."** (`body`, `textSecondary`) i stället för erbjudanden.
- "Finns begagnad hos" visas som vanligt om det finns aktiva begagnade erbjudanden (då räknas produkten inte som "säljs inte längre").
- Liknande visas som vanligt.

**Kontextmenyn** (långt tryck) på ett sådant kort i en egen lista: **Ta bort ur listan** (`trash`; i Sparade produkter samma som att avmarkera bokmärket) och **Visa liknande**. Övriga val (Spara i …, Följ, Dela) utgår för just dessa kort.

**Filter och antal:** i egna listor räknas produkten i "N produkter". Filter som kräver ett erbjudande (pris, skick, butik, i lager, nedsatt) döljer den när de är valda; utan sådana filter syns den.

## Verifiering

- tsc och Metro gröna; kontroller för synlighetsregeln (egen lista ja, katalogen nej).
- Gör en sparad produkt "utgången" i testdatan (t.ex. via Testbutikens fil eller en kontroll i en transaktion) och kontrollera listan, kortet, Produktdetalj och menyn. Återställ efteråt.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/plan.md`: bocka designpunkt 8.
- `docs/fas05-datamodell.md` (synlighetsregeln), `docs/wireframes.md` §1 och §8, `docs/design.md` §8i.

## Gör inte

- Ingen bevakning eller notis när produkten kommer tillbaka (Fas 1+, idébanken om du vill).
- Rör inte designpunkt 3 och 4.
