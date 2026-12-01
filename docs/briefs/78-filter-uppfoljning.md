# 78 – Uppföljning av filter och sortering (Fas 0)

Uppföljning av brief 77 efter Daniels test på enheten (2026-12-01). Sex punkter i tre delar. Committa per del när tsc och Metro är gröna. Underlaget är `docs/wireframes.md` §10, `docs/designsystem.md` §26 och `docs/design.md` §8n. Uppdatera dem där den här briefen ändrar något.

## Inventera först (kort)

1. Var `ProductListView` och `useSessionViewMode` används och hur Följer växlar mellan masonry och en kolumn.
2. Hur Samlingsdetalj och Partnerdetalj ritar "Produkter · N" och `ResultBar` (`showCount`).
3. Hur `SavedProductsContext` och `UserCollectionsContext` lagrar ordningen på produkterna (läggs nya sist eller först?).
4. Hur produktkortet räknar fram sitt pris (`lib/cardProduct.ts`?).

## Del 1: Bugg i Följer

- **Bugg:** byter man från en kolumn till masonry ligger en-kolumnsvyn kvar ovanpå masonry (kort i full bredd täcker gridden). Troligen från omflyttningen till `ProductListView` i brief 77. Bara en vy får vara monterad och synlig åt gången. Kontrollera samma sak på de fem produktlistorna.

## Del 2: Antal, sortering i egna listor och Fråga-knappen

**Antal på samma sätt överallt (Daniel):** antalet står i resultatraden ("9 produkter") på alla produktlistor, inte i en rubrik ovanför.
- **Samlingsdetalj** (även Sparade produkter, egna samlingar och önskelistor): ta bort rubriken "Produkter · N". Filterraden kommer direkt under hero, och resultatraden visar antalet.
- **Partnerdetalj:** sidan har flera sektioner, så rubriken "Produkter" (med ikon) ligger kvar, men utan " · N". Antalet står i resultatraden.
- `ResultBar` visar alltså alltid antalet. Ta bort `showCount` om den inte behövs längre.

**Sortering i egna listor (Daniel):** Sparade produkter, egna samlingar och önskelistor har inte "Rekommenderat". Val: **Senast sparad** (förvald) · Lägst pris · Högst pris. "Senast sparad" = omvänd ordning mot när produkten lades till (den ordning listan redan lagras i; inga nya tidsstämplar behövs om ordningen finns). Övriga listor är oförändrade.

**Fråga-knappen i Kategorivy (Daniel):** pillen "Fråga om Möbler" flyttar från egen rad till **höger om rubriken**, på samma rad, och heter **"Fråga AI"** (ikon `stars`). Den öppnar dialogen avgränsad till kategorin, som idag.
- `ScreenHeader` får en valfri `action` till höger om rubriken. Pillen: höjd 36 (som filterraden), `surfaceRaised`, `stars` 16 + `label`. Mittlinjerad mot rubrikens första rad.
- Rubriken radbryter före pillen och går aldrig in under den.
- Filterraden flyttar upp till där pillen låg.

## Del 3: Priset på kortet och dialogens chips

**Priset följer filtret:** när ett filter som rör erbjudandet är valt (Skick, skick A–F, Butik, I lager, Nedsatt, Pris) visar produktkortet **lägsta pris bland de erbjudanden som matchar**, inte produktens vanliga lägsta pris.
- Är det priset från ett begagnat erbjudande: "Begagnat" före priset, i samma stil som Produktdetalj ("Från lägsta pris", brief 13).
- Är det nedsatt: ordinarie pris överstruket efter priset, i `caption` `textTertiary`. Ingen färg.
- Utan sådana filter: som idag.
- Sorteringen på pris använder samma pris som kortet visar.

**Dialogens chips skrollar i sidled:** raden är en horisontell scroll. Tryck på ett chip (eller på stjärnan) öppnar dialogen. Inget chip blir avklippt utan att man kan skrolla fram det.

## Verifiering

- tsc och Metro gröna efter varje del.
- Följer: växla vy flera gånger i båda riktningarna, bara en vy syns.
- Sparade produkter: lägg till en produkt, den hamnar först med "Senast sparad".
- Kategorivy med långt kategorinamn (testa med en tillfällig lång titel, committa inte): rubriken radbryter före pillen.
- Välj Begagnat i Kläder: korten visar begagnatpriset med "Begagnat". Välj Nedsatt: överstruket ordinarie pris.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `wireframes.md` §10 (Per skärm, sortering, Kategorivy) och §2 (Samlingsdetalj utan rubriken).
- `designsystem.md` §26 (`ResultBar`, `ScreenHeader` med `action`, sortering för egna listor) och §20 (`ScreenHeader`).
- `design.md` §8l (Kategorivy: Fråga-pillen) och §8n.

## Gör inte

- Ingen väg från dialogen till Sökresultat (det är en egen uppgift).
- Rör inte Hem.
