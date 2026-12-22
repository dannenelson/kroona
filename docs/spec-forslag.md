# Kroona — Förslag på ändringar i Spec v1.19 (införda i Spec v1.20, 2026-11-30)

*Status: allt i A1–A9 och B1–B5 är infört i `Kroona_Spec_v1_20.docx` (2026-11-30). Tre extra avvikelser lades också in där: onboarding parkerad, designvärden ersatta av design.md, Dela som platshållare. Skrivet 2026-11-26. Spec v1.19 (`Kroona_Spec_v1_19.docx`, aug 2026) är källan till sanning för vision och krav. Det här dokumentet samlar där appen i Fas 0 har gått förbi eller avviker från Spec, så att Spec kan uppdateras (till v1.20) i en egen session. Detaljerna ligger i `produkt.md`, `ia-karta.md` och `designsystem.md`. Punkter markerade **Beslut** kräver Daniels svar.*

*Avsnitt D och E (nedan) är införda i `Kroona_Spec_v1_21.docx` (2026-11-30). D är besluten, E är texten som fördes in.*

*Avsnitt F–M är **inte införda** i spec:en än. L och M fördes över från projektets kopia 2026-12-18, där de hette I och J.*

## A. Preciseringar (Spec bör uppdateras)

| # | Spec säger | Appen i Fas 0 | Förslag |
|---|---|---|---|
| 1 | Navigation: Hem (personaliserat), Flöde (kronologiskt upptäcktsflöde), Hitta, Sparat | Hem = hyllor med kort. **Följer** (hette Flöde till brief 44) = Pinterest-flöde av det man följer och inspiration som liknar det, blandat jämnt, omblandat vid öppning. Hitta, Sparat som förut. | Byt Flöde mot Följer och beskriv rollerna enligt `produkt.md`. |
| 2 | Hitta = AI-dialog med produktkort inline | Hitta = **sök + dialog + kategorier** (brief 53–54). Ett fält, "Ställ en fråga eller sök". Dialogen är en egen skärm, med eller utan avgränsning. Fyra kategorier: Kläder, Möbler, Elektronik, Begagnat. | Skriv om Hitta-avsnittet. AI:n har inget namn i UI, arbetsnamn **Kai** för röstdialog (ej beslutat för UI, kräver varumärkes- och uttalskontroll). |
| 3 | Chatthistorik/arkiv är ett Fas 1-krav (kräver backend/konto) | Byggt lokalt i Fas 0 (brief 66): dialoger och sökningar sparas på enheten (max 50 av varje), hyllan Tidigare, Arkiv, återuppta dialog. | Dela upp kravet: lokalt arkiv klart; synk mellan enheter, sök i historiken, namngivning, delning och radering på server är Fas 1. |
| 4 | Produktkort: bild 3:4, märke, namn, pris, färgkodad hållbarhetsbadge, Spara-knapp (hjärta) | Textblock under bilden (märke, namn, pris, betyg), två kolumner. **Bokmärke** i stället för hjärta; Spara i gridar ligger i kontextmenyn. Betyg (dummy) visas på kort och Produktdetalj. | Uppdatera kortbeskrivningen. Hållbarhet visas neutralt på Produktdetalj ("informerar och dömer aldrig"), se beslut B1 (visa "Ej redovisat"). |
| 5 | Egna samlingar: skapa och döpa, i Fas 1-databas | Fas 0 lokalt: skapa, byta namn, redigera innehåll (ta bort produkter), ta bort. Ordningen kan inte ändras. | Flytta redigering av egna samlingar till Fas 0. |
| 6 | Följa: samlingar, varumärken | Fas 0 lokalt: varumärke/butik, område, samling och **person** (dummy, brief 37). Konton och riktig social funktion är Fas 1+. | Lägg till område och person som följbara. |
| 7 | (saknas) | Egen profil, Notiser och Inställningar (Ljust/Mörkt/System) som dummy (brief 64). | Lägg till som Fas 0-skärmar; riktiga notiser och konto är Fas 1. |
| 8 | Kategorier: kläder först, sedan möbler | Demot har Kläder, Möbler, **Elektronik** (teknikprodukter, 3 st) och Begagnat som kategori. | Notera att Elektronik finns i demot som kategori. Se beslut B3 (testkategori). |
| 9 | (saknas) | Inget i Fas 0. Beslutat: kommentarer på produkter med tumme upp/ner och bidragsräknare på profilen (B2). | Lägg till som Fas 1+-krav. |

## B. Beslut (Daniel, 2026-11-27)

