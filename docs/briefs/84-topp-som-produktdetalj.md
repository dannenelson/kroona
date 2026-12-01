# 84 – Toppen under flikarna som Produktdetalj (Fas 0)

Brief 83 del 1 blev fel: `FixedTop` har en solid bakgrund med rubriken fast i den. **Det ska bort.** Daniel vill ha exakt samma mönster som Produktdetalj. Hitta inte på något nytt; återanvänd det Produktdetalj gör. Committa och pusha när tsc och Metro är gröna.

## Mönstret (från Produktdetalj, `app/product/[id].tsx`)

- **Samma kantblur och toning överst** som Produktdetalj (samma `EdgeFade`-variant och värden), ingen solid yta, ingen kant.
- **Tillbaka-knappen ligger fast** (glasknappen i `TopBar`), och eventuella knappar till höger likaså.
- **Allt innehåll skrollar bakom** toppen, även den stora rubriken.
- **Vid skroll tonar en liten rubrik in centrerad i toppen**, mellan tillbaka och höger sida, precis som titeln på Produktdetalj. Samma stil, samma tröskel och samma toning.

## Gäller

Idéer, Arkiv, Alla kategorier, Kategorivy, Alla områden, Områdesdetalj, Notiser, Inställningar, Profil och Sökresultat.
- Den stora rubriken (`screenTitle`) står överst i innehållet och skrollar med. När den försvinner under toppen tonar den lilla rubriken in.
- Arkivets pillar och Kategorivyns "Fråga AI" ligger i innehållet och skrollar med.
- **Sökresultat:** sökfältet (eller rubriken "Förslag från dialogen") skrollar med; den lilla rubriken i toppen är söktermen (eller "Förslag från dialogen").
- Ta bort `FixedTop` om inget annat använder den.

## Inventera först (kort, rapportera innan du bygger)

1. Exakt hur Produktdetalj gör: vilken `EdgeFade`-variant, hur titeln tonar in (komponent, tröskel, stil).
2. Om `ScreenHeader` kan bära mönstret, eller om `TopBar` + innehållsrubrik är enklast. Välj det som återanvänder mest.

## Verifiering

- tsc och Metro gröna.
- Skärmdumpar från en skärm skrollad till toppen och skrollad förbi rubriken, bredvid Produktdetalj i samma läge. Toppen ska se likadan ut.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/design.md` §0 (Kanter) och §8l: skriv mönstret som regel för alla skärmar under flikarna, med hänvisning till Produktdetalj. Ta bort det brief 83 skrev om fast topp med solid bakgrund.
- `docs/designsystem.md` §20 (`ScreenHeader`) och där `FixedTop` nämns.

## Gör inte

- Ingen solid bakgrund bakom toppen. Ingen fast stor rubrik.
- Rör inte flikarna Hem, Följer, Hitta och Sparat.
