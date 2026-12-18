# Kroona — Produkt

*Vad Kroona är och vad som är bestämt. Ändras sällan. Ersätter `Kroona_Sammanstallning.md` (byggd på spec v1.2, delvis föråldrad). Detaljer och motiveringar finns kvar i specen. Senast: 2026-11-26.*

## Vad
En svensk upptäcktsplattform för mode och heminredning som äger hela köpresan, från inspiration till köp. Pinterest-känsla, men på riktig produktdata (pris, lager, begagnat, hållbarhet) i stället för annonser.

**Varför:** Google, Meta och Amazon tjänar på att köpresan är rörig. Prisjämförare löser bara priset. Kroona har ingen dold agenda.

## För vem
- **Konsument:** designmedvetna, hållbarhetsintresserade, hämtar idag inspiration från Pinterest/Instagram/TikTok.
- **Återförsäljare:** små och medelstora D2C-varumärken, helst utan befintliga affiliate-avtal.
- **Start:** Sverige, kläder först, sedan inredning. Begagnat ingår i samma flöde som nytt från dag ett.

## Affärsmodell
CPA, provision per genomförd försäljning och aldrig per klick. "Ni betalar bara när ni säljer." Server-side tracking, last-click, 30 dagars click_id. (Detaljer: spec avsnitt 9–10.)

## Vision och UX-principer (Daniels formulering, 2026-11-18)
Göra köpresan enklare och roligare för alla konsumenter, oavsett intresse eller kategori, från inspiration och utforskning till köp.

1. **Hela resan täcks av fyra flikar** (Hem, Följer, Hitta, Sparat). Användaren ska alltid kunna vända sig till Kroona för hjälp.
2. **Hitta det som passar just mig:** specifikationer, pris, hållbarhet, plats och cirkularitet. Information om företagen man stöttar visas transparent.
3. **Användaren har kontrollen:** följ varumärken, företag, områden och samlingar (inte andra användare) för att styra vad som syns i Följer.
4. **Konsumenten betalar aldrig, och företag betalar inte för att vara med eller synas.** Provision tas bara när en försäljning gått genom tjänsten. Alla spelar efter samma regler.
5. **Delade önskelistor** (som GoWish) finns vid lansering (`spec-forslag.md` K). **Senare:** att följa andra användare.
6. **Innehållet ska vara relevant, bra och snyggt.** Referenser: Spotify (personlig, igenkänning) och Pinterest (upptäckt).
7. **Inga generella värderingar.** Vad som är viktigt (pris, hållbarhet, cirkularitet) skiftar från köp till köp. Kroona lär sig av det man aktivt söker och jämför, och användaren ska kunna se och rensa vad Kroona minns.

## Produkten
| Flik | Roll |
|---|---|
| **Hem** | Samlingspunkt, som Spotify: toppen med avatar (öppnar Profil) och klocka (Notiser), en kort hälsning som varierar efter tid på dygnet (lista i `lib/greetings.ts`, en slumpad rad per appstart), fältet "Vad är du intresserad av idag?", filterpillar direkt över innehållet, sedan hyllor med kort (samlingar, varumärken, områden, rekommendationer). **Fortsätt där du var** visar senaste dialoger, sökningar och öppnade samling (högst 4, senast använd först, mindre liggande kort 240×160; saknas bild används en stabil dämpad toning). Inga produkter i grid. Tryck öppnar ett eget läge. |
| **Följer** | Ett Pinterest-flöde (brief 59): produkter från det man följer (samlingar, varumärken och butiker, områden, personers samlingar) och inspiration som liknar det, **blandade jämnt** i ny slumpad ordning varje gång (öppning och pull-to-refresh). Ingen text säger varför en produkt visas. Två vyer (masonry, en kolumn), pillar som filtrerar (Alla, Kläder, Möbler, Begagnat, följda områden). Följer man inget: tomläge med områden. Riktig rekommendation är Fas 1+. |
| **Hitta** | Hitta produkter på tre sätt (brief 53): **sök** (fritext, träffar direkt), **dialog** (AI-hjälp att välja, med eller utan avgränsning till en kategori eller sökterm) och **kategorier** (Kläder, Möbler, Elektronik, Begagnat; "Visa fler" öppnar alla i ett 3-kolumnsgrid, A–Ö). Ett fält, "Ställ en fråga eller sök" (brief 66), både söker och frågar; standard är sök. **Arkiv** (brief 66): dialoger (när de fått minst ett svar) och sökningar sparas lokalt på enheten (Fas 0, ingen backend, högst 50 av varje) och kan öppnas igen från hyllan Tidigare (de 3 senaste), Arkiv och "Fortsätt där du var" på Hem; dialoger återupptas med hela historiken. Dialogen är en egen skärm med inline produktkort. **AI:n har inget namn i UI ännu.** Arbetsnamn för röstdialogen är **Kai** (könsneutralt, beslutat 2026-11-25; kräver varumärkes-, uttals- och betydelsekontroll innan det visas); aldrig "Kroona"; ingen text säger "Fråga Kroona" eller "Kroonas AI-guide". |
| **Sparat** | Det man sparat och följer, där man hanterar det. Flikar Mina samlingar \| Följer. "Sparade produkter" (bokmärket) först, sedan egna samlingar. Egna listor är **Samlingar** eller **Önskelistor** (brief 75), i var sin sektion. De kan redigeras (namn, och Privat/Publik för samlingar), få innehåll redigerat (ta bort produkter) och tas bort, via långt tryck eller mer-knappen på raden (lokalt, Fas 0; ordningen på produkterna kan inte ändras än). |