1. **Hållbarhetsindex: visa även när företag inte redovisar.** Avsikten är att transparens ska vara ett incitament: företag som inte aktivt visar sin hållbarhet ska synas som "Ej redovisat", så att kunden ser vem hon handlar av. Det följer Spec §9 (tomt index är information i sig); appens nuvarande beteende (dölja sektionen, brief 69) ska ändras. Tryck på hållbarhetsindexet, på produkt och företag, öppnar en **sheet som visar hur siffran räknats fram**. Hur certifikat och initiativ ska visas per företag och produkt är öppet. Frågan om självrapporterat kontra verifierat är fortsatt öppen. Spec: ingen ändring av principen, men skriv in sheeten ("Så räknar vi"). **Tillägg (Daniel 2026-12-07, brief 112):** alla varumärken har en sida, även de utan ägare (t.ex. de från HomeRoom). Ett oägt varumärke visar Hållbarhet som "Ej redovisat" med raden "Varumärket har inte redovisat sin hållbarhet hos Kroona än." Det ska vara transparent utan att skämma ut, och skillnaden mot en ifylld profil är varumärkets incitament att göra anspråk på sidan och fylla i sin hållbarhet i portalen (Fas 1). Appen uppmanar inte till anspråk.
2. **Betyg: ska finnas, datakällan är öppen.** Bara bekräftade köp, eller alla? Ej avgjort (Fas 1+, kräver konton och köpdata). Ett tomt betygsfält är inte önskvärt. I Fas 0 behålls dummybetygen. **Nytt:** användare ska också kunna **kommentera produkter**. Det är inte betyg utan ett sätt att ge feedback och dela med sig. Kommentarer kan få **tumme upp/ner** av andra ("hjälpsam eller inte"), och användarprofilen visar **antal bidrag**. Syftet är att uppmuntra användare att bygga profiler i tjänsten. Allt detta är **Fas 1+** (konton, moderering, backend) och bygger inte i Fas 0. Spec: lägg till som krav i Fas 1+.
3. **Elektronik är en testkategori** i demot och öppnas för fler kategorier senare. Ingen Spec-ändring utöver att kategorierna inte är låsta till kläder och möbler.
4. **Spara och mer-meny** (produktkort): inga synliga CTA:er i gridar, bara långt tryck (Pinterest-stil). På Produktdetalj ersätter mer-knappen (⋯) Dela, och Dela flyttas in i menyn. Se brief 70.

5. **Samlingar och Önskelistor** (Daniel, 2026-11-27). Två typer av egna listor. **Samling** (som idag): spara och kategorisera produkter man är intresserad av, privat eller publik. **Önskelista**: alltid privat, men kan delas med andra användare. Mottagarna ser den under "Delas med dig" (arbetsnamn). Mottagare kan **se och reservera** produkter i någon annans önskelista, och andra inbjudna ser vad som är reserverat. **Ägaren ser inte vad som är reserverat** (som GoWish, så att överraskningen bevaras). Det här kräver konton, inbjudningar och synk och är därför **Fas 1+**. I Fas 0 byggs bara typen (Samling/Önskelista), att redigera en samling (namn och Privat/Publik) och Önskelistor som alltid privata, lokalt (brief 75). Spec: lägg till som Fas 1+-krav (Spec nämner redan önskelistor som "senare"), och flytta fram dem i prioritet. *Ändrat 2026-12-15 och 2026-12-18 genom K: delning, "Delat med mig" och reservation byggs i 0.5 före lansering.*

## C. Orört i Spec (stämmer)

Affärsmodell (CPA, server-side tracking), vision och positionering, begagnat före nytt, Produkt/Återförsäljare/Erbjudande, Fas 1-kraven (konto, tracking, provision, säkerhetsskuld med API-nyckel i klienten).

*Not 2026-11-30: Produkt/Återförsäljare/Erbjudande ändras genom D och E (Organisation och Varumärke tillkommer).*

## D. Datamodell och företagsportal — beslut och riktning (Daniel, 2026-11-30, infört i v1.21)

*Underlag: research-findings-log v26 (affiliatenätverk) och kalkylarket "Kroona – affiliatenätverk och aktörer (mode & hem)". **Fas:** datamodellen (punkt 3–5) hör till **Fas 0.5** — den byggs i Supabase med påhittad data (plan.md, steg B, D och E) men måste hålla för Fas 1. Företagsportalen, nätverkskopplingarna och övergången till direktavtal (punkt 1–2, 5 sista meningen, 6) är **Fas 1**. Inget byggs i Fas 0.*

1. **Två gränssnitt mot samma data.** Konsumentappen och en webbaserad företagsportal. Kroonas egen administration är en separat roll (superadmin) i samma webbapp. Spec avsnitt 8 (Återförsäljardashboard) breddas till **Företagsportal**.
2. **All administration sker i webbportalen.** Ingen företagsadministration i konsumentappen. Företag kan i framtiden ha ett appkonto för att agera i appen som företag (t.ex. svara på kommentarer, jfr B2), men det är inte administration. Företagens egna samlingar skapas och redigeras i portalen — och Kroonas egna redaktionella (editorial) samlingar på samma sätt.
3. **Vem får ändra vad (precisering av idebank v7: "produkten ägs kollektivt, handlarverktyget är validering").**
   - **Företagsprofil** (logga, beskrivning, hållbarhetsdata, butiker, kontakt): företaget redigerar fritt.
   - **Erbjudanden** (pris, lager, länkar): rättas i källan (flödet). Portalen visar status och fel per produkt; ingen manuell redigering.
   - **Produkt** (kanonisk post): bara varumärkesägaren får berika den. Återförsäljare validerar men ändrar aldrig Produkten.
   - **Kroona-admin** får korrigera matchning och kategorisering. Manuella rättelser sparas som överstyrning per fält så att nästa flödesinläsning inte skriver över dem.
4. **Datamodell: Organisation, roller och Varumärke (ändrar spec avsnitt 3).** I dag är "Återförsäljare" enda företagsentitet. Föreslås:
   - **Organisation** — kontot och den juridiska parten, med användare. En användare kan tillhöra flera organisationer (t.ex. byrå).
   - **Varumärke** — egen entitet. Kan vara oägd (skapad från ett flöde) eller ägd ("claimad") av en organisation, som då har rollen **producent**.
   - **Återförsäljarroll** — organisationen har Erbjudanden.
   - Täcker: J.Lindeberg (äger varumärket och säljer själv; andra återförsäljares erbjudanden kopplas till samma Produkt), Nordic Nest (återförsäljare med egna märken), och varumärken utan konto som kommer in via nätverksflöden.
