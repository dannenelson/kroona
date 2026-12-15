# Kroona — Plan

*En sida. Svarar på "vad jobbar vi med nu, och vad kommer sen". Uppdateras när något ändras, aldrig med nya idéer (de går till `idebank`). Senast: 2026-12-04.*

## Mål för Fas 0 (bekräftat 2026-11-17)
Ett demo i telefonen som Daniel kan visa en pilotpartner och som håller i en 5-minuters genomgång av hela köpresan: **Hem → Produktdetalj → Samling → Sparat**, plus Hitta och Följer.

**Klart när:** de fyra tabbarna och tre detaljvyer (Produkt, Samling, Partner) är byggda på 56 dummyprodukter, i både mörkt och ljust tema, utan att API-nyckeln ligger i klienten. *(Katalogen är sedan brief 48 20 produkter med lokala bilder; flikarna, detaljvyerna och båda temana är byggda. Kvar: API-nyckeln.)*

## Nu — ett aktivt spår åt gången
| # | Spår | Klart när |
|---|---|---|
| 0.1–0.3 | Dokument, repo-inventering, designgrund | ✅ Klart 2026-11-17–19 |
| 1 | **Fas 0-demot, skärm för skärm via briefer** (38–75 klara 2026-11-20–27) | Flikarna, detaljvyerna, Profil/Notiser/Inställningar och arkivet är byggda (se Kodläge). Pågår: polering via korta uppföljningar. Nästa brief väljer Daniel. |

## Kodläge (inventerat 2026-11-26, commit `08b05e0`)

| Yta | Specat | Designat | Byggt |
|---|---|---|---|
| Hem | ✅ | ✅ | ✅ Topp med avatar (Profil), klocka (Notiser) och varierande hälsning (`lib/greetings.ts`), fältet "Vad är du intresserad av idag?", pillar (filtrerar inget än), hyllor: Fortsätt där du var (dialoger, sökningar och samling, senast använd, 240 × 160), Skapat för dig, Samlingar för dig (logotyp eller titel), Fler i din stil, Områden, Populära samlingar, Kanske intressant för dig. |
| Följer | ✅ | ✅ | ✅ Pinterest-flöde (brief 59): följt och inspiration blandat, masonry / en kolumn, pillar som filtrerar, pull-to-refresh, tomläge. Dummylogik. |
| Hitta | ✅ | ✅ | ✅ Sök, dialog och kategorier (brief 53–54). Hyllor Idéer, Tidigare (3 senaste) och Kategorier (fyra: Kläder, Möbler, Elektronik, Begagnat), Områden och stilar. Arkiv och Alla kategorier (3-kolumnsgrid). Dialoger och sökningar sparas lokalt och återupptas (brief 66). Kvar: jämförelse, röst. |
| Sparat | ✅ | ✅ | ✅ Mina samlingar \| Följer, Sparade produkter, rader/kort. Egna listor: Samlingar och Önskelistor (brief 75) i var sin sektion; skapa med typval, redigera namn och Privat/Publik, redigera innehåll, ta bort (lokalt). Följ-ikoner efter typ och läge (brief 67). Kvar: ordning i samlingar, eget omslag (idébanken). |
| Produkt-, Samlings-, Partner- och Profildetalj | ✅ | ✅ | ✅ Produktdetalj (+ lightbox, betyg under priset, rund Spara på namnraden, märket öppnar profilen). Samlings- och Partnerdetalj med gemensam hero (`ProfileHero`), parallax, antal vid rubrikerna; Partnerdetalj med områden och hållbarhet (brief 69; "Ej redovisat" och "Så räknar vi" brief 70). Mer-meny (⋯) förankrad vid knappen på Produktdetalj och i Sparat (brief 70; Produktdetaljs val brief 71). Produkter kan sakna hållbarhetsindex ("Ej redovisat", tre testprodukter) och snackbaren har plus/minus-märke på miniatyren (brief 71). Produktkortets meny: Följ <märke>, Dela (platshållare) och Visa liknande fungerar (brief 72). Följ via meny bekräftas med snackbar, Visa liknande har ikonen `images`, och rubrikerna på Produkt- och Partnerdetalj har ikoner (brief 73). Samlingsdetaljens hero som företagsprofilens med "vad av vem", antal följare (dummy) under Följ och ⋯-meny på Samlings- och Partnerdetalj (brief 74). Profildetalj för personer (dummy). |
| Filter och sortering i produktlistor | ✅ | ✅ | ✅ Brief 77: filterrad (Filter-pill med antal, snabbval), resultatrad (sortering, vyväljaren delad med Följer), Filter-sheet och dialogens chips i Kategorivy, Sökresultat, Områdes-, Samlings- och Partnerdetalj. Dummyattribut (storlek, färg, material, ordinarie pris, skickgrad, lager) ersätts i Fas 0.5. Kvar: dialogen öppnar inte Sökresultat än, så chipsen visas bara från dev-sidan. |
| Profil, Notiser, Inställningar | ✅ | ✅ | ✅ Dummy (brief 64): egen profil, notiser med olästprick, inställningar med Ljust/Mörkt/System (sparas), dev-sidan. |
| Onboarding | parkerad | — | — |