**Detaljvyer:** Produktdetalj, Samlingsdetalj, Partnerdetalj (varumärke/företag) och Profildetalj (personer). **Egen profil** (brief 64, dummy): avataren på Hem öppnar Profil (en panel från vänster, brief 135) med Sparade produkter, Mina samlingar, Inställningar (Utseende Ljust/Mörkt/System, notisväxlar, Om, Utvecklare) och Hjälp; klockan öppnar Notiser (från höger, dummy). Riktiga konton och notiser är Fas 1+. **Personer går att följa** (Daniel, 2026-11-20, brief 37): i Fas 0 som dummydata med lokal följ-lagring; riktig social funktion (konton, följarlistor, feed från personer, notiser, skapa profil) är Fas 1+. Masonry-grid (Pinterest-känsla) bor i detaljvyerna och sedan brief 59 i Följer.
Hem är det som är relevant nu, Följer är det man följer. Fliken hette Flöde fram till brief 44 (2026-11-23); route och fil heter fortfarande `feed`.

## Låsta beslut
- **Datamodell:** Produkt / Återförsäljare / Erbjudande. Nytt/Begagnat är en egenskap hos Erbjudandet.
- **Begagnat visas före nytt**, grupperat per tjänst, med fast prissortering. Prisläge: "Fast pris" eller "Auktion, bud från".
- **Nytt (Köp hos):** sorterbart, default pris.
- **Hållbarhet** informerar och dömer aldrig. Data visas neutralt.
- **Tillbaka-knappen** går alltid till skärmen man kom från.
- **Produktkort** (briefer 62, 68): textblocket är en komponent i två kolumner (text vänster, knapp höger, båda överjusterade); märke, namn och pris tätt, betyg på egen rad, tillsammans med hållbarhet ("★ 4,7 (312)" och lövet); namnet radbryter före knappen (max 2 rader). Företagsnamnet är inte klickbart på korten. På Produktdetalj står betyget direkt under namn och pris, märket öppnar företagets profil om den finns, och Spara är en rund ikonknapp på namnraden.
- **Spara på kort i gridar** ligger i kontextmenyn, som Pinterest, öppnad med långt tryck (bilden lyfts, bakgrunden suddas). Inga synliga CTA:er i gridar. På Produktdetalj ersätter en mer-knapp (⋯) Dela, och Dela ligger i dess meny. Mer-knappen öppnar en vanlig kontextmeny förankrad vid knappen, utan lyft bild och blur (beslutat 2026-11-27, brief 70; gäller även mer-knappen på egna samlingar i Sparat). Stora kort i en-kolumnsvyn i Följer och Produktdetalj har bokmärkesknapp på namnraden.
- **Kategorier** i demot: Kläder, Möbler, Elektronik (teknikprodukterna, sedan uppföljningen av brief 66) och Begagnat.
- **Hållbarhet på företag** (brief 69, dummy): hållbarhetsindex (samma skala som produkter), certifikat och hållbara initiativ visas på företagsprofilen. **Beslutat 2026-11-27:** företag utan uppgifter visas som "Ej redovisat" (inte dolt), som incitament till transparens, i linje med Spec §9 (byggs i brief 70). Tryck på indexet (produkt och företag) öppnar en sheet som visar hur siffran räknats fram. Se `docs/spec-forslag.md` B1.
- **Navigation till detaljvyer** (Produkt, Samling, Partner): öppnas med zoom från källelementet och stängs med swipe ned, kantswipe eller tillbaka-knappen till föregående skärm. Alla produktkort öppnar Produktdetalj, och man kommer alltid tillbaka till exakt den plats man kom från (se design.md §8c).
- **Egna samlingar** byggs i Fas 0 med lokal lagring (AsyncStorage). Två typer (Daniel, 2026-11-27, brief 75): **Samling** (privat eller publik, går att ändra efteråt) och **Önskelista** (alltid privat). Typen väljs när listan skapas och kan inte ändras. Önskelistor visas aldrig på publika ytor. Delning av önskelistor och reservation byggs i 0.5 före lansering (beslut 2026-12-15, `spec-forslag.md` K, design i `wireframes.md` §11).
- **Område** = kategori eller stil med kurerat innehåll (t.ex. Hemmakontor, Skandinavisk stil).
- **Följa** (varumärke, företag, område, samling) byggs i Fas 0 lokalt, med några förvalda följda i demot. Konton och följa användare är Fas 1+.
- **Personalisering:** Kroona minns lokalt vad man söker och jämför. Riktig personalisering över tid är Fas 1+.