5. **Datakällor per Erbjudande.** Varje Erbjudande har en källa (nätverksflöde, direktflöde, manuell). Alla utklick går via Kroonas redirect med click_id; för nätverkskällor skickas click_id i nätverkets sub-id-fält. Per organisation gäller antingen nätverk eller direktavtal, aldrig båda samtidigt (risk för dubbel provision). Övergång till direktavtal (Fas 1): verifiera ägarskap → direktflöde + spårning installeras → parallell inläsning och ID-kontroll → byt länkstrategi → stäng nätverkskällan.
6. **Kroona-adminens uppgifter:** företag och varumärken (skapa/ändra/ta bort, koppla till nätverksprogram), statistik från egen klicklogg och nätverkens rapporter, kategorihierarki (taxonomi, ägs bara av Kroona), matchningskö (slå ihop/dela produkter mellan källor), redaktionella samlingar.

**Spec-konsekvens:** utarbetad 2026-11-30 i tråden om datamodell och företagsportal. Färdig text i avsnitt E nedan. Detaljer i `fas05-datamodell.md` och `foretagsportal-ia.md`.

## E. Ändringsförslag till Spec v1.21 — datamodell, tracking och företagsportal (2026-11-30, infört i v1.21)

*Färdig text att föra in i nästa spec-version, avstämd mot v1.20. Bygger på D och på besluten i `fas05-datamodell.md` (1a–1c) och `foretagsportal-ia.md`. Detaljnivån i spec:en hålls låg. Fälttabeller, matchningsregler och skärmlistor stannar i de två dokumenten, som spec:en hänvisar till.*

*Inte med här, eftersom det inte är beslutat: om Kroona ska börja via affiliatenätverk (research v26). Avsnitt 2 och 11 ändras inte på den punkten. Modellen klarar båda vägarna.*

### E1. §2 Byggstrategi — Fas 0.5 och Fas 1

v1.20 har redan Fas 0.5 med steg A–F. **Lägg bara till** under Fas 0.5:

> Steg D och E testas mot en påhittad testbutik på `testbutik.kroona.com` (Loopia): en enkel webbsida med produktsidor, köpknapp och returknapp, så att hela kedjan går att visa i telefonen. Datamodellen beskrivs i `fas05-datamodell.md`.

**Lägg till under Fas 1:** "Företagsportalen byggs (se avsnitt 8)."

### E2. §3 Produkt och UX — datamodellen

**Ersätt "Tre entiteter"** (Produkt, Återförsäljare, Erbjudande) med:

> **Organisation** — företaget och kontot. Har användare (en användare kan tillhöra flera organisationer). En organisation som äger ett varumärke är **producent**, en som säljer via en produktfil är **återförsäljare**, och den kan vara båda. Rollen följer av vad organisationen har och ställs inte in.
>
> **Varumärke** — namnet på produkterna. Kan sakna ägare (skapat från en produktfil) eller ägas av en organisation som har gjort anspråk på det och verifierats av Kroona.
>
> **Produkt** — varan oberoende av var den säljs. Har en eller flera **varianter** (storlek, färg, eget EAN). Ingen pris- eller skickuppgift.
>
> **Erbjudande** — en säljares erbjudande på en produkt: pris, lager, länk, ny eller begagnad. Nya erbjudanden ligger per variant. Varje erbjudande kommer från en **källa** (produktfil direkt från butiken, via nätverk, eller manuellt).
>
> Detaljer, fält och fasindelning: `fas05-datamodell.md`.

**Ersätt "Återförsäljare (AF)"-stycket** med en hänvisning till Organisation ovan. Termen återförsäljare/AF lever kvar som roll.

**Lägg till under Begagnat-erbjudande:**

> Varje begagnat erbjudande har **skick A–F enligt Svensk Handels skala** (den Prisjakt använder) och, när det finns, tjänstens egen skicktext. Varje annons lagras för sig. Appen grupperar dem per tjänst ("Sellpy fr. 199 kr") som tidigare. Begagnatannonser visas bara om de matchar en produkt som redan finns i katalogen. Om enstycksvaror (t.ex. hela Sellpys sortiment) ska bli egna produkter prövas när en tjänsts flöde har lästs.

**Detta stänger den flaggade frågan om skickgradering** (v1.15). Kvar att verifiera: att A–F är samma standard som Hållbar E-handels.

**Ersätt "Öppna frågor … produkter som ENDAST finns begagnat"** med:

> En produkt som bara finns begagnad är en vanlig produkt utan nya erbjudanden. Den uppstår oftast när butikerna slutat sälja en produkt som tidigare fanns ny: produkten ligger kvar med sina begagnade erbjudanden.

**Följa (komplettera A6):** man följer **varumärken** och **butiker**, plus samlingar, områden och personer. Alla varumärken går att följa, även de som saknar ägare. Om varumärke och butik är samma företag visas de som en sida.

**Samlingar, "Fas 1 — riktning för databasschema":** ersätt `collections`/`collection_items`/`follows`-skissen med hänvisning till `fas05-datamodell.md`, och märk den som Fas 0.5. Utöver det v1.20 redan säger (typ samling/önskelista, sparade produkter som egen lista): samlingen har en ägare (användare, organisation eller Kroona), rader har position, och följningar gäller varumärke, butik, samling, område och person, inte bara samlingar. Detta stänger "schemajämförelsen" i plan.md och researchloggen.

**"Nyhet"** räknas fram: en produkt är ny i 30 dagar från första inläsningen.

### E3. §4 Onboarding — konto och click_id

**Ändra** "Konto är krav för click_id-koppling och cross-device tracking" till:

> Klick och köp spåras även utan konto, eftersom click_id följer med i länken till butiken. Konto krävs för att knyta ihop köp mellan enheter, och för att samlingar, sparat och följningar ska synka.