**Fynd från inventeringen 2026-11-17 (läge nu)**
1. ~~Datamodellen är den gamla~~ ✅ Produkt / Återförsäljare / Erbjudande sedan brief 12, katalogen 20 produkter sedan brief 48.
2. ~~Bara mörkt tema~~ ✅ Ljust, mörkt och system (brief 64), `userInterfaceStyle: automatic`.
3. ✅ Tokens i `theme/`.
4. ✅ `expo-blur`, Familjen Grotesk och Reanimated installerade.
5. `tsc --noEmit` utan fel.
5b. ✅ Katalogen läses från Supabase sedan brief 87 (`lib/db/`); `data/` används bara av seed och för undantagen ovan i steg B.
6. ~~API-nyckeln ligger i klienten~~ ✅ Dialogen går via Supabase-proxyn `claude-proxy` sedan brief 76 (modell `claude-sonnet-5-5`, verifierad 2026-11-30).
7. Skräp kvar, se Teknisk skuld.

## Fas 0.5 — tekniken på riktigt, innehållet påhittat (beslutat 2026-11-30)
Daniel vill inte vänta på ett avtal med en återförsäljare för att få tekniken att sitta. Därför läggs en fas mellan 0 och 1: databas, inloggning, tracking och AI-proxy byggs på riktigt, men fylls med påhittade företag och produkter. När en riktig partner finns byter vi data, inte teknik. Fas 1 blir då bara "riktig återförsäljare, riktiga pengar".