## Datamodell (Fas 0, konkret) — brief 12
Typer i `types/catalog.ts`, data i `data/`, urvalsfunktioner i `lib/catalog.ts`.

| Typ | Fält | Fil |
|---|---|---|
| **Produkt** (`CatalogProduct`) | id, brand, name, imageUrl (kanonisk), aspectRatio, featured, sustainabilityScore, `isNewArrival` (märket "Nyhet", inte skick), category, style, gender/ageGroup (kläder), type (möbler: stol, soffa, bord, förvaring, belysning, matta, textil, dekor och sedan brief 48 **teknik**), `facts` (material, madeIn, certification, valfria). **Inget pris, inget skick.** | `data/products.ts` (`CATALOG`), bilder i `data/productImages.ts` |
| **Återförsäljare** (`Retailer`) | id, `kind: 'retailer'`, name, retailerType (`brand` · `store` · `secondhand`), brandName (för brand), description, values, presence (online, stores[]), initial, defaultFollowed | `data/retailers.ts` |
| **Erbjudande** (`Offer`) | id, productId, retailerId, price, **condition** (`new` · `used`), conditionNote och **pricing** (`fixed` = "Fast pris", `auction` = "Auktion, bud från") för begagnat, stock (`in_stock` · `few_left` · `out_of_stock`), shipping (text), url (dummy) | `data/offers.ts` |
| **Område** (`Area`) | id, `kind: 'area'`, name, description, filter (category, styles[], types[]), defaultFollowed | `data/areas.ts` |
| **Samling** (`Collection`) | som förut + `kind: 'collection'`, defaultFollowed, **`curator: { kind: 'kroona' \| 'retailer' \| 'user'; id? }`** (brief 29), filter `brand` · `style` · `products` (utvalda id:n) | `data/collections.ts` (`COLLECTIONS` = Hem/Följer, `RETAILER_COLLECTIONS` = varumärkens kollektioner, `ALL_COLLECTIONS`) |
| **Följbart** (`FollowTarget`) | `{ kind: 'retailer' \| 'collection' \| 'area' \| 'person', id }`. Följ-lagring: samlingar/varumärken i `FollowedCollectionsContext`, personer i `FollowedPeopleContext` (egen nyckel, tom från start). Områden saknar ännu lagring. | `types/catalog.ts` |
| **Person** (`Person`, brief 37) | id, `kind: 'person'`, name, handle, bio, initial, followers (dummy). Kurerar samlingar via `curator: { kind: 'user', id }` (`PEOPLE_COLLECTIONS`). DUMMYDATA. | `data/people.ts`, `data/collections.ts` |

**Sparade produkter och egna samlingar (Daniel, 2026-11-20, brief 32, ändrat i brief 35; namnet "Sparade produkter" sedan brief 61, tidigare "Gillade produkter"):** namnet är *samling* genomgående. **"Sparade produkter"** (bokmärket, data = `SavedProductsContext`, route `/collection/saved`) är **inte en samling** utan en egen specialrad överst i Sparat. **Egna samlingar** (`UserCollection { id, name, visibility: 'private' | 'public', productIds, createdAt }`, `types/catalog.ts`, lagras i AsyncStorage via `UserCollectionsContext`) är **oberoende** av Sparade produkter: en produkt kan ligga både där och i samlingar (invarianten från brief 32 är borttagen). Kurator `{ kind: 'user', id: 'me' }` visas som "Av dig". Omslag = mosaik av de fyra första produkterna.

