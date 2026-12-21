# Kroona — Informationsarkitektur

*Levande dokument. Alla skärmar/flöden oavsett fas, taggade med vilken fas de hör till. Syfte: den samlade bilden — vad finns, vad kopplar till vad, vad är kvar. Master ligger i repot (`docs/ia-karta.md`), projektet är en spegel.*

**Statuskoder:** ✅ Byggd · 🚧 Delvis byggd · ⬜ Ej byggd

*Uppdaterat 2026-11-26 (efter briefer 38–69). Tidigare 2026-11-18 — flikarnas roller ändrade (se produkt.md): **Hem** = hyllor med kort, **Följer** = uppdateringar från det man följer, **Hitta** = sök, dialog och kategorier (brief 53), **Sparat** = det man sparat och följer. Masonry-grid flyttar in i detaljvyerna. Följa (varumärke, företag, område, samling och — sedan brief 37 — person) byggs lokalt i Fas 0. Profildetalj för personer finns som dummy i Fas 0; social funktion är Fas 1+. Se även `Resan` (journey × flikar).*
*Tidigare: 2026-08-21 — detaljvyerna wireframade, Egna samlingar flyttad till Fas 0.*

**Område** = kategori eller stil med kurerat innehåll (t.ex. "Hemmakontor", "Skandinavisk stil").

---

## Fas 0 — Demo-appen (nuvarande scope)