| Steg | Vad | Daniel gör |
|---|---|---|
| A | ✅ **AI-proxy:** nyckeln ut ur appen (Supabase Edge Function `claude-proxy`, brief 76, deployad 2026-11-30, projekt i EU) | Skapade Supabase-projekt, nyckel som secret, deploy |
| B | **Databas:** produkter, företag, samlingar, följningar flyttar från telefonen till Supabase. **Del 1 klar (brief 86, 2026-12-01):** schema som migrationer i `supabase/migrations/`, RLS på alla tabeller, vyn `product_cards`, bilder i Storage (`catalog`), `npm run db:seed` (läser `data/`) och `npm run db:verify`. **Del 2 klar (brief 87, 2026-12-01):** appen läser katalogen från Supabase via `lib/db/` (TanStack Query, `staleTime` 5 min, platshållare och felläge med "Försök igen"). `data/` är källa för seed; appen importerar bara undantagen (idéer, notiser, dummyanvändaren, färger, söksynonymer, Begagnat-kortet). Nya kolumner: `categories.image_url`, `collections.position`, `organizations.position`. Följarsiffror och förvalda följningar är dummy i `lib/db/dummy.ts`. | Lade in `SUPABASE_SECRET_KEY` och `SUPABASE_DB_PASSWORD` i `.env.local` |
| C | **Inloggning:** så att samlingar och önskelistor följer med mellan enheter. **Beslutat 2026-12-02** (`fas05-datamodell.md` Del 2): anonymt konto från start, Apple och e-post med kod. **Del 1 klar (brief 88, 2026-12-02):** anonymt konto vid start, sparat, egna listor och följningar i Supabase (engångsimport från telefonen), förvalt följda i databasen, AI-proxyn kräver användar-JWT med tak 100 anrop per dygn. **Del 2 klar (brief 89, 2026-12-02):** inloggning med Apple och e-post med kod, ihopslagning med befintligt konto (`merge-guest`), bara riktiga konton kan göra något publikt, handle bekräftas första gången. **Steg C klart (brief 90, 2026-12-02):** logga ut (Profil, bara på enheten) och radera konto (Inställningar → Konto, även för gäster) via Edge Function `delete-account`. Hem visar rätt avatar och hälsning. **Brief 91 (2026-12-02):** egna listor och att följa personer kräver konto, publik eller privat profil och användarnamn i Inställningar → Konto, Apple-knappen i designsystemet (knappstorlek medium), token `danger` och röd notisprick. | Apple Developer-konto + .p8-nyckel, SMTP på kroona.com |
| D | ✅ **Produktfil in** (klart 2026-12-04): samma flöde som en riktig återförsäljare ska använda. **Ändrat 2026-12-02:** testas med en riktig fil, HomeRoom by Ellos via Awin (källtyp `nätverk`, länkar ut via Awins spårningslänk), plus en liten testfil för styrda fall (prisändring, försvunnen produkt, felrad). Edge Function som bearbetar i omgångar. Bilder kopieras till Storage (normaliserad data, inget beroende av butikens servrar). Urval i 0.5: 25 produkter per kategori, 2 bilder per produkt (cirka 475 produkter; Daniel delar gratisnivån med andra projekt). Kategorimappningen ligger i `supabase/mappings/homeroom-categories.csv`. Ordning (ändrad 2026-12-02, eftersom appen hämtar hela katalogen till telefonen): ✅ **D0** kategoriträdet beslutat (`fas05-datamodell.md`, Kategoriträdet) · ✅ **D1, brief 94** (klar 2026-12-02, se `docs/briefs/94-rapport.md`) inläsning av HomeRoom och Testbutiken, kategoriträdet i databasen och appen, matchning regel 1–5, fel, utgånget, bilder till Storage, `product_cards` tas bort · ✅ **D2, brief 95** (klar 2026-12-03, se `docs/briefs/95-rapport.md`) produktlistorna (Kategorivy, Sökresultat, Område, Samling, Partner, Liknande) hämtar sidvis, och filter, sortering, sökning och antal räknas i databasen; virtualiserade listor; läsbara slugs för dummyprodukterna. Därtill (Daniel 2026-12-03): Nyhet räknas inte för en källas första inläsning, Testbutikens produkter döljs i appen, Alla kategorier följer trädets ordning, samma bild får finnas på flera produkter, och köp-knappen öppnar erbjudandets länk direkt (tillfälligt, tills redirect och klicklogg byggs i steg E). Mål: appen ska kännas lika snabb med 475 produkter som med 20 (Daniels test 2026-12-03: kontextmenyer, Hem & inredning och filtersheeten svarar med lång fördröjning) · ✅ **D2b, brief 96** (klar 2026-12-03, se `docs/briefs/96-rapport.md`) Hem-hyllorna, Följer, samlingskort, SaveSheet och Profildetalj utan hela katalogen (`useCatalog` tas bort) · ✅ **D2d, brief 97** (klar 2026-12-03, se `docs/briefs/97-rapport.md`) tumnaglar (cirka 540 px) för kort och mosaiker, skapade vid inläsningen, och `expo-image` för cache (Daniel 2026-12-03) · ✅ **D2c, brief 98** (klar 2026-12-03, se `docs/briefs/98-rapport.md`) dialogen söker i databasen i stället för att få katalogen i systemprompten · ✅ **D3, brief 99** (klar 2026-12-03, se `docs/briefs/99-rapport.md`) modeller (varje färg en egen produkt, kopplad till en modell; beslut 2026-12-03, `fas05-datamodell.md`) och matchningskön med beslut (slå ihop, koppla modell, avvisa, dela) via Studio · ✅ **brief 100** (klar 2026-12-04, se `docs/briefs/100-rapport.md`) AI-inställningar i databasen (modell och gränser, ändras utan deploy) och byte till Claude Haiku 5.5 för lägre kostnad (Daniel 2026-12-03) · ✅ **D3b, brief 101** (klar 2026-12-04, se `docs/briefs/101-rapport.md`) fältkällor, rangordning mellan källor, låsta fält, plus två fynd från 99 (inga dolda säljare som kandidater, `model_unlink`) · **D4** första delen av portalen: Kroona-admin › Inläsningar och Kategorimappning, bara Daniel. Teknik beslutad 2026-12-04: statisk React-app (Vite) i `portal/`, på Loopia under `portal.kroona.com` (`foretagsportal-ia.md`). Wireframes godkända 2026-12-04 (Claude Design), design i `design.md` §12. ✅ **Brief 102** klar 2026-12-04 (se `docs/briefs/102-rapport.md`): portalen med Källor och inläsningar, En inläsning och Kategorimappning; portalen publicerad på `portal.kroona.com` 2026-12-04 (adminflaggan satt samma dag). Flyttar en del av Fas 1 hit | ✅ Flödet nedladdat (Awin-format) och adressen i `.env.local`. ✅ Programvillkoren lästa 2026-12-02: säger inget om bilder eller lagring av flödesdata; jämförelsetjänst och mobiltrafik är tillåtna partnertyper; ingen SEM, CSS bara med skriftligt tillstånd. Provision räknas exkl. moms och frakt (viktigt för steg E). Före publik release: be Awin om skriftligt besked om att spara bilder |
| E | ✅ **Tracking och provision** (byggt 2026-12-04) mot en testbutik (klick ut, köp tillbaka, Pending > Confirmed > Paid). **Beslutat 2026-12-04** (`fas05-datamodell.md` 1c, `spec-forslag.md` I): båda spåren byggs i 0.5, klicket först, sedan direkt och sist nätverk. ✅ **E1, brief 103** (klar 2026-12-04, se `docs/briefs/103-rapport.md`, provad i telefonen) klicket: tabellen `clicks`, Edge Function `go` (POST från appen, GET för webben), köp-knappen via `go`, `cid` för direktbutiker och `clickref` för Awin, Testbutiken nåbar för admin, `testbutiken-v5.csv` med länkar till `testbutik.kroona.com` · ✅ **E2, brief 104** (klar 2026-12-04, se `docs/briefs/104-rapport.md`; provad i telefonen mot `testbutik.kroona.com`: Pending → Confirmed → Paid, hel retur → Cancelled, delretur → lägre provision) direktspåret: konverteringar med historik, avvisade rapporter, organisationens provisionssats, returperiod och nyckel, konverterings-API (köp, hel retur, delretur), Confirmed via pg_cron, Paid via adminfunktion, testbutiken på Loopia, de sex testfallen i 1c · ✅ **E3, brief 105** (klar 2026-12-04, se `docs/briefs/105-rapport.md`; Awin svarar 200 med 0 transaktioner, fall 1–11 provade med påhittade transaktioner) nätverksspåret (köp utan Kroona-klick sparas märkta, beslut 2026-12-04): Awins Publisher API (transaktioner, matchning på clickref, Awins statusar och belopp) med pg_cron · ✅ **E4, brief 106** (klar 2026-12-04, se `docs/briefs/106-rapport.md`; kvar för Daniel: publicering på Loopia) portalen: Köp och provision i Kroona-admin (klick, köp, avvisade, Awin-körningar, markera Paid), med läsfunktion för avvisade rapporter (fynd brief 104). Ordervärdet räknas exkl. moms och frakt i båda spåren. Inga riktiga köp hos HomeRoom i 0.5 (Daniel 2026-12-04) | E2: underdomänen `testbutik.kroona.com` på Loopia och uppladdning. E3: API-token i Awin, `AWIN_API_TOKEN` och `AWIN_PUBLISHER_ID` som secrets i Supabase, bekräfta HomeRooms annonsörs-id |
| F | **Telefonbygge för visning.** Återkalla Apple-token vid radering (spara `authorizationCode` vid inloggning), krav i App Store 5.1.1(v). | Apple-konto/TestFlight, .p8-nyckel för Sign in with Apple |

