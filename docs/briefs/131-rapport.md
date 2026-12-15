# Rapport brief 131: produktkort och Produktdetalj

*Claude Code, 2026-12-15.*

## Migrationen är körd
Daniel körde `20261215180000_card_price_is_from.sql` i produktion 2026-12-15. `db:verify` gick igenom efteråt: databasens "Från" stämmer med appens regel på alla 495 produkter, och **59 kort visar "Från"**.

## Vad som gjordes
1. **Lightbox:** när man drar för att stänga flyger bilden tillbaka till sin plats i karusellen och beskärs till dess form. Karusellen står på bilden man lämnade. Släpper man för tidigt fjädrar bilden tillbaka till helskärm. Med Minska rörelse tonar den bort.
2. **Liknande:** ny listvy "Liknande <produktnamn>" med samma skärm som "Mer som". Den öppnas från Visa liknande i menyerna och från "Visa fler" vid sektionen Liknande.
3. **"Från"** visas bara när erbjudandena har olika priser.
4. **Mellanslaget** vid nedsatt pris är borta.
5. **"Färg · <namn>"** står ovanför färgrutorna och byts med valet. Raden visas även när det bara finns en färg, om färgen har ett namn. Rutorna har färgnamnet som `accessibilityLabel`.

Dokument: `ia-karta.md`, `wireframes.md`, `design.md`, `designsystem.md`.

## Orsaken till 3: "Från" visades alltid
Texten var hårdkodad på Produktdetalj. **Produktkorten har aldrig visat "Från".** Kortens pris räknas i databasen, men den skickade inget om ifall priserna skiljer sig.

- **Så når det appen:** ett ja/nej-fält, `priceIsFrom`, per kort, i stället för antalet olika priser. Det räknas i `private.price_is_from` och följer med i listorna, Följer och hyllorna. Produktdetalj och egna listor räknar samma sak i appen (`isFromPrice`).
- **Effekt i dagens data:** 68 av 495 produkter har olika priser. På 56 av dem är det storlekar med olika pris hos samma butik.

## Orsaken till 4: mellanslaget
Det överstrukna priset började med två mellanslag, och strecket drogs även genom dem. Nu är det en egen text med ett vanligt avstånd emellan.

- Felet satt i koden mellan det nya och det överstrukna priset. Före det nya priset fanns inget extra mellanslag.
- Det fanns bara på produktkorten. Produktdetalj och butikskortet visar inget överstruket pris i dag.

## Var färgnamnen kommer ifrån
Från `variants.color` i databasen, som fylls av fältet `colour` i butikens fil. Zara-stolen har Grön, Rosa, Blå och Grå bland färgerna som säljs.

**Nio produkter saknar färgnamn, alla från HomeRoom.** De visar ingen färgrad, eftersom ingen av dem har flera färger att välja mellan:
- `by-rydens-golvlampa-hermine`
- `champion-nordic-vinoppnare-elektrisk`
- `fiskars-bestickset-16-delar-i-gavoask`
- `markslojd-garden-24-spot-3w-svart`
- `markslojd-kristallplafond`
- `philips-hue-hue-go-color-laddningsb-lampa`
- `skeppshult-minigryta-7-5-cm`
- `thermos-light-compact-0-5l`
- `tristar-baddvarmare-2-pers-bw-4752`

**Åtta modeller har samma namn på flera färger**, eftersom butiken bara anger grundfärgen. Blomus doftljus Fraga har till exempel två Rosa och två Grå. Namnet byts då inte när man väljer mellan dem.

## Kontroller
- `npx tsc --noEmit`: OK.
- Metro (`npx expo export --platform ios`): OK.
- `npm run db:verify`: alla kontroller gick igenom, med nya kontroller för "Från". Databasens del kördes efter migrationen och gick igenom.
- `npm run feed:verify`: alla kontroller gick igenom.
- **Migrationen** provades först i en tillfällig lokal Postgres med katalogens data och en förenklad kopia av tabellerna. Den gav samma svar som appens regel på alla 495 produkter och med sex olika filter. Övriga fält var oförändrade.
- **Simulator** (iPhone 17, mörkt läge): flygningen, färgraden, listvyn och priset med "Från" och överstruket pris såg rätt ut. Flygningen startades av tillfällig kod i en kopia och kördes i långsam takt. Priserna med "Från" och överstruket var påhittade i kopian.
- **Inte provat:** riktiga drag och tryck, flygningen i rätt hastighet, Minska rörelse, ljust läge, färgbyte och "Visa fler" vid sektionen.

## Beslut jag tog själv
- **Storlekar med olika pris räknas som olika priser**, även hos en enda butik. Annars ser det lägsta priset ut att gälla alla storlekar.
- **Visa liknande i ⋯-menyn på Produktdetalj** öppnar också listvyn. Samma val ska göra samma sak överallt.
- **Med ett filter på** räknas bara de erbjudanden som matchar filtret. Begagnat pris skrivs då "Begagnat från X kr".
- **"Färg · <namn>" ersätter** rubriken "Finns i N färger".
- Kryss och kantswipe stänger lightboxen med toning som förut. Briefen gällde bara drag.

## Avvikelser
- **"Från" utelämnas på nio kort trots olika priser.** Korten visar det lägsta nya priset, och på de nio finns ett billigare begagnat. "Från" hade då varit fel.
- **Ingen hörnradie när bilden landar.** Karusellen på Produktdetalj har raka hörn.

## Tillägg 2026-12-15: ingen färgrad utan namn och val
Daniel beslutade att raden "Färg" inte visas när färgnamnet saknas och det bara finns en färg. Det gäller de nio produkterna ovan. Finns det flera färger att välja mellan men namnet saknas står "Färg" kvar ovanför rutorna. tsc och Metro: OK efter ändringen.

## Testlista för Daniel
1. **Lightbox:** öppna en produkt med flera bilder, bläddra till en annan bild och dra nedåt. Bilden ska flyga tillbaka, och karusellen ska stå på samma bild. Prova även uppåt, snabbt, och efter att ha skrollat sidan lite.
2. **Avbryt draget:** dra lite och släpp. Bilden ska fjädra tillbaka till helskärm.
3. **Minska rörelse:** bilden ska bara tona bort.
4. **Visa liknande:** håll inne ett kort, och prova även en produkt som inte säljs längre. Listvyn ska öppnas.
5. **Visa fler** vid Liknande på Produktdetalj: samma lista.
6. **Pris på Produktdetalj:** Stol Zara ska visa "1 599 kr" utan "Från".
7. **Nedsatt:** välj filtret Nedsatt i en kategori och kontrollera avståndet till det överstrukna priset.
8. **Färg:** byt färg på Stol Zara. Namnet ska bytas.
9. **Kort med olika priser** ska visa "Från".
10. **Produkt utan färgnamn**, till exempel Thermos Light Compact: ingen färgrad.