**Spara (brief 40–41, Instagram-mönstret):** **Spara** (bokmärke) på Produktdetalj: **tryck = snabbspar** till Sparade produkter (snackbar med "Ändra"; nytt tryck tar bort, med egen snackbar), **långt tryck = kortet "Spara i …"**: **Sparade produkter** alltid överst, sedan egna samlingar; tryck växlar direkt och flera går. Länken "Ny samling" skapar en samling med produkten i. Produktkortets meny: Spara (snabbspar) och Spara i samling (kortet). "Sparade produkter" är namnet på den generella samlingen (kan inte raderas eller döpas om) och ligger som egen rad i Sparat.

**Sortering (brief 42):** egna samlingar (Mina samlingar, Spara i-kortet) och Följer-sektionerna (Varumärken, Personer, Samlingar) listas **A–Ö i svensk ordning** (Å, Ä, Ö sist, "Samling 2" före "Samling 10"), vid visning; **Sparade produkter ligger alltid först**. Hem-hyllor och kuraterade listor behåller sin medvetna ordning.

**Hem (brief 43):** hyllor med redaktionella kort (text på bilden; stående centrerad, liggande vänster) i fast ordning: Fortsätt där du var, Skapat för dig, Samlingar för dig, Fler i din stil (cirklar = varumärken och personer), Områden, Populära samlingar, Kanske intressant för dig. Produktkort behåller text under bilden. "Du följer" bor i Sparat → Följer.

**Katalogen (brief 48):** 20 dummyprodukter, en per lokal bild i `assets/dummy/products/` (500 px breda), id `'1'`–`'20'`: kläder och accessoarer (Filippa K, H&M, Lindex, J.Lindeberg, Weekday) och hem och teknik (påhittade märken, säljs via Nordic Nest och Royal Design). Teknik är en möbeltyp (`'teknik'`), och sedan uppföljningen av brief 66 flyttades teknikprodukterna (Retro Headphones, Smart Speaker, Over-ear Headphones) från kategorin Möbler till den egna kategorin **Elektronik**; typen är kvar. Nio återförsäljare: fem varumärken, två hembutiker, två andrahandstjänster. Fem redaktionella Kroona-samlingar med logotyp (Smarta hem, Gaming Deluxe, Handla hållbart, Second Hand, Second Life) utöver Skandinavisk och Urban stil. Sparade och följda id:n som inte längre finns hoppas tyst över (`knownProductIds`). **`assets/dummy/` (bilder och logotyper) ska bytas eller tas bort före publik release.**

**Logotyper (brief 47):** återförsäljar- och samlingslogotyperna i `assets/dummy/` tillhör respektive varumärke och är bara tillfälligt demomaterial. **De ska bytas mot licensierade filer eller tas bort före publik release.**

**Samling ↔ varumärke (Daniel, 2026-11-20, brief 29):** en samling är en kuraterad produktuppsättning med en kurator: Kroona (teman, editorial som Spotify-spellistor), ett varumärke (kollektioner) eller en användare (egna samlingar, senare). Ett varumärke är en egen entitet (`Retailer`, `brand`) med en egen sida, Partnerdetalj, som bär varumärkets kollektioner och alla dess produkter. Att varumärken skapar samlingar själva är Fas 1+; i Fas 0 är kollektionerna dummydata (`RETAILER_COLLECTIONS`, 2 vardera för J.Lindeberg och Filippa K). Varumärkes-filtersamlingarna J.Lindeberg och Filippa K i `COLLECTIONS` finns kvar tills Hem/Följer omarbetas (Följer, personalisering och följ-lagringen bygger på dem); kort för dem öppnar Partnerdetalj, och följ av varumärket använder deras id som nyckel (`getRetailerFollowKey`).

**Dummydata:** se Katalogen (brief 48). Förvalt följt i koden: alla Kroona-samlingar, inklusive varumärkesfiltersamlingarna J.Lindeberg och Filippa K. Inga områden är förvalt följda (`defaultFollowed` på områden används inte); om Hemmakontor och Mjukt hem ska vara det är ett öppet beslut (se `plan.md`). Fem produkter har tillfälligt långa testnamn (märkta `// TESTDATA` i `data/products.ts`).