Fas 0-demot (nuvarande app) räcker för att visa en pilotpartner. Fas 0.5 är inget krav för det mötet.

## Näst — i den här ordningen
1. ✅ Tema, SDK 58, baskomponenter, designriktning "Apple-ren" (2026-11-18–19).
2. ✅ Datamodell i koden (brief 12, katalog brief 48).
3. ✅ Detaljvyer: Produkt (13–22, 60, 62), Samling (28, 65), Partner (29, 65, 69), Profildetalj (37).
4. ✅ Sparat (32–42, 61, redigera egna samlingar 2026-11-26).
5. ✅ Hem (43–51, 63), Följer (59), Hitta (53–54, 66).
6. ✅ Profil, Notiser, Inställningar (64). Ikonsystem (56–58, 67).
7. **Demo-redo:** enhetstest av gester (zoom, swipe, lightbox, långt tryck, växlar). API-nyckeln är ute ur appen (Fas 0.5 steg A); telefonbygge ingår i steg F.
8. ~~**Spec v1.20**~~ **Klar 2026-11-30** (`Kroona_Spec_v1_20.docx`, inför A1–A9 och B1–B5).

## Teknisk skuld (ingen brådska, men inte glömd)
- `npm audit`: 54 sårbarheter (1 kritisk). Kolla om den kritiska gäller något som hamnar i appen. Kör inte `audit fix --force`.
- `@react-navigation/native` och `bottom-tabs` ligger kvar i `package.json` men används inte direkt. Kan tas bort.
- `react-native-svg-transformer` hittar Metro-konfigen bara på ett visst ställe i `node_modules`. Kraschar Metro efter en framtida installation behövs en egen transformer.
- `test.json` i roten.
- Proxyn har tak per användare och dygn sedan brief 88, men vem som helst kan skapa nya anonyma konton. CAPTCHA för anonyma konton och städning av gamla anonyma konton före publik release (fas05-datamodell, Del 2).
- Oanvända komponenter: `CardShowcase`, `ClusterCard`, `ContinueDialogRow`, `DiscoveryPreviewCard`, `DiscoveryMosaicCard`, `HeroRow`, `DiscoverBrandsRow` (bara dess hook används), `CollectionRow`.
- Vågkantkoden i `EdgeFade`/`theme/glass.ts` och dev-växlarna (avskriven 2026-11-19).
- `TEMP-DEBUG-GEST` (gestdiagnos bakom `__DEV__`) i `app/product/[id].tsx` och dev-sidan: ta bort när gesterna är godkända på enhet.
- Tokens `success`/`warning`/`successSubtle` används bara av dialogen, `CardShowcase` och `ClusterCard`.
- `app.json` saknar `scheme` (varning från Linking i Metro).
- Oanvänd import `Image` i `app/product/[id].tsx`.
- `ProductGrid` lägger varannan produkt i varje kolumn (inte kortaste kolumn, som Följers masonry).
- Fem produkter har tillfälligt långa testnamn (`// TESTDATA` i `data/products.ts`).
- Expo Gos lagring delas mellan utvecklingsservrar: testdata och temaval från tester kan synas i Daniels app (rensas efter varje test).
- `data/ideas.ts` hämtar sina bilder ur `productImages.ts`, så alla 20 lokala dummybilder följer fortfarande med i appen. Idékorten kan ta bilderna från Storage (`catalog`), och då kan `assets/dummy/products/` tas bort ur appen. (Fynd brief 87, 2026-12-01.)
- ~~Vyn `product_cards` används inte av appen sedan brief 87~~ ✅ borttagen i brief 94.
- Produkter sorteras på slug som tal (1–20). Det fungerar bara med dummykatalogen och behöver en riktig sortering i Fas 1.
- Arkivet (dialoger, sökningar) ska synkas mellan enheter före publik release (beslut 2026-12-02).
- **Awins fältnamn är inte bekräftade** (help.awin.com beskriver inte svarsformen). Stäm av mot den första riktiga transaktionen: `select raw from network_transactions order by first_seen_at limit 1`. Fel namn syns som "okänt format" i körningen (brief 105).
- **`AWIN_API_TOKEN` går ut** senast 2026-12-04 + 365 dagar, utan larm. Påminnelse i kalendern, och larm när en körning får felet om token (t.ex. i portalen, E4).
- `pg_net` håller den delade hemligheten för `awin-sync` i klartext i sin kö tills anropet skickats. Den kan bara starta en hämtning. Godtaget i 0.5.
- Konverteringen i portalen (köp med Kroona-klick / klick i perioden) kan bli över 100 %, eftersom ett köp i perioden kan komma från ett klick före den. Ta ställning till definitionen innan siffran visas för en butik (fynd brief 106).
- **Security Advisor genomgången 2026-12-04** (efter brief 106): inga nya problem. Varningarna gäller avsiktliga `security definer`-funktioner (listmotorn öppen för anon, `admin_*` med adminkontroll först), policyer som även omfattar anonyma konton (avsiktligt för sparat och följningar, admin-policyer kräver adminflaggan), lösenordsskydd (vi har inga lösenord) och tabeller med RLS utan policyer (avsiktligt stängda). Gå igenom igen före publik release.
- `go` via GET har ingen spärr mot många anrop: vem som helst med ett erbjudande-id kan skapa klickrader. Spärr (t.ex. per IP-hash eller tak per erbjudande och minut) före publik release (fynd brief 103).