| Skärm | Syfte | Kopplar till | Status |
|---|---|---|---|
| **Hem** | Samlingspunkt, som Spotify: topp (avatar → Profil, logotyp, notiser → Notiser (brief 64), varierande hälsning efter tid på dygnet, `lib/greetings.ts`), fältet "Vad är du intresserad av idag?" (öppnar Sökläget, brief 53), filterpillar direkt över innehållet (ordning brief 63), sedan hyllor (brief 43): Fortsätt där du var · Skapat för dig · Samlingar för dig · Fler i din stil (varumärken + personer) · Områden · Populära samlingar · Kanske intressant för dig. Inga produkter i grid. | Samling-, Partner-, Profil- och Produktdetalj, Hitta | ✅ Hyllor byggda (brief 43, 63). Fortsätt där du var: dialoger, sökningar och samling (senast använd, 240 × 160). Kvar: filterpillarna filtrerar inget, mixar saknar destination (Områden öppnar Områdesdetalj sedan brief 54), hyllström/rankning egen brief. "Du följer" flyttad till Sparat → Följer. |
| **Följer** | Pinterest-flöde (brief 59): det man följer (samlingar, varumärken/butiker, områden, personers samlingar) och inspiration som liknar det, blandat jämnt och omblandat vid öppning och pull-to-refresh. Rubrik + vyväljare (masonry / en kolumn, hålls under sessionen), filterpillar (Alla, Kläder, Möbler, Begagnat + följda områden). Tomläge när man inte följer något: "Följ något som du gillar", fyra områdeskort och "Se alla områden". | Produktdetalj (från båda vyerna), Områdesdetalj och Alla områden (tomläget) | ✅ Fas 0 dummylogik (brief 59). Fas 1+: riktig rekommendation, uppdateringskort, oändlig scroll (visar högst 40). |
| **Hitta** | Hitta produkter på tre sätt (brief 53): **fritextsök** (träffar direkt), **dialog** (AI-hjälp, med eller utan avgränsning) och **kategorier** (brief 54). Startsida: rubrik, fältet "Ställ en fråga eller sök" (brief 66), hyllorna Idéer för dig · Tidigare · Kategorier · Områden och stilar. AI:n har inget namn i UI. Kategorier: fyra kort (109 × 150) i en rad som rullar i sidled. Hyllan **Tidigare** under Idéer: senaste 3 dialoger och sökningar, Visa fler → Arkiv. | Sökläge, Sökresultat, Dialog | ✅ Fas 0 (brief 53, 54). Kvar: jämförelse, undernivåer i kategorier |
| **Sökläge** (`app/search.tsx`) | Aktivt fält: "Sök efter ”ord”" → Sökresultat, "Fråga om ”ord”" → Dialog, förslag (typer, områden, samlingar) eller de 5 senaste sökningarna (ur arkivet, brief 66). Nås från fältet på Hem, Hitta och Sökresultat. | Sökresultat, Dialog | ✅ Fas 0 (brief 53) |
| **Sökresultat** (`app/results.tsx`) | Träffar för en sökning eller en idé: fält, pillar Alla/Nytt/Begagnat, antal, banner "Osäker på vad du behöver?" → Dialog med avgränsning, produktgrid. Lokal sökning utan backend (`lib/search.ts`). | Produktdetalj, Dialog, Sökläge | ✅ Fas 0 (brief 53). Pris och Stil ej byggda |
| **Kategorivy** (`app/category/[id].tsx`) | Kläder, Möbler, Elektronik (teknikprodukterna, sedan uppföljningen av brief 66) eller Begagnat (`data/categories.ts`): rubrik, "Fråga om …" → Dialog med kategorin som scope, antal, pillar (Möbler: typer; Kläder: kön, eftersom typ saknas för kläder; Begagnat = skick: Kläder/Möbler), produktgrid. Nås från Kategorier på Hitta och Alla kategorier. | Dialog, Produktdetalj | ✅ Fas 0 (brief 54) |
| **Alla kategorier** (`app/categories.tsx`) | Alla kategorier i ett rutnät med 3 kolumner, bokstavsordning (svensk sortering, Å Ä Ö sist), kort som kategorikorten på Hitta (uppföljning brief 66; tidigare en rad per kategori). | Kategorivy | ✅ Fas 0 (brief 54). Undernivåer senare |
| **Alla områden** (`app/areas.tsx`) | Alla områden i 2-kolumnsgrid. "Visa fler" på Områden (Hem) och Områden och stilar (Hitta). | Områdesdetalj | ✅ Fas 0 (brief 54) |
| **Områdesdetalj** (`app/area/[id].tsx`) | Rubrik, beskrivning, Följ (lokalt, samma mekanism som samlingar; syns i Sparat → Följer → Områden), antal, produktgrid. Från områdeskorten på Hem och Hitta. | Produktdetalj | ✅ Fas 0 (brief 54) |
| **Idéer** (`app/ideas.tsx`) | Alla idékort i en kolumn. "Visa fler" på Idéer för dig (Hitta). | Sökresultat | ✅ Fas 0 (brief 54) |
| **Dialog** (`app/dialog.tsx`) | Chatten som tidigare låg i Hitta-fliken, nu egen stackskärm utan flikfält. Params `query` (första frågan) och `scope` (avgränsning, visas som pill och styr systemprompten). Startförslag när den är tom. | Produktdetalj | ✅ Fas 0 (brief 53). Röst och historik ej byggda |
| **Arkiv** (`app/archive.tsx`) | Alla tidigare dialoger och sökningar (brief 66), lokalt på enheten (Fas 0, AsyncStorage, högst 50 av varje). Grupperat Idag / Igår / Tidigare, pillar Alla / Dialoger / Sökningar. Långt tryck: Öppna / Ta bort; "Rensa allt" med bekräftelse; tomläge. Tryck öppnar dialogen (återupptas med historiken) eller sökresultatet. | Dialog, Sökresultat | ✅ Brief 66. |
| **Sparat** | Det man sparat och följer. Flikar Mina samlingar \| Följer. "Sparade produkter" (specialrad, inte en samling) först, sedan egna samlingar (rader/kort). Följer i sektioner. Egna samlingar kan redigeras (Fas 0, lokalt): långt tryck eller mer-knappen på raden → Redigera (namn och Privat/Publik, brief 75), Redigera innehåll (ta bort produkter, Klar), Dela (platshållare), Ta bort samling (bekräftas). Mina samlingar i två sektioner, Samlingar och Önskelistor (brief 75). Mer-knappen öppnar en förankrad meny vid knappen (brief 70); långt tryck lyfter som förut. | Samlingsdetalj, Partnerdetalj | ✅ Byggd (brief 35, 37, 61, 67; redigera egna samlingar 2026-11-26). Kvar: ordning i samlingar, eget omslag. |
| **Produktdetalj** | Fördjupning: hållbarhet, begagnat och nytt, liknande produkter, spara. Nav för stegen Jämför och Köp. Märket öppnar varumärkets profil om det finns en (brief 65, tillägg; inte på produktkorten). Mer-knapp (⋯) med förankrad meny i stället för Dela-knappen; hållbarhetsindexet öppnar "Så räknar vi" (brief 70). | Från alla produktkort | ✅ Byggd (brief 13–22, 60, 62, 65 och uppföljningar, `app/product/[id].tsx`) |
| **Samlingsdetalj** | Innehåll i en stil-/temasamling eller egen samling, med masonry-grid. Följ/Avfölj, eller Dela/redigera för egna. Parallax på hero och samma hero som företagsprofilen (brief 65 med tillägg): logotyp eller titel, raden "vad av vem" (tryckbar till kuratorn), Följ och antal följare (brief 74); "Produkter · N" under hero. ⋯-meny uppe till höger (brief 74): egen samling Byt namn/Redigera innehåll/Dela/Ta bort, andras Följ/Sluta följa och Dela. | Från samlingskort, Sparat | ✅ Byggd för kuraterade samlingar (brief 28, `app/collection/[id].tsx`). Kurator: Kroona (teman) eller varumärke (kollektioner), brief 29. Egna samlingar och "Sparade produkter" ("Av dig", ingen Följ), brief 32/35. |
| **Mer som <namn>** (`app/more-like/[id].tsx`) | Fler produkter i samma kategorier eller från samma varumärken som en egen samling eller önskelista, utom de som redan ligger i den. Filter och sortering som övriga produktlistor. Från "Hitta fler" i Samlingsdetaljens hero. | Produktdetalj | ✅ Brief 127 |
| **Liknande <produktnamn>** (`app/similar/[id].tsx`) | Hela listan med liknande produkter, samma urval som sektionen Liknande på Produktdetalj. Filter och sortering som Mer som. Från "Visa liknande" i produktmenyerna och "Visa fler" vid Liknande på Produktdetalj. | Produktdetalj | ✅ Brief 131 |
| **Följer per typ** (`app/following/[type].tsx`) | Alla varumärken, butiker, personer, områden eller samlingar man följer, senast följd först. Rubrik "<Typ> du följer" (brief 128). Från "Visa alla" i Sparat → Följer. | Partner-, Profil-, Områdes- och Samlingsdetalj | ✅ Brief 127 |
| **Partnerdetalj** | Varumärkes-/återförsäljarprofil: värdegrund, geografisk närvaro, produktgrid. Följ/Avfölj. Hero (brief 65): lägre, svagare toning, rund logotyp + namn, områden under, Följ till höger med antal följare under (brief 74); parallax. ⋯-meny (brief 74): Följ/Sluta följa <namn>, Dela. Antal vid rubrikerna ("Samlingar · N", "Produkter · N"). Hållbarhet (brief 69): index, certifikat (kort med förklaring) och initiativ, bara när data finns. Sedan brief 70 visas Hållbarhet alltid, med "Ej redovisat" när index saknas; indexet öppnar "Så räknar vi". | Från varumärkescirklar (Hem: Fler i din stil), Sparat → Följer och raden "Kollektion av …" i Samlingsdetaljens hero | ✅ Byggd för varumärken (brief 29, `app/partner/[id].tsx`) med Samlingar-hylla. Sedan brief 48 öppnas även butiker och andrahandstjänster ("Om butiken" / "Om tjänsten", produkter via erbjudanden). |
| **Profildetalj** | En person: avatar, namn, @handle, följare, bio, Följ, hyllan Samlingar (personens publika samlingar). | Från Följer (Personer), raden "Samling av …" i Samlingsdetaljens hero, ProfileCard | ✅ Fas 0 dummy (brief 37, `app/profile/[id].tsx`). Social funktion Fas 1+. |
| **Profil** (`components/profile/ProfileHome.tsx`) | Den egna profilen, en **panel från vänster** (brief 135) från avataren på Hem, 85 % bred med appen nedtonad bakom: avatar, namn, @handle, räknare (Följer, Sparade) och rader Min profil · Inställningar · Hjälp · Logga ut (gäst: Logga in, ingen Min profil), versionen subtilt längst ner (brief 141; Sparade produkter och Mina listor borttagna, de finns i Sparat). Kryss uppe till vänster, tryck utanför eller drag åt vänster stänger. | I panelen: Inställningar, Hjälp (platshållare), Visningsnamn. Stänger panelen och går ut i appen: Min profil (egna Profildetaljen, med Redigera profil som öppnar panelen på Inställningar) | ✅ Brief 64, 89–91, 133–135. Ny struktur brief 141. |
| **Notiser** (`app/notifications.tsx`) | Från klockan på Hem, glider in **från höger**: 7 dummynotiser grupperade Idag / Tidigare, tomläge "Inga notiser än". Prick på klockan vid olästa; försvinner när sidan öppnats (gäller sessionen). | – | ✅ Dummy (brief 64). Riktiga notiser och push är Fas 1+. |
| **Inställningar** (`components/profile/SettingsPage.tsx`) | Undersida i profilpanelen (brief 135, ordning brief 141): Profil (Profilbild, Visningsnamn, Användarnamn, Publik profil), Utseende (Ljust / Mörkt / System, sparas lokalt, gäller direkt), Notiser (undersida: kanaler, notistyper som dummyväxlar, önskelistor alltid på), Konto (Inloggad med, Radera konto), Utvecklare (Komponenter (dev), bara i utvecklingsläge). Versionen ligger längst ner i panelen. Tillbakapil på kryssets plats. | Visningsnamn, Användarnamn, Publik profil och Radera konto i panelen; Komponenter (dev) i appen | ✅ Brief 64, 90–91, 133–135. Dev-sidan nås bara härifrån. |
| **Följa (lokalt)** | Följ varumärke, företag, område eller samling. Lagras lokalt, några förvalda i demot. | Följer, Sparat | ✅ Lokalt (`FollowedCollectionsContext` för samlingar, varumärken/butiker och områden; `FollowedPeopleContext` för personer). Förvalt följs alla Kroona-samlingar. |
| **Egna samlingar** | Två typer (brief 75): **Samling** (privat eller publik) och **Önskelista** (alltid privat). Skapa/döpa/privat-publik/flytta produkter mellan samlingar | Sparat, Samlingsdetalj, Spara i … | ✅ Skapa (med typval), redigera namn och synlighet, redigera innehåll (ta bort produkter), ta bort (AsyncStorage, `UserCollectionsContext`). Kvar: flytta mellan samlingar, ordning, eget omslag. Delning, "Delat med mig" och reservation: före lansering, se raderna nedan. |
| **Dela önskelista** (sheet) | Dela länk, kopiera, mottagare, ny länk, sluta dela (wireframes §11a). | Önskelista, Sparat | ✅ Byggd (brief 137, `components/wishlist/ShareWishlistStep.tsx`) |
| **Detaljer** (sheet, hette Önskemål) | Storlek, antal och kommentar per rad i en egen önskelista (§11b). Mottagaren ser dem som Önskemål. | Önskelista (kortets detaljrad, menyn), Produktdetalj från egen önskelista | ✅ Byggd (brief 137, `components/wishlist/WishStep.tsx`) |
| **Delad önskelista** (mottagare) | Samlingsdetalj "Önskelista av <namn>" med läge och Reservera per produkt. Under fliken "Delat med mig" i Sparat (§11c–d, egen flik sedan 2026-12-21). | Produktdetalj, Sparat | ✅ Byggd (brief 137: `app/o/[token].tsx`, `app/collection/[id].tsx`, `components/wishlist/`). Gästens läsläge i `GuestWishlist`. |
| **Webbsida för delad önskelista** (`kroona.com/o/<token>`, förslag) | Läsläge med köplänkar och Hämta appen, inga reservationer (§11e). | App Store, Google Play, butiker | ⬜ 0.5 före lansering |
| **Onboarding** (5 steg) | Smakinsamling | Hem (första körning) | ⬜ Medvetet parkerad |