**Följdändring i §12:** "Inloggning från dag ett — konto-baserad tracking är robustare än cookies" blir "Server-side tracking från dag ett — klicket loggas hos Kroona, inte i en cookie. Konto knyter ihop enheter."

### E4. §6 Teknisk tracking-arkitektur

**Ändra principen** till:

> **Kroonas klicklogg är alltid server-side och alltid källan till sanning för klick.** Varje utklick går via Kroonas redirect, som sparar klicket med ett click_id. Varifrån köpet rapporteras beror på avtalet:
> - **Direktavtal:** click_id skickas med i länken (`?cid=`). Butikens kassa rapporterar köpet till Kroonas konverterings-API.
> - **Via nätverk:** click_id skickas i nätverkets sub-id-fält. Kroona hämtar köpen från nätverkets API och matchar dem mot klicken.
>
> En organisation har antingen direktavtal eller nätverk, aldrig båda samtidigt.

**Ändra redirect-adressen** från `kroona.com/go/[af_id]/[product_id]?cid=` till `kroona.com/go/[erbjudande_id]`, eftersom ett erbjudande redan pekar ut både säljare och produkt (och variant). click_id sparas kopplat till kontot när användaren är inloggad, annars utan konto.

**Lägg till regler** för när ett köp godkänns: click_id finns och hör till samma organisation, klicket är högst 30 dagar gammalt, order-id är inte redan rapporterat, anropet har organisationens nyckel. Avvisade rapporter sparas med orsak.

**Lägg till:** provisionssatsen sparas på varje köp, så att en senare avtalsändring inte påverkar gamla köp.

### E5. §8 Återförsäljardashboard → Företagsportal

**Byt rubrik och ersätt avsnittet** med:

> **Företagsportal (Fas 1).** En webbportal för alla företag. Kroonas egen administration är en extra roll i samma portal. Ingen administration sker i konsumentappen.
>
> - **Vad man ser** beror på vad organisationen är: producent-delen (varumärken, produkter) och/eller återförsäljar-delen (produktfil, erbjudanden, spårning, klick och köp). Gemensamt: profil, hållbarhet, användare, avtal och fakturor, samlingar.
> - **Butikens data rättas i butikens fil.** Portalen visar status och fel per rad men låter inte butiken ändra pris, lager eller länk.
> - **Varumärkets ägare får berika produkten.** Återförsäljare ändrar aldrig produkten.
> - **Företagsprofilen** redigeras fritt.
> - **Kroona-admin** hanterar organisationer och varumärken (inklusive anspråk på varumärken och dubbletter), matchningskön, kategorimappning, låsta rättelser, redaktionella samlingar och provision.
> - **Insikter** (pris och sortiment jämfört med andra butiker) säljs senare och ingår inte i portalens grund.
>
> Skärmar per roll: `foretagsportal-ia.md`.

**Onboarding-flödet för AF** behålls, med tillägget att filen kan testas innan den publiceras och att spårningen kan testas med ett testköp.

**Följdändring i §11 (Säljargument):** "Full transparens — dashboard med …" blir "Full transparens — företagsportal med provisions-livscykel, fel per produkt och attributionslogg".

### E6. §9 Produktdata och hållbarhetsindex

**Produktfiler, lägg till:**

> - **Inget eget format.** Butiken använder samma fil som till Prisjakt, PriceRunner eller Google.
> - **Uppdateringsfrekvens:** ändra "minst dagligen" till **cirka fyra gånger per dygn**, och bara när filen ändrats.
> - **Samma produkt hos flera butiker** känns igen på EAN eller varumärke + artikelnummer. Utan dem skapas ett förslag i en matchningskö som Kroona går igenom. Produkten visas under tiden som en egen produkt.
> - **Rangordning mellan källor för produktdata:** Kroonas låsta rättelse, sedan varumärkesägarens fil, sedan DPP, sedan återförsäljares filer (som bara fyller i det som saknas). Varje värde vet vilken källa det kom från.

**Hållbarhetsindex, precisera "baserat på data AF matar in":**

> Företagets index anges av företaget självt. Produktens index anges av varumärkets ägare eller kommer från DPP, aldrig från en återförsäljare. Självrapporterat märks som självrapporterat.

**Begagnat-status, öppen fråga:** stäng. Begagnat är en egenskap hos erbjudandet med skick A–F (se E2). Samma ändring i §13 Feasibility ("Begagnat-status: ingen identifierad branschstandard").

### E7. §10 MVP-scope

v1.20 listar Fas 0.5 i §2. **I "Fas 0 inkluderar inte"**, ändra:
- "Riktig tracking eller provision" → lägg till "(byggs mot testbutik i Fas 0.5, se avsnitt 2)".
- "Backend-databas eller API" → lägg till "(Fas 0.5)".
- "Återförsäljardashboard (kommer i Fas 1)" → "Företagsportal (Fas 1, se avsnitt 8)".

### E8. Det spec:en inte ska ta in

Fälttabellerna, matchningsreglerna, testdatan och skärmlistorna. De ligger i `fas05-datamodell.md` och `foretagsportal-ia.md` och ändras oftare än spec:en.

## F. Kategoriträd — princip och förslag på sikt (2026-11-30, ej infört)

*Underlag: genomgång av PriceRunners och Prisjakts kategoriträd (2026-11-30) och Googles produkttaxonomi (`google_product_category`), som finns i samma produktfil som butikerna skickar till prisjämförelsesajterna. **Fas:** principen och trädet hör till **Fas 0.5** (kategoritabellen fylls i seed-skriptet, steg B). Kategorimappningen i portalen är **Fas 1**. Inget byggs i Fas 0. Principen (F1) är godkänd av Daniel 2026-11-30. Trädet (F2) är beslutat 2026-12-02 och ligger i `fas05-datamodell.md` (Kategoriträdet).*