## Senare — Fas 1 och framåt (byggs inte i Fas 0)
Supabase-projekt och schema (collections, collection_items, follows) · konton · följa andra användare och Profildetalj · riktig personalisering · riktig provision (tekniken byggs i 0.5 steg E) · första riktiga återförsäljaren · admin för handlare · DPP

## Öppna beslut
- [x] Mål och "klart när" bekräftade (2026-11-17)
- [x] Hosting: Supabase, och redan i Fas 0.5 (Daniel 2026-11-30). Proxyn först (brief 76).
- [ ] Schemajämförelse (researchloggen) före Fas 1
- [x] "Område" = kategori eller stil med kurerat innehåll (2026-11-18)
- [x] Filterstil: text-flikar med understrykning (2026-11-18). Pillar behålls med annan funktion, se design.md avsnitt 11
- [ ] Ljust glas över ren yta syns inte: använd surface + kant + skugga där, glas bara över foto?
- [x] Pillens funktion: byter innehåll överst på Hem. Text-flikar filtrerar i listor (2026-11-18)
- [ ] Ljust foto-glas över mörka bilder i ljust tema (Daniel, 2026-11-18). Pausat, bedöms på enhet.
- [x] Vågig toppkant: avskriven 2026-11-19. Kvar att städa (se Teknisk skuld).
- [x] Toppen på sidor med bild överst: bara blur, svag statusfältstint i mörkt läge (2026-11-26, design.md §3).
- [ ] Ersätt iOS native top edge effect på flikskärmarna (`scrollEdgeEffects.top: 'hidden'`) med egen EdgeFade.
- [ ] Initialkrock "AV" (Ateljé Väst / Andra Varvet) — gäller den gamla katalogen, troligen inaktuell.
- [ ] Looken A i Claude Design saknar Produktdetalj-avvikelserna (design.md §8b).
- [ ] Hitta: hur ser urval och jämförelse ut i dialogen?
- [x] ia-karta och wireframes justerade till flikrollerna (2026-11-26).
- [x] Hållbarhetsindex när data saknas: "Ej redovisat" (Daniel 2026-11-27, brief 70). Övriga Spec-punkter i `docs/spec-forslag.md`.
- [ ] Fyllda former i `company-add`/`company-check` (avsiktligt eller rita om som linjer?), rapport 67.
- [ ] **Designtråden (från Daniels test 2026-12-03):** (1) ✅ Kategorivyn med nivå 2 som bildkort och nivå 3 som pillar (beslut 2026-12-07, brief 108, i stället för flikar); (2) ✅ shimmer på skelettladdningen, så att appen inte ser låst ut (brief 107); (3) ✅ Klart i brief 112 (2026-12-07): alla varumärken har en sida, märket på Produktdetalj öppnar den, och alla varumärken går att följa. Varumärkessida för varumärken utan ägare (alla 224 från HomeRoom saknar sida i dag, märket på Produktdetalj är bara text); (4) ✅ Klart: erbjudanderaden i brief 113 (expandera, köp i appen, butikens sida), lager bara från källan och "Finns i N färger" i brief 114 (2026-12-07). Väg från ett erbjudande till butikens sida; dessutom "Finns även i" (färgsyskon i samma modell) på Produktdetalj (raden "Homeroom" på Produktdetalj går inte att trycka på). (5) ✅ (brief 109: Storlek och Mått som två filter, exakta mått, beslut 2026-12-07) Storleksfiltret blandar klädstorlekar och mått (M, 40, 133X190, One size …), osorterat och i hundratal (Daniel 2026-12-03). Riktning: storlek bara där den hör hemma (klädstorlekar i Mode), mått för möbler och textil som eget filter (bredd × längd i cm, intervall eller grupper som Små/Mellan/Stora), sorterat, och "Visa fler" vid långa listor. Kräver att inläsningen tolkar mått (t.ex. 133X190 → 133 × 190 cm) och sparar storlekssystem per variant. (6) ✅ Dialogens produktkort visas i masonry; ska vara en horisontell, skrollbar hylla, gärna med de mindre korten från Hem (Daniel 2026-12-03). Klart i brief 107. (7) Dialogen öppnad från en kategori: förslagen (`SCOPED_STARTERS` i `app/dialog.tsx`: "Till vardagsrummet", "Liten yta" …) är desamma för alla kategorier och passar inte i Mode. Förslagen ska anpassas efter kategorin (eller tas bort), och texten "Berätta mer, så hjälper vi dig att välja inom …" ska säga "utforska" eller liknande, inte "välja" (Daniel 2026-12-03). ✅ Klart i brief 107 (förslag per grupp Mode / Hem & inredning, ny text). (8) ✅ Klart i brief 111 (2026-12-07): ligger kvar i egna listor med "Säljs inte längre", nedtonad bild och menyn Ta bort ur listan · Visa liknande; aldrig i katalogen. Sparade produkter som inte längre säljs (butiken har tagit bort dem ur sin fil) försvinner i dag ur Sparat utan förklaring, eftersom en produkt bara syns med ett aktivt erbjudande. De ska ligga kvar med en markering som "Inte längre tillgänglig" (fynd brief 101, 2026-12-04). Kräver även en ändring i synlighetsreglerna för den egna listan.
- [ ] **Testa på enhet när det uppstår (brief 111):** en sparad produkt som en butik tagit bort ur sin fil ska ligga kvar i Sparat med "Säljs inte längre", tonad bild, Produktdetalj med "Ingen butik säljer den just nu." och menyn Ta bort ur listan / Visa liknande. Svårt att framkalla med dagens data; pröva vid nästa inläsning där produkter försvinner (Daniel 2026-12-07).
- [ ] **Peer-konflikt i npm (fynd brief 115):** react-dom 19.3.1 kräver react ^19.3.1, projektet har 19.3.0. `npm install` faller; brief 115 installerade med `--force`. Lös separat (uppgradera react eller lås react-dom).
- [ ] **Portalen: krav på butikslogotyper (brief 118, ersätter "två varianter" från brief 115):**
  - **Format:** SVG i första hand (skarp i alla storlekar: kort, cirkel, varumärkessida; alltid transparent; exakt beskärning; liten fil). PNG godtas med transparent bakgrund och minst 600 px bredd.
  - **Version för ljus bakgrund** (positiv: mörk eller i varumärkets färg) krävs. Kroona färgar aldrig om en logotyp utöver regel 4 (enfärgad ljus ritas mörk).
  - **Portalen beskär luften automatiskt** (som `scripts/crop-logos.ts`), visar förhandsgranskning på plattan och i cirkeln i rätt storlek, och varnar vid låg kontrast mot plattan.