**Bakåtkompatibilitet:** `PRODUCTS` (kortformatet `Product` i `types/product.ts`) härleds med `toCardProduct` (`lib/cardProduct.ts`): `price` = lägsta nya pris, annars lägsta begagnade · `isUsed` = inga nya erbjudanden (bara begagnat) · `isNew` = `isNewArrival` · `material` = `facts.material`. Befintliga komponenter och skärmar läser samma fält som förut och är oförändrade.

**Urvalsfunktioner** (`lib/catalog.ts`, rena, data som standardargument): `getOffers(productId, { condition, sort })` · `getNewOffers(productId, sort)` · `getUsedOffersByService(productId)` (grupperat per tjänst, fast prissortering) · `getLowestPrice(productId, condition?)` · `hasUsedOffer(productId)` · `getRetailer(id)` · `getProductsForRetailer(id)` · `getProductsForCollection(collection)` · `getProductsForArea(area)` · `getSimilarProducts(productId, limit)` (samma kategori, poäng för stil och möbeltyp).

## Faser
| Fas | Innehåll |
|---|---|
| **0 (nu)** | Demo med 20 dummyprodukter (brief 48, tidigare 56). Ingen backend, tracking eller provision. Målet är att visa pilotpartners. |
| 0.5 | Tekniken på riktigt, innehållet påhittat (beslutat 2026-11-30): AI-proxy, Supabase-databas, konton, produktfilsflöde och tracking mot en testbutik. Inga riktiga företag än. Se plan.md. |
| 1 | En riktig återförsäljare med riktig data och provision (tekniken finns redan från 0.5). |
| 2 | Cirka 100 användare via nätverk och waitlist. |
| 3 | Fler återförsäljare, kategorier och länder. |

## Principer
Konsumenten äger köpresan · Lugnt och sansat, aldrig hispigt · Polering är inget efterhandsarbete · Bygg för att hålla, inga genvägar · Transparens som fördel · Minimal funktion, maximal upplevelse

## Pilotkontakter
J.Lindeberg (varm intro) · RevolutionRace · Nordic Nest · Adtraction. Vinkel: konkret och teknisk (CPC-höjningar 2025) före abstrakt hållbarhetsvision.

## Avvikelser mot gamla dokument
- **Spec v1.19** avviker på flera punkter (flikroller, Hitta, chatthistorik i Fas 0, produktkort, hållbarhet på företag, Elektronik). Förslag på ändringar och öppna beslut finns i `docs/spec-forslag.md`.
- **Typsnitt och färg i Sammanställningen är föråldrade** (Cormorant/DM Sans, `#0F0F0E`). Gällande värden ligger i Design-dokumentet.
- **"Hero och glas parkerade"** gäller inte längre. Hero-hälsning och glas är beslutade.
- **"Konto från dag ett"** är ett Fas 1-krav. Fas 0 har inget konto eller backend.
- **Onboarding (5 steg)** är medvetet parkerad och inte planerad i Fas 0.
- **Flikarnas roller ändrades 2026-11-18.** Tidigare: Hem känt, Flöde upptäckt med masonry. Nu: Hem hyllor, Följer (hette Flöde till brief 44) följda. Wireframes, ia-karta och Spec bör justeras vid tillfälle.

## Fas 1+ (beslutat, ej i Fas 0)
- **Kommentarer på produkter** (2026-11-27): användare kan kommentera, andra ger tumme upp/ner (hjälpsam eller inte), profilen visar antal bidrag. Inte betyg. Betygens datakälla (bara bekräftade köp eller alla) är öppen. I Fas 0 finns dummybetyg.
- **Elektronik** är en testkategori; fler kategorier öppnas senare.
- **Antal följare** (brief 74, 2026-11-27): i Fas 0 är antalet på samlingar, företagsprofiler och personer dummydata (`followers`, +1 lokalt när användaren följer). Riktig följarräkning och följarlistor är Fas 1+.
- **Samlingar och Önskelistor** (Daniel, 2026-11-27): två typer av egna listor. Samling = spara och kategorisera, privat eller publik (Fas 0, lokalt). Önskelista = alltid privat; i Fas 0 bara typen och att den alltid är privat (brief 75). ~~**Fas 1+:** delning med andra användare ("Delas med dig") …~~ **Flyttat 2026-12-15 till före lansering** (`spec-forslag.md` K): delning via länk, "Delat med mig", reservation som ägaren inte ser, önskemål per rad och en webbsida i läsläge. Design i `wireframes.md` §11 (2026-12-18).