### F1. Princip (Daniel, 2026-11-30)

1. **Två nivåer i UI.** Kategorikort → Kategorivy (nivå 1, med nivå 2 som bildkort) → Kategorivy (nivå 2, med nivå 3 som snabbval). Inga djupare menyer. Text-flikar används inte för nivåer (beslut Daniel 2026-12-07, brief 108).
2. **Valfritt djup i data.** Kategoritabellen är redan ett träd där varje kategori har en förälder (`fas05-datamodell.md`), så fler nivåer kan läggas till utan migrering.
3. **Nivå 3 visas som pillar (snabbval) i Kategorivyn för nivå 2** (t.ex. Ytterkläder › Dunjackor, Parkas, Regnjackor). Pillarna visas bara om de ger träffar, som i dag. Nivå 2 visas som bildkort i nivå 1:s Kategorivy (brief 108).
4. **En underkategori läggs till när katalogen bär den.** Tumregel runt 50 produkter. Exakt gräns sätts när det finns riktig data.
5. **Kön och ålder är filter, inte grenar.** Samma som PriceRunner.
6. **Rum täcks av Områden**, inte av kategoriträdet.
7. **Begagnat är ingen kategori** (redan låst): det är en egenskap hos erbjudandet.
8. **Varje Kroona-kategori pekar på ett eller flera Google-kategori-id.** Då mappas de flesta rader automatiskt från butikens fil. Resten hamnar i kategorimappningen i portalen (Fas 1). Butikens `product_type` och Prisjakts djupare nivåer är underlag för vilka pillar (nivå 3) som behövs och vad de ska heta.

**Varför inte Prisjakts djup (4+ nivåer):** Prisjakt jämför identiska produkter på specifikationer, och varje löv har egna filter (liter och watt för en airfryer). Mode och hem filtreras på samma få saker i hela trädet (storlek, färg, material, pris, stil), och fyra tryck innan första produkten passar inte upptäckt i mobilen.

### F2. Trädet (beslutat av Daniel 2026-12-02)

Tre nivåer i datan, två skärmar i appen:

- **Nivå 1** är kort på Hitta: **Mode** och **Hem & inredning** (plus Begagnat, som räknas fram ur erbjudandena, och Elektronik så länge den ligger kvar i demot).
- **Nivå 2** visas som text-flikar överst i Kategorivyn: Kläder, Skor, Väskor, Accessoarer · Möbler, Belysning, Textil, Dekor, Kök & servering.
- **Nivå 3** visas som pillar under flikarna (Ytterkläder, Soffor, Mattor …).

Hela trädet, med Googles kategori-id per kategori, ligger i `fas05-datamodell.md` (Kategoriträdet). Hur Kategorivyn ser ut med flikar och pillar tas i designtråden.

*Tidigare förslag (2026-11-30):* Mode och Hem som grupper bara i datan, med Belysning, Textil och Dekor som egna kort högst upp. Avskrivet: Textil och Dekor som toppkategorier blev konstigt, och Hem & inredning som egen nivå är samma uppbyggnad som PriceRunner (Inredning & Möbler › Möbler › Soffor).

**Elektronik (Daniel, 2026-11-30): avvaktar.** Ligger kvar som testkategori i demot (B3) och ingår inte i trädet på sikt förrän det är beslutat. Daniel har en ingång till ett företag som säljer Apple-produkter, en möjlig framtida aktör om kategorin öppnas.

*Motivering om kategorin öppnas:* målgruppen är inte de som redan vet vilken modell de vill ha (där vinner prisjämförelsen), utan de som behöver hjälp att förstå vad de behöver. Där är Hitta-dialogen Kroonas fördel ("räcker en MacBook Air för det jag gör?"). Två saker att ta hänsyn till: neutraliteten måste märkas extra tydligt, eftersom råd om få och jämförbara modeller snabbt avslöjar om de lutar mot det dyraste, och begagnat och renoverat är ett naturligt svar i dialogen ("du behöver inte den nya"), i linje med begagnat före nytt.

**Spec-konsekvens:** §3 (Produkt och UX) får en kort beskrivning av F1. Trädet i F2 hålls utanför spec:en, eftersom det ändras oftare, och läggs i `fas05-datamodell.md` när det är beslutat.

## G. Filter och sortering i produktlistor (Daniel, 2026-12-01, ej infört)

*Underlag: genomgång av Prisjakts filtrering (2026-12-01). Design i `wireframes.md` §10, `designsystem.md` §26 och `design.md` §8n. **Fas:** designen hör till Fas 0; filter som kräver varianter och erbjudandedata (storlek, färg, material, kön, lager, nedsatt) får riktig data i Fas 0.5.*

1. **Kombinerbara filter i produktlistor.** En Filter-pill med antal valda öppnar en sheet med filter. Snabbval i samma rad: **Begagnat, Nedsatt och I lager** på alla produktlistor, plus nivå 3 i Kategorivy (F1). *Varför pris får plats:* Kroona ska vara en tjänst för alla, och pris är en viktig faktor. Först när många använder tjänsten kan den få fler att göra små, men mer medvetna val.
2. **Begagnat väljs aktivt.** Användaren bestämmer själv om begagnade resultat ska med. Begagnat är fortfarande en egenskap hos erbjudandet (E2), och skick A–F blir ett filter när Begagnat är valt. Skick visas med Svensk Handels namn (Nyskick, Mycket bra, Bra, Okej, Dåligt). F (Återvinning) visas inte.
3. **Hållbarhetsfiltret** (index 4 eller högre / 3 eller högre) döljer produkter som är "Ej redovisat". Avsiktligt, i linje med B1.
4. **Ingen sortering på hållbarhet** förrän det finns riktig data att gå på. Sortering i Fas 0: Rekommenderat (Relevans i sök), Lägst pris, Högst pris, Nyast.
5. **Certifikat är inget filter.** De ska däremot påverka hållbarhetsindexet på något sätt. Hur är öppet (hör till "Så räknar vi" och spec §9).
6. **Dialogens tolkning fyller i de vanliga filtren** (ändrat 2026-12-01 efter test, ersätter separata chips). Träfflistan från dialogen har en egen rubrik i stället för sökfältet och dialogbannern. Användaren kan ändra filtren fritt; ändringar följer inte med tillbaka till dialogen.

