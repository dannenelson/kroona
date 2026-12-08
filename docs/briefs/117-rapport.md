# Rapport brief 117: butikskortet, Säljs hos på Filippa K och färgraden

Klar 2026-12-07. Tre commitar, var och en efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`. Daniel pushade migrationen `20261207160000_organization_rating_demo.sql` efter att den provkörts i en transaktion som rullades tillbaka.

**Kvar för dig:** testa på enheten i ljust och mörkt läge.
- **Oak Coffee Table och Weekday Black Studio Sneaker:**
  - Korten som i canvasen: chevron, platta och pris på en rad.
  - Utfällt: listan med ikoner och "<Butik> i Kroona ›", utan knapp.
  - "Inkl. frakt"-pillen.
- **Hasta Kuddfodral Ljuva:**
  - Färgerna ska stå i samma ordning på alla fyra.
  - Inget vitt blink vid byte.

## Inventering
- **Canvasen** ([Kroona – butiksraden på Produktdetalj](https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo)), artboards "Köp hos – ihopfällt" och "Utfällt B":
  - Kortet har padding 16.
  - Rad 1: chevron 32, platta 112 × 40 med radie 10, och pris 17/600.
  - Rad 2: betyg och index till vänster (12 px ikoner), frakt eller lager till höger.
  - Utfällt: hårlinje, sedan en lista med 20 px ikonkolumn och text 14/20 med 12 mellan raderna, och sist navigeringsraden med 14/500 och chevron.
- **Data:**
  - Butiksbetyg fanns inte, och migrationen lägger till det.
  - Retur och betalsätt saknas fortfarande.
  - Logotyper finns för 5 organisationer. Filippa K, Nordic Nest och Royal Design är vita i filen; H&M och Lindex är röda.
- **Tokens:**
  - Text 14/20 fanns inte (`body` är 15/22). `typography.bodySmall` är ny.
  - Radie 10 är `radius.tile`.
  - 17/600 är `typography.headline`.
- **Ikoner:** leverans och lager saknade ikon. `truck` och `package` är nya, ritade i ikonsystemets stil med linje 1,5.

## Del 1: butikskortet
- **`OfferCard`** ersätter `OfferRow`. Varje erbjudande är ett eget kort (`surface`, `radius.card`, ingen kant, padding 16), med 8 mellan korten. Gäller både Köp hos och Finns begagnad hos.
- **Rad 1:** chevron-knappen, plattan och priset med `link-external` 14, centrerade i höjd.
- **Rad 2:** startar under plattan.
  - Vänster: butiksbetyg (`star`), hållbarhetsindex (`leaf`), och på begagnat även Begagnat, skick och Auktion.
  - Höger: lager före frakt, enligt brief 116.
  - Text i `caption` `textSecondary`.
- **Plattan:**
  - Ljus i båda lägena (`overlay.logoPlateLight`, ny token, `paper50`), med hårlinje (`border`) i ljust läge.
  - Vita logotyper står kvar på den mörka plattan. Det avgörs ur SVG-filen (`isWhiteLogo`), så en mörk variant hamnar automatiskt på den ljusa plattan.
  - Utan logotyp: namnet i versaler (`label` 600, `overlay.logoPlateInk`).
- **Tryck och långt tryck** som förut.
- **Utfällt:** hårlinje och en lista med ikon och text, bara det som har data:
  - **Leverans:** `truck` och fraktexten.
  - **Lager:** `package`.
  - **Butiksbetyg:** "Butiksbetyg 4,6 av 5 (1 240 omdömen)".
  - **Hållbarhet:** "Hållbarhetsindex 4,2 av 5" som öppnar "Så räknar vi", eller "Hållbarhet ej redovisat. Butiken har inte redovisat sin hållbarhet hos Kroona än.".
  - **Sist:** under en hårlinje, "<Butik> i Kroona ›".
  - Knappen "Till <butik>" är borttagen.
- **Butiksbetyg (DUMMYDATA):**
  - `organizations.rating` och `review_count` är nya, med kolumnkommentarer.
  - Alla 12 organisationer med erbjudanden har fått värden, stabila ur sluggen: betyg 3,8–4,8 och 40–2 440 omdömen.
- **"Inkl. frakt"** är en `Pill` (`filter`, vald = inverterad) i stället för växeln.
- **Kontroller** (`scripts/verify-offer-card.ts`):
  - Betyg finns för alla med erbjudanden.
  - De tre vita logotyperna hamnar på den mörka plattan och övriga på den ljusa.
  - `isWhiteLogo` behandlar färg och standardsvart som icke-vitt.

## Del 2: Säljs hos på Filippa K
**Orsaken är inte hittad.** Allt jag kunnat pröva ger Säljs hos med Återbruket och Budrummet:
- **Databasen:** Filippa K har egna erbjudanden, plus begagnat hos Återbruket (Fringe Knit Poncho) och Budrummet (Woven Leather Tote). Alla är aktiva.
- **Listmotorn:** `product_facets` med `{ brand: 'Filippa K' }` ger Filippa K, Återbruket och Budrummet, både som anon och som inloggad anonym användare (rollen appen kör). Svaret tar cirka 110 ms. Begagnat räknas.
- **Sidans logik:** jag körde den i Node med appens egna moduler (`fetchRetailers`, `fetchBrands`, `getBrandOrRetailerPage`, `fetchFacets` och sidans filter). Resultatet är Återbruket och Budrummet.
- **Andra vägar in:** alla vägar till Partnerdetalj (Hem, Sparat, produkten, erbjudandet och samlingar) använder organisationens slug.
- **Listans huvud:** FlashList mäter om huvudet vid varje rendering, så att Säljs hos kommer efter första layouten borde inte dölja det.
- **Simulatorn:** jag försökte öppna sidan i iOS-simulatorn på en egen port (8099). Jag kom inte förbi systemdialogen "Öppna i Expo Go", så sidan är inte sedd. Servern och simulatorn är stängda, och din Expo-server är orörd.

**Gjort:** en kontroll i `scripts/verify-brands.ts` som räknar Säljs hos för Filippa K med sidans urval, som anon, och kräver Återbruket och Budrummet. Den är grön.

**Stängd (Daniel, 2026-12-08):** det var inget fel.

## Del 3: färgraden
- **Fast ordning:**
  - Modellens produkter som säljs står i slug-ordning, samma på alla färger (`lib/colorSiblings.ts`).
  - Den aktuella markeras där den står, även om den själv inte säljs.
  - Raden skrollar så att den aktuella hamnar i mitten när raden inte ryms.
- **Blinket, orsak:**
  - Vid bytet laddades den nya produktens stora bild först när heron byggdes om. Bara tumnageln fanns i cachen, från färgraden.
  - `ProductImage` tonar dessutom in en bild som laddas.
  - Medan ögonblicksbilden tonades ut syntes därför bildytans bakgrund, som är vit i ljust läge.
- **Blinket, rättning:**
  - Den nya produktens bild förladdas till minnet (`expo-image` `prefetch`) innan bilden tas och produkten byts. Tar det längre än `motion.swapPrefetchMs` (800 ms, ny token) byts den ändå, med tumnageln som platshållare.
  - Efter ett färgbyte ritas heron utan intoning (`HeroPager` `instant`).
- **Kontroll** (`scripts/verify-colors.ts`): modellens färger står i samma ordning på alla produkter i modellen (7 av 7 för Karups sängbotten).

## Avvikelser från briefen
- **Skick i den utfällda listan:** tjänstens egen skicktext (förut en egen rad) visas inte längre. Briefens lista har ingen skickrad, och skicket står redan i rad 2.
- **Hållbarhetsindexet** är en tryckbar rad med chevron, eftersom canvasen inte visar hur "Så räknar vi" ska nås.
- **Retur och betalning** visas inte, eftersom data saknas.
- **Inte testat på enhet.**

## Rättning efter rapporten (2026-12-08)
- **Signalerna och den utfällda listan i `OfferCard`** hade texten som React-nyckel. Två signaler kan ha samma text (betyg 4,2 och index 4,2), och då blev nyckeln dubbel.
- Nu har varje signal och rad en egen nyckel efter typ:
  - signaler: `rating`, `index`, `used`, `condition`, `auction`
  - utfällda rader: `shipping`, `stock`, `rating`, `sustainability`
- Inga andra listor i `OfferCard` har texten som nyckel.

## Dokument
- `docs/wireframes.md` §1, `docs/design.md` §8b och `docs/designsystem.md` §27 (OfferCard): kortet enligt canvasen, med länk.
- Samma tre dokument: pillen "Inkl. frakt" och färgradens fasta ordning och blink.