- [ ] **Före release: sänk gränsen för anonyma inloggningar** i Supabase (Auth › Rate limits). Höjd från 30 till 3000 per timme och IP under utvecklingen (Daniel 2026-12-07), eftersom db:verify annars stoppas.
- [ ] **Importen nollställer lagret vid prisändring (fynd brief 120, 2026-12-14):** `portal:verify` visar stock in_stock→null när bara priset ändras i filen. Felet fanns före brief 120. Det påverkar lagerraden på butikskortet (brief 114/119), så ta det i en egen brief i kod-/datatråden.
- [ ] **Samling ritar om alla kort i egen lista (fynd brief 124, 2026-12-14):** kommer från brief 111, kostar prestanda. Memoisera i en liten fix.
- [ ] **Delade önskelistor före lansering (Daniel 2026-12-15, spec-forslag K):** delning via länk, reservation som skaparen inte ser, "Delat med mig", publik webbsida för den utan konto. Design i egen tråd först, sedan datamodell. Infotexten i Sparat lovar redan funktionen (brief 129).
- [ ] **Startbakgrund i app.json är fast mörk (fynd brief 132, 2026-12-15):** syns innan JS läst temat, så ljust tema kan få ett mörkt blink vid start. Märks först i eget bygge (steg F); lös där, t.ex. med splash per ljust/mörkt.
- [ ] **Före lansering: moderering av profilbilder och visningsnamn (2026-12-15, efter brief 133):** rapportera olämplig bild, admin kan ta bort i portalen. Ev. automatisk kontroll vid uppladdning.
- [ ] **Barnstorlekar (fynd brief 110, 2026-12-07):** tal utanför 20–60 i Kläder (t.ex. 110, 128) blir ingen storlek idag. Utöka tolkningen när barnkläder läses in.
- [ ] **Portalen: kategoribilder (Daniel 2026-12-07).** Daniel eller en admin väljer bilden för varje kategori i portalen (Kroona-admin, t.ex. i Kategorimappning): ladda upp en bild eller välj en av kategorins produktbilder. Sparas i `categories.image_url` (finns), som Kategorivyns kortrad och Hittas kategorikort redan läser före reservbilden (första produkten, brief 108). Hör till portaltråden.
- [x] Förvalt följda områden: nej i 0.5. Vid release väljs områden i onboardingen (`spec-forslag.md` H, 2026-12-02).

## Spelregler
1. **Ett spår åt gången.** Nytt spår startar när det gamla är klart eller uttryckligen pausat.
2. **Ny idé → idébanken**, inte hit. Den flyttas hit först när Daniel prioriterar den.
3. **Fas-koll:** hör det till Fas 1+? Flagga och bygg inte.
4. **Commit efter varje godkänd Code-runda** (tsc/Metro).
5. **Sidospårsfråga innan varje session:** "Står detta i Nu/Näst?" Om inte, fråga Daniel.