**Spec-konsekvens:** §3 får en kort beskrivning av filter och snabbval. §9 får en öppen punkt om hur certifikat påverkar indexet. **Datamodell:** Nedsatt kräver ordinarie pris på erbjudandet; kontrollera i `fas05-datamodell.md`.

## H. Konton och onboarding (Daniel, 2026-12-02, ej infört)

1. **§4 Konto:** Varje installation får ett anonymt konto från start. Ett riktigt konto (Apple eller e-post) behövs för att data ska finnas kvar mellan enheter och för att göra något publikt, inte för att använda appen. Detaljer i `fas05-datamodell.md` Del 2.
2. **§4 Onboarding steg 4:** Man väljer **områden** att följa, inte företag eller samlingar, och inget följs förvalt utan att användaren valt det, eftersom vi ännu inte vet vad användaren är intresserad av. Avviker från dagens steg 4 ("Visa 6–8 samlingar … följ minst en").
3. **Privat och publik profil (riktning för Fas 1+, Daniel 2026-12-02).** Som Instagram: en privat profil är sökbar, men innehållet (publika samlingar) visas bara för godkända följare. Andra kan be om att få följa, och ägaren godkänner eller nekar. Blir en publik profil privat behåller de som redan följer sin åtkomst. Ägaren kan ta bort följare under "Följare". **I 0.5 (brief 91):** profilen kan vara publik eller privat. Är den privat döljs samlingarna som är märkta Publik för alla utom ägaren, men inställningen ligger kvar, eftersom det ännu inte finns förfrågningar eller godkända följare. Att göra en samling publik med en privat profil gör profilen publik, efter en bekräftelse. **Ändrat (Daniel 2026-12-21): följförfrågningar flyttas till före release.** Med en privat profil kan andra be om att få följa; ägaren godkänner eller nekar under Inställningar › Integritet › Följförfrågningar (med antal nya) och kan ta bort följare under Följare. Godkända följare ser de samlingar som är märkta Publik. Byggs i 0.5 (brief 144). **Regler (Daniel 2026-12-22, brief 144b):** knappen heter "Be om att följa" och blir "Förfrågan skickad" (tryck igen drar tillbaka). Neka är tyst: knappen går tillbaka för den som frågade, ingen notis. Godkänn ger notisen "X godkände din förfrågan". Den som inte följer en privat profil ser toppen (namn, bild, bio, kanaler) men inte samlingarna. Privat → publik godkänner väntande förfrågningar. Följarsiffran blir riktig för riktiga konton. **Förutsättning (brief 144a):** riktiga användares profiler går att nå via `/profile/<användarnamn>`; i dag syns bara de påhittade personerna. Användarnamn blir minst 3 tecken (tidigare 2), och vissa namn är reserverade (me, kroona…, admin, support m.fl.) så att ingen kan utge sig för att vara Kroona (Daniel 2026-12-22). **Företagens namn (Daniel 2026-12-22):** alla varumärkens och organisationers namn, slugs och alias är reserverade automatiskt, så att privatpersoner inte kan ta dem först. När företag får användarnamn i appen (Fas 1, via portalen) sätts de av Kroona-admin och får vara kortare än 3 tecken (t.ex. @hm). Märken som inte finns i katalogen än kan inte reserveras i förväg; riktlinjerna ska därför säga att Kroona kan ändra ett användarnamn som gör intrång i ett varumärke eller utger sig för att vara ett företag.
4. **Profilen får bio, omslagsbild och sociala kanaler före release (Daniel 2026-12-21).** Bio finns redan i datamodellen. Omslagsbilden ligger i toppen på Profildetalj. Sociala kanaler anges som användarnamn per tjänst (Instagram, TikTok, Pinterest och YouTube; ingen egen webbplats, LinkedIn eller X), inte som fria länkar, och Kroona bygger länken, så att ingen kan länka till en bluffsida från en profil. Byggs i 0.5 (brief 143). Design i `wireframes.md` §4.
5. **Rapportera och blockera före release (Daniel 2026-12-21, detaljer 2026-12-22).** App Store kräver det för appar där användare publicerar eget innehåll (riktlinje 1.2): bio, profilbild, omslagsbild, namn och publika samlingar. Byggs i 0.5 som brief 145:
   - **Rapportera** profil eller samling via ⋯ (orsakerna Olämpligt innehåll · Spam eller bedrägeri · Utger sig för att vara någon annan · Annat med fritext). En rapport per person och sak.
   - **Blockera** via ⋯ på en profil: ni slutar följa varandra, förfrågningar tas bort, ni ser inte varandras profiler eller samlingar, den blockerade tas bort som mottagare av dina önskelistor och hens reservationer där försvinner. Den blockerade får inte veta. Hävs i Inställningar › Integritet › Blockerade.
   - **Ordfilter:** en ordlista i databasen stoppar grova ord i namn, användarnamn, bio och samlingsnamn. Bilder hanteras via rapporter.
   - **Kontakta oss** i Hjälp (info@kroona.com).
   - **Riktlinjer för användare** som godkänns när man skaffar ett riktigt konto (en rad med länk). Texten skrivs separat och stäms av mot Apples krav i steg F (Daniel 2026-12-22).
   - **Portalen, Kroona-admin › Rapporter:** avfärda eller dölj innehållet (samlingen, bion, profilbilden eller omslagsbilden). **Ingen avstängning av konton i första versionen (Daniel 2026-12-22).**
   - **Stegen på sikt (Daniel 2026-12-22, ej byggt):** dölja innehåll → pausat konto (profil och samlingar dolda, kan inte publicera, kan logga in och se varför, kan återaktiveras från portalen när innehållet är borttaget) → permanent stängt efter upprepade brott, med varningar däremellan. Kräver riktlinjer för användare som godkänns. Se idébanken.

