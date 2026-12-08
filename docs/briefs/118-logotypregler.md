# 118 – Regelverk för butikslogotyper

Butikslogotyperna på Produktdetalj varierar i storlek (fast bredd, olika mycket luft i filerna), i bakgrund (ljus och mörk platta) och har ibland en kant; namn i text bryts på två rader (FILIPPA K). **Beslut (Daniel, 2026-12-08):** ett regelverk som gör logotyperna jämna och tåliga, likt Prisjakt. Committa och pusha när tsc, Metro och kontrollerna är gröna. Rapport i `docs/briefs/118-rapport.md`.

## Inventera först (kort, i rapporten)

1. `BrandLogo`, `RETAILER_LOGOS`, `RETAILER_LOGO_FILL` och hur OfferCard (brief 117) väljer ljus/mörk platta.
2. Var logotyperna används: OfferCard, Partnerdetalj (hero-cirkeln), Sparat → Följer, ProfileCard, PartnerCard.
3. Logotypfilernas format och hur mycket luft de har.

## Regelverket

1. **En platta.** Alltid samma ljusa platta (nära vit, egen token) i båda lägena. **Ingen kant, ingen mörk platta.** Radie som idag.
2. **Mindre luft, större logotyp.** Plattan som idag (112 × 40, justera om det behövs för att likna canvasen), inre luft ca **6 px uppe/nere och 10 px på sidorna**.
3. **Lika optisk yta.** Varje logotyp beskärs till sin synliga form (ingen tom luft i filen), och skalas sedan så att den täcker ungefär **lika stor yta** som de andra, inom plattans innerbredd och innerhöjd: breda ordbilder begränsas av bredden, korta och kvadratiska av höjden. Ersätt de handmätta `RETAILER_LOGO_FILL`-värdena med beskärningen. En konstant för målytan, så att den går att justera.
4. **Vita logotyper:** en logotyp i en enda färg som är vit (eller ljus) ritas i **svart** på plattan. Flerfärgade ljusa logotyper: visa namnet i text i stället (punkt 5). Ingen annan omfärgning.
5. **Utan logotyp:** butikens namn i text på plattan, mörk text (`label` 600), **alltid en rad**, krymper till minst 11 px och kortas med ellipsis om det ändå inte ryms. Aldrig två rader.
6. Samma regler överallt där en butikslogotyp visas på en platta. Cirklarna (Partnerdetalj, Fler i din stil, Sparat) använder samma beskärning och optiska yta inom cirkeln.

## Verifiering

- tsc och Metro gröna; en kontroll som beräknar den optiska ytan för alla logotyper i `RETAILER_LOGOS` och visar att de hamnar inom några procent av målet (eller begränsas av plattan).
- Woven Leather Tote, Double-breasted Blazer och Brass Pendant Set: Filippa K, Royal Design, Nordic Nest, Lindex, Återbruket och Budrummet ser lika stora ut, alla på ljus platta utan kant, FILIPPA K på en rad.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/design.md` (logotyper, §8f och §8b) och `docs/designsystem.md` §18: regelverket.
- `docs/plan.md`: ersätt punkten "Portalen: butikslogotyper i två varianter" med kraven nedan.

## Kraven till portalen (bara dokument, byggs i portaltråden)

- **Format:** SVG i första hand (skalar skarpt i alla storlekar: kort, cirkel, varumärkessida; alltid transparent; exakt beskärning; liten fil). **PNG godtas** med transparent bakgrund och minst 600 px bredd.
- **Version för ljus bakgrund** (positiv: mörk eller i varumärkets färg) krävs. Kroona färgar aldrig om en logotyp utöver regel 4.
- Portalen beskär luften automatiskt och visar förhandsgranskning på plattan och i cirkeln i rätt storlek, och varnar vid låg kontrast mot plattan.