## Fas 1 — Första återförsäljaren + konto

| Skärm/funktion | Syfte | Status |
|---|---|---|
| Konto/inloggning | Krävs för cross-device, click_id-koppling | ⬜ |
| Riktig social funktion (konton, följarlistor, feed från personer, notiser, skapa profil) | Kräver att andra konton existerar | ⬜ Fas 1+. Att följa personer och Profildetalj finns som dummy i Fas 0 (brief 37). |
| Riktig personalisering | Kroona lär sig av vad man söker och jämför, användaren kan se och rensa | ⬜ Fas 0 har bara lokal dummy |
| Chatthistorik/arkiv (Hitta) | Spara, lista, återuppta konversationer | ✅ Fas 0 lokalt (brief 66): Arkiv (`app/archive.tsx`) och hyllan Tidigare. Synk mellan enheter, sök i historiken, namngivning och delning är Fas 1+. |
| Riktiga publika samlings-URL:er | Delning utan app | ⬜ |
| Återförsäljardashboard | Provision, attribution | ⬜ |
| Push/retention | Prissänkning, nya produkter i följd samling | ⬜ |
| Säkerhetsskuld | Anthropic-nyckel bort från klienten | ⬜ **Före publik distribution** |

## Fas 2+ — Skalning

| Idé | Status |
|---|---|
| Socialt lager (t.ex. "nyligen aktiva profiler") | 💡 Idé, se idebank |
| ~~Önskelistor (som GoWish)~~ | Flyttad till före lansering (spec-forslag K, 2026-12-15) |
| Internationalisering | Arkitektur förberedd, ej aktiverad |

---

## Öppna frågor
- Flikroller: **avgjorda 2026-11-18** (se överst och Resan). Wireframes uppdaterade efter det byggda 2026-11-26.
- Hem: hyllordning och korttyper avgjorda i brief 43. Öppet: oändlig hyllström och rytmregel, ClusterCards plats.
- Följa: var ligger "följ"-knappen på produktkort, om alls?