## I. Tracking och provision i Fas 0.5 (Daniel, 2026-12-04, ej infört)

*Underlag: `fas05-datamodell.md` 1c, beslut 2026-12-04, och Awins programvillkor för HomeRoom (lästa 2026-12-02). Fas 0.5, steg E.*

1. **§5 Attributionsmodell, Provisionens scope:** "hela ordervärdet vid ett köptillfälle" preciseras till "hela ordervärdet exkl. moms och frakt vid ett köptillfälle", samma grund som nätverken använder.
2. **§6 API-endpoint:** anropet får fälten `value` (exkl. moms) och `shipping` (exkl. moms) i stället för bara `value`, och belopp anges i ören. Retur (hel eller del) blir ett eget anrop.
3. **§6 Principen:** i Fas 0.5 ligger redirecten och konverterings-API:t som Edge Functions i Supabase. `kroona.com/go/…` och `api.kroona.com` kommer i Fas 1.
4. **§5 Provisions-livscykel:** via nätverk följer statusen nätverkets (pending, approved, declined, utbetald), inte Kroonas returperiod. Provisionen är nätverkets belopp.
5. **§2 Fas 0.5, steg E:** både direktspåret (testbutiken) och nätverksspåret (Awin) byggs i 0.5, plus en sida Klick och köp för Kroona-admin i portalen.

## J. Ingen konstgjord knapphet (Daniel, 2026-12-07, ej infört)

Ingen konstgjord knapphet eller brådska. Lager och rabatter visas bara som källan anger dem. "Få kvar" visas bara när butikens egen data säger det (status low, eller ett lagerantal på högst 3), "Slut i lager" när erbjudandet är slut, och saknar källan lageruppgift står inget om lagret. Inget härleds eller hittas på (brief 114). Spec: skriv in som princip för produktdata och erbjudanden (§3 och §9).

Sorteringen visas öppet (brief 115): ovanför erbjudandena står "Sorterat på lägsta pris" ("inkl. frakt" när växeln är på), så att det syns att ordningen är neutral och att ingen kan betala för att hamna överst. Pristrend ("Lägre än vanligt") visas bara när prishistorik bevisar den, som text, utan pil eller färg.

## K. Delade önskelistor före lansering (Daniel, 2026-12-15, design beslutad 2026-12-18, ej infört)
Ändrar B5 och wireframes.md ("Delning är Fas 1+"). Önskelistor ska kunna delas, och det ska finnas på plats när appen lanseras. Motivering (Daniel): folk måste se maximalt värde i appen från dag ett, annars används den inte. **Fas:** byggs i 0.5, före lansering. Design i `wireframes.md` §11, data i `fas05-datamodell.md` (Delade önskelistor).
- Skaparen delar en önskelista med andra via en länk.
- Mottagare med konto ser listan i sin app under "Delat med mig" i Sparat och kan **reservera** produkter.
- **Skaparen ser inte vem som reserverat eller vad.** Överraskningen ska finnas kvar.
- En mottagare **utan konto** öppnar länken som en webbsida och kan läsa listan utan krav på konto. Sidan uppmuntrar till att ladda ner appen och skapa konto för att kunna reservera.
- Infotexten i Sparat (brief 129) beskriver redan funktionen.

**Beslut (Daniel, 2026-12-18, designtråden):**
1. **Reservera kräver konto.** Webben är läsläge. Reservationer från gäster skulle kräva ångra-länkar och e-post, alltså mer att bygga och svagare spärrar.
2. **Länken är inbjudan.** Den som öppnar den i appen med konto läggs till under "Delat med mig". Ägaren kan skapa en ny länk (den gamla slutar fungera, de som redan har listan behåller den), se mottagarna och ta bort dem.
3. **Reservationer syns aldrig på webben**, bara i appen för inloggade mottagare som inte är ägaren. Då kan ägaren inte se dem genom att öppna sin egen länk utloggad eller på någon annans telefon.
4. **Den som reserverat får veta när något ändras**, till exempel när ägaren tar bort produkten, ändrar storlek eller antal eller tar bort listan. Ägaren märker inget.
5. **Namnet är "Delat med mig".**
6. **Webben har köplänkar** via Kroonas redirect, och klicket märks som webb. Sidan uppmanar att kolla i appen först, så att ingen köper samma sak. Annars riskerar vi att tappa besökaren till Google eller Prisjakt, och provisionen med.
7. **Andra mottagare ser bara "Reserverad"**, inte vem som reserverat. Det kan läggas till senare utan att datan ändras.
8. **Önskemål per rad:** storlek (bland produktens varianter), antal (1–10) och en kort anteckning. Färg väljs genom att välja produkt, eftersom varje färg är en egen produkt (beslut 2026-12-03).
9. **Länken överlever installation och inloggning.** Android: Play Install Referrer. iOS: webbsidan kopierar länken till urklipp när man trycker på Hämta appen, och appen läser urklipp en gång vid första start (iOS frågar själv om lov). Om det inte fungerar: "Öppna länken igen". En gäst som öppnar länken landar i listan efter inloggningen. Ingen tredjepartstjänst för deferred deep links, eftersom det skulle krocka med förslaget att undvika tredjeparts-SDK:er och ATT (plan.md 2026-12-18).

