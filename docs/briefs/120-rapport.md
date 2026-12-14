# Rapport brief 120: bara Google Sans Flex

Klar 2026-12-14. En commit efter grön tsc (appen och portalen), Metro (`expo export --platform ios`), portalbygget (`vite build`), `db:verify` och `feed:verify`. Brieffilen är incheckad i samma commit. Skärmdumpar på enhet har jag hoppat över, enligt Daniel.

**Kvar för dig:** titta på Hem, Produktdetalj, Samlingsdetalj och Sparat i ljust och mörkt läge. Se särskilt punkterna under "Bedömning" nedan.

## Ändrade filer
- **`theme/typography.ts`:**
  - `fonts.display600` och `display700` är borttagna. Stilarna har fått vikt och spärrning enligt briefens tabell:
    - `display` 500/−0,8, `title1` 500/−0,5, `title2` 500/−0,3.
    - `greeting` 400/−0,6, `screenTitle` 500/−0,6.
    - `headline` 500/0, `price` 500.
  - `TypeStyle` tar nu också `letterSpacing`.
  - Ny `fontWeights` (fontnamn → vikt) för webben.
  - `letterSpacing.tight` är borttagen, eftersom den inte används längre.
- **`app/_layout.tsx`:** Familjen Grotesk laddas inte längre. Google Sans Flex 400, 500 och 600 laddas som förut.
- **`package.json`, `package-lock.json`:** `@expo-google-fonts/familjen-grotesk` är avinstallerad. Patchen för screen-transitions är kontrollerad och fortfarande applicerad.
- **`components/EditorialCard.tsx`:** stora samlingskort (`titleProminent`) skrev över spärrningen med `letterSpacing.tight` (−0,5). Nu används `display`s egen spärrning (−0,8).
- **`components/ScreenHeader.tsx`:** kommentaren nämnde Familjen Grotesk.
- **Portalen (`portal/src/theme.ts`, `portal/src/styles.css`):**
  - Familjen Grotesk-filen och `--font-display` är borttagna.
  - Varje typografisteg ger nu `--type-*-weight` och `--type-*-tracking` ur appens tokens.
  - Sidrubriken (h1) använder `display` med vikt 500 och spärrning −0,8 i stället för 700 och −0,01em.
  - Avsnittsrubriken använder `headline`s vikt (500 i stället för 600).
- **Docs:**
  - `docs/design.md` §0, §4 (inledning, regel och tabell med tracking), §8e, §8i, §8k, §8l, §8m, §8h (CTA), §10 och §12 (portalen).
  - `docs/designsystem.md`: hälsningen, CTA-titeln, priset på produktkort och stora samlingskort.

## Sökning efter hårdkodade fontnamn och vikter
- **Inga träffar:** inga `FamiljenGrotesk`, `GoogleSansFlex_`-strängar eller `fontWeight` utanför temat i appen.
- **Kvar med `fonts.ui600` (token, inte hårdkodat):** fetstil i löptext (`MarkdownText`), namn i snackbar, kortåtgärder i Sheet, kompakt knapp (`Button` `labelCompact`), initialer (`Avatar`), siffror i `CountBadge` och namn på logotypplattan (`BrandLogo`). Det är betoning i brödtext eller små etiketter, inte rubriker, så jag har låtit dem vara.

## Egna beslut
- **De redaktionella stilarna** (`editorialLarge/Medium/Small`, titlar på bildkort) stod inte i tabellen men använde Familjen Grotesk 600. De har fått Google Sans Flex 500 som övriga rubriker. Ingen spärrning är satt, och storlekarna är oförändrade.
- **Portalen** fick samma vikter och spärrning som appen via tokens, eftersom beslutet gäller "appen och sajten".

## Bedömning: var vikten kan bli för svag eller för tung
Jag har inte sett något på enhet, så det här är förväntningar att kontrollera. Inga storlekar är ändrade.

- **Titlar på bildkort** (`editorialLarge/Medium/Small`, 500 på foto med scrim) och **stora samlingskort** (`display` 500 på foto): risk för för svagt mot bild. Förslag om det inte håller: 600 bara för text på foto, som undantag i `EditorialCard`. Ett alternativ är en starkare scrim.
- **`greeting` 400 i 28 px** på Hem kan kännas tunn bredvid avatar och ikoner. Förslag: 500 om den försvinner. Briefen anger 400 med avsikt, så jag har inte ändrat.
- **`headline` 500** används också som titel på stora knappar (CTA, medium). Den kompakta knappen (`labelCompact`) är kvar på 600, så små knappar blir nu tyngre än stora. Förslag: sätt `labelCompact` till 500. Jag har inte ändrat det, eftersom knappar inte nämns i briefen.
- **Priser i 500** (`price`, butikskortet, produktkort) blir mindre framträdande. På Produktdetalj bär storleken det, men på små produktkort kan priset smälta in i namnet (400). Förslag: behåll 500 och se om det räcker. Annars 600 bara på produktkort.
- **Bredd:** Google Sans Flex är bredare än Familjen Grotesk. "Vardagsuniform" på små områdeskort (`editorialSmall` 16/20, uppmätt 115 av 126 px med Familjen Grotesk) kan nu brytas mellan ord, eller trycka mot kanten. Den tätare spärrningen på `display` (−0,8) motverkar detta på stora kort. Små kort har ingen spärrning. Kontrollera Områden på Hem.

## Avvikelser från briefen
- **Skärmdumpar:** inga tagna, enligt Daniel.
- **`portal:verify` har en kontroll som fallerar:** "ett ändrat pris ger 1 offer_changed och updated_offers = 1". Den fallerar på samma sätt utan mina ändringar (kontrollerat med `git stash`). Den gäller importen och inte typografi, så jag har inte rört den.

## Utanför uppgiften
- **Felet i `portal:verify`:** detaljen visar `stock in_stock→null` vid en prisändring. Importen verkar alltså nollställa lagret när bara priset ändras. Värt en egen brief.