**Beslutat (Daniel 2026-12-21):** webbsidan ligger på `kroona.com/o/<token>` på hemsidan (Astro, Loopia), en statisk sida som hämtar listan i webbläsaren via `shared_wishlist` i Supabase. Domänen behövs ändå för universal links. Förhandsvisningen när länken delas är allmän; listans namn och bild där kräver en server och ligger i idébanken.

**Senare (idébanken):** ett "köpt"-läge, och att visa vem som reserverat.

**Spec-konsekvens:** §3 "Samlingar och Önskelistor": delning, "Delat med mig" och reservation flyttas från Fas 1+ till före lansering, med punkterna ovan.

## L. AI-sök och drift i skala (Daniel, 2026-12-02, ej infört)

*Underlag: driftkalkyl och genomgång av AI-sök i stor katalog (tråd 2026-12-02). **Fas:** Fas 1, när katalogen går från tiotals till hundratusentals produkter. Inget byggs nu. Ersätter Fas 0-beslutet i spec §3 (AI-dialogen) om att hela katalogen skickas i systemprompten, som spec:en själv säger ska omprövas i Fas 1.*

1. **Databasen hittar, AI:n tolkar och väljer.** AI:n läser aldrig hela katalogen. Flödet:
   - **Vid import:** varje produkt får en embedding (talvektor som beskriver betydelsen, från titel, beskrivning och material), sparad i Postgres med pgvector i Supabase. Räknas om bara när produkten ändras.
   - **I dialogen:** AI:n gör om användarens text till en strukturerad sökning via tool calling (fråga, kategori, maxpris, skick, storlek …).
   - **Hybridsök i databasen:** först hårda filter (pris, kategori, skick, i lager), sedan rankning på betydelse (vektorsök) och ordträff (fritextsök).
   - **De 20–50 bästa** skickas tillbaka till AI:n, som jämför, väljer, förklarar och ställer motfrågor. Varje svar kan bli en ny, smalare sökning.
2. **Billigaste modellen först** (Daniel). Haiku som standard. Modellerna jämförs med samma testfrågor när det finns riktig katalog, och ett byte görs bara om skillnaden märks.
3. **Embedding-modellen väljs separat.** Claude gör inga embeddings. Kandidater: Voyage AI, OpenAI eller en öppen modell. Krav: klarar svenska. Supabases inbyggda modell testas men är främst byggd för engelska.
4. **Samma index används även för** fritextsök i Hitta, "liknande produkter" på Produktdetalj och rekommendationer i Följer. Bild-embeddings (sök på utseende) är en senare möjlighet.
5. **Bilder via CDN** (Daniel: kommer att behövas). Produktbilder levereras inte från Supabase Storage i skala, eftersom trafiken (egress) blir den största driftkostnaden i ett bildflöde. Vilken lösning (handlarnas egna bildadresser via CDN, Cloudflare R2 eller liknande) är inte beslutat. I Fas 0.5 ligger demobilderna i Storage (`catalog`), vilket är okej med påhittad data.

**Spec-konsekvens:** §3 AI-dialogen: ersätt "katalogen skickas i sin helhet i systemprompten" med punkt 1 som Fas 1-arkitektur. §6 eller ett nytt tekniskt stycke får punkt 5 kort. Modell- och leverantörsval (2–3) hålls utanför spec:en.

## M. Dubbelkolla och positionering (förslag 2026-12-17, ej infört, kräver Daniels godkännande)

*Underlag: research-findings-log, sektionen "Dubbelkolla.se — konkurrentanalys" (2026-12-17). **Fas:** positionering och konkurrentanalys, ingen byggfråga.*

1. **§14 Konkurrentanalys — lägg till Dubbelkolla.se** (Sverige, lanserad 2026-10-14, Sweden Buyersclub AB). Prisjämförelse sent i köpresan, 16 breda kategorier, rangordning på lägsta pris som inte kan köpas, gratis anslutning, betalt bara vid köp (direkt eller via affiliatenätverk). Ägs av en återförsäljare som listar sig själv. Premium (channel manager, AI-berikning, omdömen, prisrådgivning, instant checkout) är aviserat men inte lanserat.
2. **§1 och §14.7 — "den enda kanalen utan dold agenda" håller inte längre.** Dubbelkolla och Prisjakt lovar båda att prisordningen inte kan köpas. Förslag: släpp "enda" och luta positioneringen mot det som fortfarande är Kroonas — upptäckt tidigt i köpresan, nytt och begagnat i samma flöde, hållbarhet som passagerare, och **oberoende ägande** (Kroona säljer inget själv). Den formulering som redan finns i §1 (personaliserat, köpbart, användaren har kontrollen, inget köptryck) bär positioneringen bättre än neutralitetslöftet.
3. **§11 Säljargument mot AF — komplettera.** "Gratis, ingen CPC, betala bara vid köp" finns nu hos en svensk aktör med volym och räcker inte som skillnad. Lägg till vad Kroona ger som en prisjämförelse inte gör: köpintention innan kunden vet exakt vad den ska ha, och att produkten visas i sitt sammanhang (stil, varumärke, begagnat, hållbarhet) i stället för i en priskamp.

**Spec-konsekvens:** §14 får en ny post. §1 och §14.7 justeras i formulering. §11 får ett tillägg. Inget i datamodell eller UX ändras.
