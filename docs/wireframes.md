# Kroona — Wireframes

*Levande dokument. Fidelity-nivå mellan ia-karta.md (vilka skärmar finns) och designsystem.md (hur komponenterna ser ut). Grovt innehåll per skärm, journey-optimerat. Statuskoder: ✅ Klar · 🟡 Provisorisk · 🚧 Pågående · ⬜ Ej påbörjad · ⏸ Parkerad. Master i repot (`docs/wireframes.md`), projektet är en spegel.*

> **Uppdaterat 2026-11-26** efter briefer 38–69: avsnitten beskriver det som är byggt. Flikroller (2026-11-18): Hem = hyllor, Följer = Pinterest-flöde av det man följer, Hitta = sök, dialog och kategorier, Sparat = sparat och följt. Nytt avsnitt 9: Profil, Notiser och Inställningar.
>
> **2026-12-18:** nytt avsnitt 11, Delade önskelistor. Appen byggd i brief 137 (2026-12-18) med rättelser 2026-12-21; webbsidan (11e) och länken genom installation kvar.

---

## Bakgrund — varför detaljvyerna kom först
Nästan varje kort i alla flikar pekar mot en detaljvy, så detaljvyerna wireframades före flikarna. Produktdetaljen ledde till datamodellen Produkt / Erbjudande (spec v1.13–v1.14).

---

## 1. Produktdetalj — ✅ Byggd (brief 13–22, 60, 62 och uppföljningar, `app/product/[id].tsx`)
**Nås från:** alla produktkort. Är navet för stegen Jämför och Köp (se Resan).

1. Hero-bild — produktens kanoniska bild
2. Varumärke + produktnamn
3. Hållbarhetsindex — fullt utfällt, oförändrat oavsett erbjudande
4. Spara-knapp (bokmärke, fyllt när sparad), primär position: tryck = snabbspar till Sparade produkter, långt tryck = kortet "Spara i …" (brief 41)
5. **"Finns begagnad hos"** — begagnat-erbjudanden, visas FÖRE nytt. Rad: tjänst, prisläge ("Fast pris: X kr" eller "Auktion, bud från X kr"), länk ut.
6. **"Köp hos"** — nytt-erbjudanden: AF-namn, pris, lager, geografi. Sortering, default pris. Påverkar aldrig begagnat-listan.
7. Liknande produkter — horisontell rad, "Visa fler" till höger om rubriken öppnar listvyn "Liknande <namn>" (brief 131)

**Byggd (brief 13), beslutade avvikelser från designen (Looken A):** hållbarhetsindex som siffra ("4,2 av 5") i faktatabellen · prisläge (Fast pris / Auktion, bud från) på begagnade rader · ingen sorteringskontroll i "Köp hos", pris stigande · inga pricksidor på hero (en bild per produkt) · Spara = fylld ikon och "Sparad", ingen inverterad yta · priset överst = "Från lägsta pris" (med "Begagnat" om lägst är begagnat). Tryck på en erbjudanderad ger haptik och en toast ("Du skulle nu gå till …"), ingen utlänk i Fas 0.

**Sedan brief 70–71:** toppbarens högra knapp är **mer (⋯)** med en förankrad meny: Spara i … (brief 79, tidigare "Spara i samling"), Följ/Sluta följa varumärke (när märket har profil), Dela (platshållare), Visa liknande (öppnar listvyn "Liknande <namn>" sedan brief 131). Följ/Sluta följa i menyn bekräftas med snackbaren "Du följer <märke>" / "Du följer inte längre <märke>" (brief 73). Inget Spara-val, bokmärket på namnraden finns. Produkter utan index (testdata 4, 5, 7) visar "Ej redovisat" och inget löv på korten. Hållbarhetsindexet är tryckbart och öppnar **"Så räknar vi"** (fyra delposter, exempeldata); saknas index visas "Ej redovisat".

**Sedan brief 60–65:** märke (tryckbart till varumärkets profil om den finns), namn och **rund Spara-knapp** (bokmärke, samma glas som tillbaka/dela) på namnraden, pris, **betyg** direkt under ("☆ 4,1 (12 omdömen)"), sedan Hållbarhet (Hållbarhetsindex och fakta). Toppen: bara kantblur, svag statusfältstint i mörkt läge.

**Sedan brief 73:** rubrikerna har en liten ikon framför texten: Hållbarhet (löv), Finns begagnad hos (återvinning), Köp hos (kasse), Liknande (bilder).

**Finns i N färger (brief 114):** direkt under pris och betyg, före Hållbarhet. Rubrikrad **"Färg · <namn>"** (brief 131, ersätter "Finns i N färger"; `label`, "Färg" i `textSecondary` och namnet i `textPrimary`; namnet är variantens färg ur butikens fil och byts med valet; saknas det står bara "Färg" ovanför rutorna; visas även med en enda färg, då utan rutor, men inte alls om även namnet saknas) och en rad runda miniatyrer (44, tumnageln, 1 px `imageEdge`) av modellens färger, i modellens fasta ordning (slug, samma på alla färger, brief 117), den aktuella markerad där den står med en ring på 2 px i `textPrimary` med 2 px luft (`colorSiblings`); raden skrollar så att den aktuella syns. Raden skrollar i sidled ut till skärmkanten, `spacing.sm` mellan bilderna. Etikett: färgnamnet ur datan ("Svart, vald"). Tryck på en annan färg byter produkten på samma skärm (`setParams`, tillbaka går dit man kom ifrån), `selection`-haptik, ingen zoom, korstoning mellan den gamla och den nya produkten utan att passera bakgrunden (brief 115: en ögonblicksbild av den gamla tonas ut över den nya, `motion.duration.base`; Minska rörelse: direkt byte). Inget vitt blink (brief 117): den nya produktens bild förladdas före bytet (högst `motion.swapPrefetchMs`) och heron ritas utan intoning efter bytet. Visas bara när modellen har minst två produkter som säljs. Bilder, inte färgprover.

**Butikskortet, kompakt (brief 119, ersätter det ihopfällda kortet från brief 117; godkänd av Daniel 2026-12-09 i canvasen [Kroona – butiksraden på Produktdetalj](https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo), artboards "Kompakt – ljust" och "Kompakt – mörkt"):** en rad, allt vertikalt centrerat. Padding 12 upptill och nedtill, 12 till vänster om chevron-knappen och 16 till höger (`spacing.md`/`spacing.lg`). Chevron-knappen som förut; till vänster logotypen och 6 under den (`offerRow.logoGap`) butiksbetyg (`star` 12) och hållbarhetsindex (`leaf` 12) med " · " emellan, inget annat. Till höger en tät grupp: priset (17/600, "kr" mindre) och 2 under (`offerRow.noteGap`) all extra information på en rad, högerställd, med " · " emellan i ordningen lager (brief 116) · begagnat · skick · auktion · frakt, t.ex. "Begagnat · Nyskick", "Få kvar · Fri frakt", "Slut i lager · + frakt". Gruppen följer inte raderna till vänster. Ryms raden inte (högst `offerRow.noteMaxWidth` 160) behålls lagret och resten kortas med ellipsis, ingen radbrytning. **Ingen ikon för extern länk** efter priset (Daniel 2026-12-09); tillgänglighetsetiketten "Köp hos <butik>, <pris>" ligger kvar. **Logotypen:** i ljust läge ingen platta, logotypen direkt på kortet, vänsterställd i en ruta 92 × 28 (`offerRow.logoWidth`/`logoHeight`) med samma optiska yta som plattan i brief 118 (1 082 px²). **Mörkt läge (brief 121, ersätter den fasta plattan 104 × 32 från brief 119): logotypen har samma storlek i båda temana; i mörkt läge läggs bara plattan till runt den.** Logotypen räknas i samma ruta 92 × 28 med samma målyta (Filippa K 42 × 26, H&M 41 × 26, Lindex 79 × 14, Nordic Nest 51 × 21, Royal Design 92 × 12). Den ljusa plattan (`overlay.logoPlateLight`, radie `radius.tile`) sluter tätt kring den: bredden logotypen + 6 per sida (`offerRow.platePaddingX`; Filippa K 54, H&M 53, Lindex 91, Nordic Nest 63, Royal Design 104), höjden fast 36 för alla (`offerRow.plateHeight`, rutans 28 + `offerRow.platePaddingY` 4 uppe och nere), logotypen centrerad. Plattan är vänsterställd där logotypen står i ljust läge, med betyg · index `logoGap` under. Namn utan logotyp enligt brief 118: i ljust läge utan platta, i mörkt läge på samma platta med bredden efter texten (högst 104). Den utfällda delen nedan är oförändrad.

**Butikskortet (brief 117, ersätter radens utseende från 115–116; godkänd design i canvasen [Kroona – butiksraden på Produktdetalj](https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo), artboards "Köp hos – ihopfällt" och "Utfällt B – lista med ikoner"; det ihopfällda kortet ersatt av brief 119 ovan):** varje erbjudande är ett eget kort (`surface`, `radius.card`, ingen kant, padding 16), 8 mellan korten, i både Köp hos och Finns begagnad hos. Rad 1, centrerad i höjd: chevron-knappen (32, träffyta 44, `surfaceRaised`, `chevron-down` 16, vrids 180° öppen), logotypplattan 112 × 40 (radie `radius.tile`) och priset till höger (17/600, "kr" mindre) med `link-external` 14. Rad 2 under plattan: butiksbetyg (`star` 12 + värde, DUMMYDATA), hållbarhetsindex (`leaf` 12 + värde eller "Ej redovisat"), Begagnat, skick och Auktion; under priset, högerställt, lager före frakt (brief 116). `caption`, `textSecondary`. Plattan följer regelverket för butikslogotyper (brief 118, `designsystem.md` §18): alltid ljus utan kant, logotyperna lika stora till ytan, vita enfärgade ritade mörka, utan logotyp namnet på en rad. Hela kortet köper utom chevron-knappen; långt tryck: Följ/Sluta följa och Visa butikens sida. Utfällt, under en hårlinje: en lista med ikon (20, egen kolumn) och text (14/20, `spacing.md` mellan raderna), bara det som har data: leverans (`truck`, fraktexten) · lager (`package`) · butiksbetyg ("Butiksbetyg 4,6 av 5 (1 240 omdömen)") · hållbarhet ("Hållbarhetsindex 4,2 av 5" som öppnar "Så räknar vi", eller "Hållbarhet ej redovisat. Butiken har inte redovisat sin hållbarhet hos Kroona än."). Retur och betalning visas när data finns. Sist, under en hårlinje, navigeringsraden "<Butik> i Kroona ›". Ingen knapp till butiken. Inga rubriker eller indrag: listan börjar vid kortets vänsterkant. Pristrend bara som text när prishistorik bevisar den (plats lämnad).

**Inkl. frakt (brief 115):** ovanför den första erbjudandelistan "Sorterat på lägsta pris" (`caption`, `textSecondary`) och till höger växeln "Inkl. frakt" (`Toggle`) med etiketten "Inkl. frakt" (`label`) till vänster om den (pillen från brief 117 är återställd till växeln, Daniel 2026-12-08), sparad lokalt för alla produkter. På: priset är pris + känd frakt (fri = 0), listan sorteras på det och texten blir "Sorterat på lägsta pris inkl. frakt"; okänd frakt visar varans pris med "+ frakt" och sorteras efter de kända. Gäller nya och begagnade erbjudanden (begagnat per tjänst). **Slut i lager sorteras sist** i sin lista (brief 116), oavsett pris och "Inkl. frakt", inom slut-gruppen samma ordning; okänt lager räknas inte som slut. Ordningen är neutral och visas öppet.

**Säljs inte längre (brief 111):** öppnad från en egen lista visar en produkt utan aktivt erbjudande "Säljs inte längre" i stället för priset, och under "Köp hos" raden "Ingen butik säljer den just nu." Finns begagnad hos visas som vanligt om det finns aktiva begagnade erbjudanden (då räknas produkten som såld). Liknande som vanligt (samma kategori).

**Beslut:** Nytt/Begagnat ligger på Erbjudande. Flera begagnat-erbjudanden samtidigt. Prisläge undviker missvisande låga startbud. Begagnat före nytt.
**Öppet:** signal på produktkort för "finns begagnad". Hur begagnat inhämtas (integration eller manuellt i Fas 0).
**Förslag, ej beslutade (Resan):** "Fråga Kroona" direkt på produkten · tydlig info om företaget man stöttar.

---

## 2. Samlingsdetalj (tema/stil/egen samling) — ✅ Byggd (brief 28, gemensam hero brief 65 med tillägg)
**Nås från:** samlingskort på Hem och i Följer, och egna samlingar i Sparat. Samma vy för alla.

1. **Hero** (`ProfileHero`, samma som Partnerdetalj): lägre cover (60 % av 4:5) med parallax, svag toning; längst ned vänster **logotyp** (samlingar med logotyp) eller **titel**, raden **"vad av vem"** (brief 74: "Tema av Kroona", "Kollektion av <företag>", "Samling av <person>", "Privat samling av dig" med lås, "Publik samling av dig"; tryckbar till kuratorns profil), höger **Följ/Följer** och under den **"<N> följare"** (dummy, +1 när du följer; inte för egna samlingar). Uppe till höger **⋯**: egen samling Byt namn, Redigera innehåll, Dela, Ta bort samling; andras Följ/Sluta följa <namn>, Dela.
2. (Raden "Av <kurator>" under hero är borttagen i brief 74.)
3. **Filterrad direkt under hero**, resultatrad med "N produkter" och produktgrid (§10). Ingen rubrik "Produkter · N" (brief 78). Sparade produkter, egna samlingar och önskelistor sorteras **Senast sparad** (förvald).
4. **Egen samling, redigeringsläge** (från menyn i Sparat): rad per produkt med papperskorg, Klar avslutar.
5. **Önskelista** (brief 75): heroraden "Önskelista av dig" med gåva, ingen Följ och inget antal; ⋯ som för egna samlingar (Redigera = bara namn, "Ta bort önskelista"); tomläge "Önskelistan är tom". Delning, önskemål per rad och den delade listan hos mottagaren: §11.

**Ej byggt:** beskrivning (saknas i datan), ändra ordning, eget omslag.

---

## 3. Partnerdetalj (varumärke/återförsäljare) — ✅ Byggd (brief 29, 48, 65, 69)
**Nås från:** varumärkescirklar, PartnerCard, kuratorraden, märket på Produktdetalj. Varumärken, butiker och andrahandstjänster.

1. **Hero** (`ProfileHero`): lägre cover med parallax, svag toning; vänster **rund logotyp + namn** (initialer om logotyp saknas), under **områden** ("Kläder · Skandinavisk stil · Vintage", härledda ur produkterna); höger **Följ/Följer** och under den **"<N> följare"** (brief 74, dummy, +1 när du följer). Uppe till höger **⋯**: Följ/Sluta följa <namn>, Dela (brief 74).
2. "Om varumärket" / "Om butiken" / "Om tjänsten": beskrivning och värdegrund
3. **Hållbarhet** (brief 69–70, alltid): Hållbarhetsindex som faktarad (tryck öppnar "Så räknar vi"), eller **"Ej redovisat"** med en neutral rad när index saknas; certifikat som chips (tryck öppnar kort med förklaring) och hållbara initiativ som lista, var för sig bara när de finns.
4. Finns: e-handel, butiker och var
5. **Samlingar · N**: hylla med kollektioner
6. **Produkter** (rubrik utan antal, brief 78): filterrad, resultatrad med "N produkter" och produktgrid (§10)

**Varumärke utan ägare (brief 112):** alla varumärken har en sida (`/partner/<varumärkets slug>`), även de som bara finns i en butiks fil. Samma komponent och hierarkirörelse. Hero med första produktens bild (Rekommenderat), initialavatar, namn, områden och Följ med antal (dummy). ⋯: Följ/Sluta följa, Dela. Sedan **Hållbarhet** ("Ej redovisat", "Varumärket har inte redovisat sin hållbarhet hos Kroona än."), **Säljs hos** (butikerna som säljer märket, rader som Varumärken i Sparat, tryck öppnar butikens sida; finns på alla varumärkessidor, även med ägare, och varumärket självt räknas inte, Daniel 2026-12-07) och **Produkter** med filter (Varumärke och Butik visas inte). Ingen Om, inga tomma rutor för logotyp, certifikat eller initiativ: det som saknas syns som frånvaro. Märket på Produktdetalj öppnar sidan för alla produkter. Följs med varumärkets slug och syns i Sparat → Följer → Varumärken och i Följer-flödet. Ett varumärke med ägare ser ut som förut, men får också Säljs hos när andra säljer det (t.ex. begagnat hos Återbruket).

**Sedan brief 73:** rubrikerna har en liten ikon framför texten: Om … (info), Hållbarhet (löv), Finns (kartnål), Samlingar (mappar), Produkter (produkt). Följ-pillen i hero får ingen snackbar; den byter själv till "Följer".

---

## 4. Profildetalj (person) — ✅ Fas 0 dummy (brief 37)
**Beslut 2026-11-20 (Daniel):** personer går att följa. I Fas 0 med dummypersoner och lokal följ-lagring; riktig social funktion (konton, följarlistor, feed från personer, notiser, skapa profil) är Fas 1+.

**Nås från:** Följer → Personer i Sparat, raden "Samling av <person>" i Samlingsdetaljens hero, ProfileCard (med person). Personernas samlingar syns under "Populära samlingar" på Hem.

1. Avatar (96, initialer), zoommål från raden/kortet
2. Namn, @handle, "N följare · M samlingar"
3. Kort bio
4. Följ/Följer
5. Hylla "Samlingar" (personens publika samlingar → Samlingsdetalj)

Varumärkesidentitet täcks av Partnerdetalj.

**Toppen före release (Daniel 2026-12-21, byggs i brief 143, `spec-forslag.md` H4):**
1. **Med omslagsbild:** `ProfileHero` som på Partnerdetalj och Samlingsdetalj, cover 60 % av 4:5 med parallax och svag toning. Tillbakapil ovanpå covern (⋯ kommer med rapportera och blockera, brief 145; brief 143 lägger ingen tom meny). Avataren (96) överlappar coverns nederkant till vänster, med en ring i sidans bakgrundsfärg. Till höger i samma höjd: **Följ/Följer**, eller **Redigera profil** på den egna profilen (öppnar Inställningar › Profil).
2. **Utan omslagsbild:** samma vänsterställda uppbyggnad som med omslagsbild, bara utan covern (Daniel 2026-12-21, brief 143b): avatar 96 till vänster och knappen till höger på samma rad, nederkanterna i linje, under tillbakapilen; texten vänsterställd under. Ingen tom yta eller påhittad toning. Profilen ska se likadan ut med och utan omslagsbild, så att toppen inte byter form när någon lägger till en.
3. Under: namn, @handle, "N följare · M samlingar".
4. **Bio:** högst 160 tecken, ingen formatering, radbrytningar tillåts (högst 3). Länkar i bion är vanlig text, aldrig klickbara.
5. **Sociala kanaler:** en rad med ikon och @användarnamn per kanal, i ordningen Instagram · TikTok · Pinterest · YouTube. Högst ett per tjänst. Användaren anger bara användarnamnet; appen bygger länken och öppnar tjänstens app eller webb. Ingen egen webbplats, LinkedIn eller X (Daniel 2026-12-21).
6. Hyllan Samlingar som i dag.
- **Redigeras** i Inställningar › Profil: Omslagsbild (samma meny som profilbilden: Ta foto · Välj från bilder · Ta bort bild, beskärs till coverns format) · Bio (steg med räknare) · Sociala kanaler (steg med ett fält per tjänst, prefix "@", validering per tjänst).
- **Adress (brief 144a):** `/profile/<användarnamn>` för alla, även de påhittade personerna; gamla slugs leder vidare. `me` är reserverat för den egna profilen och kan inte bli ett användarnamn.
- **Följa (brief 144b):** publik profil: Följ/Följer som i dag, ägaren får notisen "X följer dig". Privat profil: **Be om att följa** → **Förfrågan skickad** (tryck igen: dra tillbaka). Den som inte följer en privat profil ser toppen (omslag, avatar, namn, @handle, siffror, bio, kanaler) och i stället för samlingarna raden "Profilen är privat. Be om att följa för att se samlingarna." (`body`, `textSecondary`).
- **⋯ på andras profiler (brief 145):** Rapportera · Blockera (med bekräftelse "Blockera @x? Ni slutar följa varandra, och @x kan inte se din profil eller be om att följa dig. @x får inte veta det."). ⋯ på andras samlingar får Rapportera.
---

## 5. Hem — ✅ Byggd (brief 43–51, 63 och uppföljningar)
**Roll:** samlingspunkt som Spotify. Hyllor med kort; produktkort bara i "Kanske intressant för dig".

1. Topp: avatar (→ Profil), Kroona-logotyp, klocka (→ Notiser, prick vid olästa)
2. Hälsning som varierar efter tid på dygnet (lista i `lib/greetings.ts`, en slumpad rad per appstart, en rad)
3. Fältet "Vad är du intresserad av idag?" (→ Sökläget), sedan pillar Allt/Kläder/Möbler/Begagnat (filtrerar inget än)
4. **Fortsätt där du var:** senast använda dialoger, sökningar, egen samling och delad önskelista (2026-12-21, se §11c.9), högst 4, mindre liggande kort (240 × 160) med typikon; utan bild en dämpad toning
5. Skapat för dig (mixar) · Samlingar för dig (stora kort, logotyp eller titel) · Fler i din stil (cirklar: företag och personer) · Områden (små kort) · Populära samlingar (kollage) · Kanske intressant för dig (produktkort)

**Öppet:** pillarnas filter, hyllström/rankning.

---

## 6. Följer — ✅ Byggd (brief 59, dummylogik)
**Roll:** Pinterest-flöde: produkter från det man följer (samlingar, varumärken och butiker, områden, personers samlingar) och inspiration som liknar det, blandade jämnt, i ny ordning vid öppning och pull-to-refresh.

1. Rubrik "Följer" och vyväljare (masonry / en kolumn, hålls under sessionen)
2. Pillar: Alla, Kläder, Möbler, Begagnat och följda områden
3. Masonry (produktkort M) eller en kolumn (produktkort L med bokmärke på namnraden)
4. Tomläge när man inte följer något: "Följ något som du gillar", fyra områden, "Se alla områden"

**Fas 1+:** riktig rekommendation, uppdateringskort, oändlig scroll (visar högst 40).

---

## 7. Hitta — ✅ Byggd (brief 53–54, 66 och uppföljningar)
**Roll:** hitta produkter på tre sätt: sök, dialog och kategorier.

1. Rubrik "Hitta", fältet **"Ställ en fråga eller sök"** och hjälpraden (→ Sökläget: "Fråga om …" först, sedan "Sök efter …" (brief 81), förslag, senaste sökningar; fältet har `find`)
2. **Idéer för dig** (idékort → Sökresultat), Visa fler → Idéer
3. **Tidigare:** de 3 senaste dialogerna och sökningarna (ikon `stars`/`search`, "Dialog · Idag"), Visa fler → **Arkiv**
4. **Kategorier:** fyra kort 109 × 150 (Mode, Hem & inredning, Elektronik, Begagnat) i en rad som rullar i sidled, Visa fler → **Alla kategorier** (3-kolumnsgrid, A–Ö). Kortet öppnar Kategorivyn, som visar underkategorierna som bildkort (brief 108, §10 Per skärm).
5. **Områden och stilar:** 2-kolumnsgrid, Visa fler → Alla områden

**Dialog** (egen skärm): toppen "Fråga AI" med avgränsningen som undertext (brief 81, tidigare pill), startförslag efter kategorins grupp (brief 107: Mode, Hem & inredning, annars allmänna; `data/dialogStarters.ts`), produktkorten som en horisontell hylla under AI:ns bubbla med Hems mindre kort (brief 107, tidigare två kolumner). Fältet "Ställ en fråga" i AskBar-stil med avstängd mikrofon och skicka-knappen inne i fältet. Skriver-indikator med tre hoppande punkter som byts mot svaret i samma bubbla; svaret visar fet text och punktlistor. **Skroll (brief 82):** den skickade frågan hamnar överst och listan står still medan svaret kommer; sparad dialog öppnas med senaste frågan överst; tangentbordet stängs när man skickar. Sparas lokalt när den fått ett svar och kan återupptas med hela historiken.
**Arkiv** (`app/archive.tsx`): Idag / Igår / Tidigare, pillar Alla / Dialoger / Sökningar, långt tryck Öppna/Ta bort, Rensa allt (bekräftas), tomläge med `history`.

**Ej byggt:** jämförelse i dialogen, röst (mikrofonen är bara ikon), sök i historiken (Fas 1+).

---

## 8. Sparat — ✅ Byggd (brief 35, 37, 61, 67, redigera samlingar 2026-11-26)
**Roll:** det man sparat och följer, där man hanterar det.

1. Header — "Sparat" + **"+"** uppe till höger (öppnar Sheet: Skapa samling). Ersätter "Ny samling"-kortet.
2. Flikar överst: **Mina listor | Delat med mig | Följer** (brief 85, tidigare "Mina samlingar"; Delat med mig sedan 2026-12-21, bara när användaren har minst en delad lista, se §11c.7).
3. **Mina listor:** Sparade produkter alltid som rad, 24 under flikarnas understrykning, oberoende av vyväljaren (brief 85).
   - **"Sparade produkter"** (hette Gillade produkter före brief 61) som egen specialrad överst: *inte* en samling. Bokmärket sparar dit, och en produkt kan ligga både där och i en samling.
   - Egna samlingar som **rader** (standard) eller **kort** (växlare). Mosaikomslag av de fyra första produkterna, namn, antal, Privat/Publik.
   - **Samlingar | Önskelistor (brief 83, ersätter brief 75:s två sektioner):** under Sparade produkter och avdelaren ligger verktygsraden med segmentet **Samlingar | Önskelistor** och vyväljaren; en lista i taget. Önskelistor visar gåva och "Önskelista · N produkter". Tomläge "Inga önskelistor än" / "Inga samlingar än" med knappen Skapa; "+" skapar den typ som är vald. Segmentet syns alltid.
   - **Spara i en lista (brief 127):** tryck på en samling eller önskelista i "Spara i …" sparar, stänger och visar "Sparad i **<namn>** · Ändra". Ändra öppnar flerval (§8b).
   - **Info** (ikonknapp precis till höger om segmentet Samlingar | Önskelistor, bara i Mina listor, brief 127, flyttad i brief 129): sheeten "Samlingar och önskelistor" med avsnitten Samling, Önskelista och Så sparar du. Texten beskriver delning och reservation innan de är byggda; avsiktligt (Daniel 2026-12-15, `spec-forslag.md` K).
4. **Följer** i sektioner (brief 127): **Varumärken**, **Butiker** (även andrahand), **Personer**, **Områden**, **Samlingar**. De tre senast följda per typ, och **"Visa alla"** till höger om sektionsrubriken vid fler än tre (brief 128) → egen listvy per typ (`app/following/[type].tsx`, samma rader, senast följd först, sticky tillbaka, rubrik "Varumärken du följer", "Butiker du följer", "Personer du följer", "Områden du följer" eller "Samlingar du följer"). Mer-knapp och långt tryck på raden: **Sluta följa <namn>**, **Dela** (platshållare).
5. Bekräftelser via Snackbar med fetstilta namn ("**<produkt>** lades till i **<samling>** · Visa", brief 61).

**Byggt (brief 35, Personer brief 37, Områden brief 54):** allt ovan. Rader: mosaikthumb 56/r14, "Privat · N produkter" med lås / "Publik · N produkter"; kortvy 2 kolumner; vy-valet sparas lokalt; "N samlingar" räknar bara egna. Följer: Varumärken (avatar 48, "N samlingar"), Samlingar (mosaik 48, "Av Kroona/<varumärke>"), max 3 (Visa alla: se punkt 4, brief 127). Följer: "Sluta följa" med följ-ikon efter typ (företag `company-check`, person `user-check`, brief 67). Tomlägen med wrap-knapp ("Skapa samling", "Utforska" → Hitta). Spara från produkt: se §8b (brief 40).

**Redigera egna samlingar (2026-11-26, lokalt):** långt tryck (lyfter tumnageln) eller **mer-knappen** (more-horizontal, förankrad meny vid knappen sedan brief 70) på raden → **Redigera** (brief 75: namn och "Håll samlingen privat"; önskelistor bara namn; tomt eller oförändrat går inte), **Redigera innehåll** (Samlingsdetalj i redigeringsläge), **Dela** (platshållare), **Ta bort samling** (systemets bekräftelse, destruktiv). Snackbar med fetstilta namn. **Ej byggt:** ändra ordning, eget omslag (idébanken).

**Skapa (brief 75):** "+" öppnar Skapa samling med typvalet **Samling | Önskelista** överst; Önskelista ger rubriken "Skapa önskelista" och växeln "Håll privat" på och låst ("Önskelistor är alltid privata. Du kan dela dem med andra senare."). Delning: se §11 (spec-forslag K, byggs i 0.5 före lansering).

**Säljs inte längre (brief 111):** en sparad produkt som ingen butik säljer längre ligger kvar på sin plats i Sparade produkter, egna samlingar och önskelistor: nedtonad bild, "Säljs inte längre" i stället för priset, inget betyg och inga märken. Långt tryck ger bara **Ta bort ur listan** (i Sparade produkter samma som att ta bort bokmärket) och **Visa liknande**. Den räknas i "N produkter"; filter på pris, skick, butik, i lager eller nedsatt döljer den. Visas aldrig utanför egna listor.

Att öppna en samling leder till Samlingsdetalj ("Privat/Publik samling av dig" eller "Önskelista av dig", ingen Följ). Att öppna ett varumärke leder till Partnerdetalj. Lagras lokalt i Fas 0.

---

## 8b. Spara i … (kort-sheet) — ✅ Byggd (brief 40–41, ersätter Lägg till i samling från brief 36–39)
**Spara-flödet (Instagram-mönstret):** tryck på Spara (bokmärke) = snabbspar till Sparade produkter, med snackbar "**<produkt>** lades till i sparade produkter · **Ändra**" (Ändra öppnar kortet, så att långt tryck blir upptäckbart). Nytt tryck tar bort den: "**<produkt>** togs bort från sparade produkter" (brief 61). **Långt tryck** på Spara, menyvalet **"Spara i …"** (brief 79, tidigare "Spara i samling") eller Ändra öppnar kortet; när det stängs "**<produkt>** lades till i **<samling>** · Visa".

1. Kort med luft runt om över mörk overlay; öppnas på 2/3 av skärmhöjden, växer till full höjd när man skrollar upp, krymper och stängs när man drar ned på listans topp (eller trycker på overlayen)
2. Rubrik "Spara i …" (vänsterställd) och högerställd textlänk **"Ny samling"** (neutral) → Skapa samling i samma kort (full höjd, chevron tillbaka); Spara skapar samlingen med produkten i, kortet stängs
3. Lista: **Sparade produkter** alltid överst (bokmärke, antal), sedan egna samlingar (mosaik 48, namn, "Privat/Publik · N produkter") och önskelistor (gåva, "Önskelista · N produkter"), med en liten etikett "Samlingar" / "Önskelistor" före varje grupp när båda finns (brief 75); två lägen (brief 127):
   - **Ett val** (standard): inga cirklar på listorna. Tryck sparar produkten där, stänger kortet och visar "Sparad i **<namn>** · **Ändra**".
   - **Flerval** (från Ändra, eller när produkten redan ligger i en samling eller önskelista): val-cirkel till höger, tryck växlar direkt, flera går.
   - Raden Sparade produkter har alltid cirkel och växlar utan att stänga.
4. Ingen CTA nedtill (blur kvar), ingen produktchip, sök eller X
5. Tomt läge: bara raden Sparade produkter; länken Ny samling finns kvar

Vid stängning i flerval, eller efter Ny samling, om något lagts till: snackbar "**<produkt>** lades till i **<samling>** · Visa" eller "… lades till i N samlingar · Visa" (→ Sparat). Bara borttagningar: ingen snackbar.

**Plus/minus-märke (brief 71):** snackbarens produktminiatyr får ett litet runt märke överst till höger: plus när produkten lades till (sparade produkter, samling, N samlingar), minus när den togs bort (sparade produkter, eller ur en samling i Redigera innehåll). Kort pop när snackbaren visas.
---

## 9. Profil, Notiser och Inställningar — ✅ Fas 0 dummy (brief 64), struktur brief 141–142 (Daniel 2026-12-21)
**Profil** (profilpanelen, brief 135, `components/profile/`): panel från vänster, öppnas från avataren på Hem. 85 % av skärmens bredd, appen nedtonad bakom. Uppifrån: kryss till vänster (där avataren på Hem sitter) · **överdelen** med avatar 64, namn, @handle och e-post till höger om avataren, och under namnet länken **"Visa profil ›"** · räknare Följer/Sparade på en rad · hårlinje · rader **Inställningar · Hjälp** (brief 145: hjälptexten "Har du frågor, eller vill du anmäla något? Mejla oss, så svarar vi så snart vi kan." och en grupp med **Kontakta oss** (värdet info@kroona.com, öppnar mejlappen) och **Riktlinjer** (öppnar kroona.com/riktlinjer/ i appens webbläsare)) **· Logga ut** · längst ner, subtilt, **"Version 1.0.0"** (`caption`, `textTertiary`, centrerad, ingen tryckyta). Gäst: Logga in eller skapa konto överst, ingen "Visa profil" och ingen tryckyta i överdelen.
- **Brief 142:** hela överdelen (avatar, namn, @handle, Visa profil) är en tryckyta som stänger panelen och öppnar den egna Profildetaljen (`/profile/me`). Raden Min profil (brief 141) tas bort: den ledde ut ur panelen bland rader som borrar nedåt. Avataren och namnet är inte längre genvägar för att ändra bild och namn; det görs i Inställningar › Profil. Ett ställe att visa profilen, ett att ändra den.
- **Den egna Profildetaljen** visas så som andra ser den, med knappen **Redigera profil** i stället för Följ. Den öppnar profilpanelen direkt på **Inställningar › Profil**. Är profilen privat ser ägaren ändå sin egen sida, med raden "Din profil är privat. Bara du ser det här." under namnet.
- **Stänger:** krysset, tryck utanför, drag åt vänster förbi halva vägen eller en flick.
- **Undersidor** (Inställningar och dess sidor, Hjälp) glider in från höger inne i panelen. Tillbakapil på kryssets plats, eller drag från panelens vänsterkant. Tryck utanför stänger hela panelen.
- **När kontot byts (brief 148):** Logga in från raden "Logga in eller skapa konto" stänger arket och panelen i samma rörelse, och snackbaren visas över Hem. Logga ut, Radera konto och Radera mina data: sidan står kvar som den var medan det pågår. När det har lyckats stängs skärmarna ovanpå flikarna och Hem väljs medan panelen ligger kvar, sedan stängs panelen och snackbaren (eller dialogrutan om Apple inte kunde nås, brief 147) visas över Hem. Misslyckas det ligger panelen kvar på samma sida. Inloggning från andra ställen (reservera, följa, skapa samling, publik) fortsätter med det man höll på med.
- **Policylänkar (brief 149):** ovanför versionen längst ner raden **Integritet · Villkor · Riktlinjer**, för gäster och konton. Varje länk öppnas i appens webbläsare. Riktlinjer finns kvar i Hjälp.
- **Pausat konto (brief 149):** under överdelen raden "Ditt konto är pausat. Andra ser inte din profil eller dina samlingar." (`warning`, `label`, `textSecondary`) och under den länkarna **Riktlinjer** · **Kontakta oss** (mejlappen till info@kroona.com). Läget läses om när appen blir aktiv. Där något stoppas visas "Ditt konto är pausat." i stället för nätverksfelet: under fältet i Namn, Bio, Användarnamn och Kanaler (med Kontakta oss), i arket Gör profilen publik, på länksidan för en önskelista (med knappen Kontakta oss), och annars i snackbaren med knappen Kontakta oss (växeln Publik profil, bilderna, publika samlingar, Följ, Godkänn, Dela och Reservera). Notiserna "Kroona har pausat ditt konto eftersom riktlinjerna inte följdes." och "Ditt konto är inte längre pausat." har ikonen `warning`.
**Notiser** (`app/notifications.tsx`, från klockan, från höger): 7 dummynotiser, Idag / Tidigare, tomläge "Inga notiser än". Prick på klockan vid olästa, borta när sidan öppnats (gäller sessionen).
**Inställningar** (undersida i profilpanelen, indexsida från brief 142): bara rader med chevron och ett kort värde till höger, varje rad öppnar en egen sida. Lätt att skanna.
1. **Profil ›** (bara riktiga konton, inget värde): Profilbild (samma meny som tidigare, brief 133) · Omslagsbild (miniatyr eller "Ingen", samma meny, brief 143) · Visningsnamn (brief 134) · Användarnamn (3–30 tecken, a–z och 0–9, vissa namn är reserverade, brief 144a) · Bio (början av texten, brief 143) · Sociala kanaler ("N kanaler" eller "Inga", brief 143).
2. **Integritet ›** (bara riktiga konton, värdet Publik eller Privat): Publik profil, växeln med förklaringen (dagens steg Publik profil). *Senare:* **Följförfrågningar** (brief 144b; lista med avatar, namn, @handle, Godkänn och Neka; antalet nya som siffra på raden, på Integritet och på Inställningar i panelen) · **Följare** (brief 144b; lista med Ta bort, tyst) · **Blockerade** (✅ brief 145; raden med antalet som värde när det finns några, lista med Häv blockering).
3. **Notiser ›**
4. **Utseende ›** (värdet System, Ljust eller Mörkt): tre rader med bock på den valda, gäller direkt.
5. **Konto ›** (bara riktiga konton): Inloggad med (Apple eller e-postadressen, ingen tryckyta) · Radera konto (steg med förklaring och knapp, sedan en sista fråga).
6. **Utvecklare:** Komponenter (dev), bara i utvecklingsläge.
- **Gäst:** Utseende ›, Notiser › och raden Radera mina data direkt på indexsidan.

**Notiser** (undersida till Inställningar, brief 141; dummy utom önskelistor, kopplas på riktigt med push i steg F):
- **Kanaler:** I appen ("Alltid på") · Mejl ("Kommer snart") · Telefonnotis ("Kommer snart"). Inga växlar och ingen tryckyta förrän kanalen finns.
- **Notistyper** (växlar, dummy, sparas inte): Nytt från det du följer (hjälptext: "Nya samlingar. Nya produkter syns i Följer.") · Lägre pris på sparat · Prisbevakningar · Nya följare · Omnämningar.
- **Önskelistor:** Ändringar i det du reserverat, värdet "Alltid på", hjälptext "När någon tar bort eller ändrar en produkt du reserverat." De här notiserna är riktiga (brief 136) och kan inte stängas av: de är besked om något du har gjort, inte utskick.
- **Senare:** Omnämningar får valet Från alla / Från de du följer när kommentarer finns (Fas 1+). Prisbevakning finns inte som funktion än.

**Fas 1+ / steg F:** riktiga notisinställningar, mejl och push.

---

## 10. Filter och sortering i produktlistor — ✅ Byggd (brief 77, 2026-12-01)
**Gäller:** Kategorivy, Sökresultat, Områdesdetalj, Samlingsdetalj och Partnerdetalj. Inte Hem eller Följer (deras pillar är oförändrade). Komponenter i `designsystem.md` §26, mått i `design.md` §8n, beslut i `spec-forslag.md` G.
**Varför:** i dag finns bara en pill-rad per skärm och inga kombinerbara filter. Ikonen `filter` används inte, och Pris och Stil i Sökresultat är inte byggda. Prisjakts mönster (Filter-knapp med antal, valbara snabbval utan ×, antal per värde, "Visa N produkter") är förebilden, men på en rad och utan accentfärger.

**Avstånd (brief 79):** innehållet ovanför → filterraden 24 (`spacing.xl`, även rubriken i Kategorivy), filterraden → resultatraden 8, resultatraden → grid 8.

### Listan uppifrån (under skärmens topp eller hero)
1. **Filterrad** (en rad, rullar i sidled, inga gruppetiketter):
   - **Filter-pill** först: ikonen `filter` + "Filter". När filter är valda blir den vald (inverterad) med ett **antalsmärke** inuti ("Filter ③"). Tryck öppnar Filter-sheeten.
   - **Valda värden som inte är snabbval** (t.ex. "Svart", "Under 1 000 kr") direkt efter, som valda pillar.
   - **Snabbval:** i Kategorivy först nivå 3 (spec-forslag F1, t.ex. Dunjackor, Parkas). Sedan på alla skärmar **Begagnat · Nedsatt · I lager**, och utanför Kategorivy de vanligaste varumärkena i listan (högst fyra).
   - Inga ×: tryck väljer eller avmarkerar, vald = inverterad. Snabbvalen och sheeten delar samma tillstånd. Ett snabbval visas bara när det ger träffar och inte redan gäller alla.
2. **Resultatrad:** "N produkter" till vänster. Till höger sortering ("Rekommenderat" + ikon) och vyväljaren masonry / en kolumn (som i Följer, valet hålls under sessionen och delas med Följer).
   - Tryck på sorteringen öppnar en förankrad meny: **Rekommenderat** (i Sökresultat **Relevans**) · **Lägst pris** · **Högst pris** · **Nyast**. Vald rad har bock. Ingen sortering på hållbarhet förrän det finns riktig data (G4).
   - **Egna listor** (Sparade produkter, egna samlingar, önskelistor; brief 78): **Senast sparad** (förvald, nyast sparad först) · **Lägst pris** · **Högst pris**.
   - Antalet står alltid här, på alla produktlistor (brief 78), aldrig i en rubrik ovanför.
3. **Grid:** masonry (ProductCard M) eller en kolumn (ProductCard L med bokmärke), som Följer.
4. **Tomläge med filter:** "Inga produkter matchar" (`title2`), "Prova att ta bort något filter." och knappen "Rensa filter" (secondary).

### Filter-sheeten
Helskärms-Sheet, rubrik "Filter", X till höger (stänger utan att ändra något). Innehållet skrollar, CTA:erna ligger fast.
1. **Valda filter** (bara när något är valt): pillar med × (här finns plats). Tryck tar bort.
2. **Skick:** Ny · Begagnat (båda valda som standard, användaren väljer aktivt bort det ena). Är Begagnat valt visas **skicket** som pillar under, med Svensk Handels namn (brief 80): Nyskick · Mycket bra · Bra · Okej · Dåligt. F (Återvinning) visas inte. Vald pill i filterraden: "Mycket bra skick" osv.
3. **Pris:** två fält (från / till, "kr") och ett reglage med två handtag. Gäller lägsta pris bland de erbjudanden som matchar valet i Skick.
4. **Visa bara:** I lager · Nedsatt (växlar).
5. **Storlek** (pillar: kläder XS → XXL, skor stigande, One size sist), **Mått (cm)** (pillar "160 × 230", runda "Ø 200", minst till störst; de åtta vanligaste och "Visa alla (N)", brief 109), **Färg** (rader med färgprov), **Material**, **Varumärke**, **Butik**, **Stil**, **Kön** (bara när listan har mode).
6. **Hållbarhet:** Hållbarhetsindex 4 eller högre · 3 eller högre (ett val). Döljer produkter som är "Ej redovisat" (G3). Certifikat är inget filter (G5).

**Regler:**
- Ett filter visas bara när det har minst två värden i den aktuella listan. Kategorin styr ordningen (mode: Storlek, Färg, Kön före Material; hem: Material och Färg först, sedan Storlek och Mått). Storlek och Mått blandas aldrig, och Storlek står före Mått när båda visas (brief 109). Valda pillar: "Storlek M", "160 × 230 cm".
- Varje värde visar antal träffar till höger. Värden med 0 träffar döljs, valda visas alltid.
- Långa listor (Varumärke, Butik) visar fem värden och "Visa alla (N)".
- Nederst: **Rensa** (secondary, inaktiv utan val) och **Visa N produkter** (primary). Ger valet inga träffar står det "Inga träffar" och knappen är inaktiv. Valen gäller först när man trycker på Visa.
- Ingen sökruta för filter (Prisjakt har "Hitta filter"): vi har runt tio filter, inte fyrtio.

### Träfflistan från dialogen (brief 79, ersätter dialogens chips)
- **Toppen:** `ScreenHeader` med tillbaka och rubriken **"Förslag från dialogen"**, inget sökfält och ingen banner. Tillbaka går till dialogen där man var.
- **Filtren:** dialogens tolkning (t.ex. under 1 500 kr, svart, i lager) blir **vanliga valda filter**: valda pillar i filterraden, räknas i märket, syns i sheeten och går att ändra och ta bort. Inget märke för att något kommer från AI:n.
- Ändringar i listan följer inte med tillbaka till dialogen.
- Fas 0: ingen väg från dialogen hit än. Dev-sidans "Visa exempel" öppnar listan (`/results?dialog=1&filters=<JSON>`).
- Vanlig sökning har kvar sökfältet och bannern; bannerns undertext är **"Få hjälp att hitta rätt"** (brief 79).
- Sökresultat från ett **idékort** har ingen dialog: idéns filter (t.ex. ny, maxpris, material) visas som vanliga valda filter och går att ändra.

### Per skärm
- **Kategorivy:** pillen **"Fråga AI"** (`stars`, 36 hög) står till höger om rubriken på samma rad (brief 78); rubriken radbryter före den. Filterraden kommer direkt under rubriken (nivå 3 blir snabbval). **Med underkategorier (brief 108):** har kategorin barn i nästa nivå med produkter ligger en rad bildkort (samma som Hittas kategorikort, 109 × 150) mellan rubriken och filterraden; ett kort öppnar underkategorins Kategorivy. Listan visar alla produkter i kategorin, och snabbvalen är Begagnat, Nedsatt, I lager och de vanligaste märkena (inte nivå 3). Utan sådana barn: ingen kortrad, nivå 3 som snabbval först (ärvd från närmaste överordnade kategori som har en). Text-flikar används inte för nivåer.
- **Sökresultat:** filterraden ersätter Alla / Nytt / Begagnat. Begagnat blir snabbval, Nytt (nyheter) blir sorteringen Nyast. Bannern ligger kvar.
- **Områdesdetalj:** under beskrivningen. **Följ / Följer** står till höger om rubriken på samma rad, som Kategorivyns "Fråga AI" (pill 36 hög, brief 126); rubriken radbryter före den.
- **Mer som <namn>** (`app/more-like/[id].tsx`, brief 127): från pillen **Hitta fler** (ikon `find`) i hero på egna samlingar och önskelistor med innehåll. Rubrik, filterrad, resultatrad och grid som Kategorivy. Produkter i samma kategorier eller från samma varumärken, utom de som redan ligger i listan; de som delar båda först. Tomt: "Det finns inga fler liknande produkter just nu."
- **Liknande <produktnamn>** (`app/similar/[id].tsx`, brief 131): från **Visa liknande** i produktkortets kontextmeny (även på produkter som inte säljs längre) och i ⋯-menyn på Produktdetalj, och från **Visa fler** vid sektionen Liknande. Samma skärm som Mer som (`components/SelectionScreen.tsx`). Samma urval som sektionen, men hela listan. Tomt: "Det finns inga liknande produkter just nu."
- **Samlingsdetalj:** filterraden ersätter text-flikarna (Alla, kategorier, stilar, Nytt; kategori och stil finns i sheeten) och kommer direkt under hero; ingen rubrik "Produkter · N" (brief 78). Inget filter i redigeringsläget. Varumärke och Butik visas inte när samlingen är ett företags.
- **Partnerdetalj:** under rubriken "Produkter" (med ikon, utan antal, brief 78). Varumärke och Butik visas aldrig.
- **Produktkortets pris** (brief 78): med filter som rör erbjudandet (Skick, skickgrad, Butik, I lager, Nedsatt, Pris) visar kortet lägsta pris bland de matchande erbjudandena; "Begagnat" före priset när det är begagnat och ordinarie pris överstruket (`caption` `textTertiary`) när det är nedsatt. Prissorteringen använder samma pris.

### Avvikelser i bygget (brief 77)
- **Kategorivy, nivå 3:** kläder saknar typ i datan, så snabbvalen är kön (Dam, Herr, Unisex) för Kläder, typ för Möbler och Elektronik och kategori för Begagnat. Antalet står i resultatraden.
- **Sökresultat:** bannern ligger överst under fältet, före filterraden, så att filterraden, resultatraden och griden hänger ihop.
- **Områdesdetalj:** antalet flyttade från raden med Följ till resultatraden.
- **Material** grupperas i filtret (Läder, Ull, Trä, Rotting, Metall, Textil, Plast) eftersom `facts.material` är fritext; en produkt kan höra till flera.
- **Erbjudandenivå:** Skick, skickgrad, Butik, I lager och Nedsatt gäller samma erbjudande, och priset är det lägsta bland de erbjudanden som klarar dem. På Partnerdetalj för en butik eller tjänst räknas bara dess egna erbjudanden.
- **Filter-pillens märke** räknar alla valda filter, även valda snabbval.
- **Idékort:** maxpris och material blir valda filter; kategori, typ, stil och nyheter är listans urval (det finns inget sådant filter i sheeten).
- **Skor** har EU-storlekar (36–45) i dummydatan; de visas efter XS–XL.

### Fas och data
Designen hör till Fas 0. Dummydatan bär i dag pris, ny/begagnat, varumärke, butik, kategori, stil och hållbarhet. Storlek, färg, material, kön, lager och nedsatt kräver attribut som kommer med varianter och erbjudanden i Fas 0.5 (Nedsatt kräver ordinarie pris på erbjudandet). **Beslut (Daniel, 2026-12-01):** dummyattribut läggs in i Fas 0 (storlek, färg, material, kön, lager och ordinarie pris för nedsatt), märkta `// DUMMYDATA`, så att alla filter syns i demot. De ersätts av riktig data i Fas 0.5.

---

## 11. Delade önskelistor — 🟡 Appen byggd (brief 137, 2026-12-18); webbsidan (11e) och länken genom installation (11c.1, 11c.6) kvar
Beslut i `spec-forslag.md` K, data i `fas05-datamodell.md` (Delade önskelistor). Fyra delar: dela, ta emot, reservera och webbsidan, plus detaljer per rad (ägaren kallar dem Detaljer, mottagaren ser dem som Önskemål).

### 11a. Dela (ägaren) — ✅ brief 137
**Nås från:** önskelistans ⋯ › Dela, raden i Sparat (⋯ eller långt tryck) › Dela, och en rund ikonknapp med `share` i toppraden till vänster om ⋯, i samma storlek och stil som tillbaka och ⋯ (ändrat 2026-12-18 efter test; först pillen Dela i heron). Hitta fler ligger kvar i heron. För önskelistor ersätter detta platshållaren. För samlingar är Dela fortfarande en platshållare.
1. **Första gången:** sheet "Dela önskelista" med texten "Alla med länken kan se listan. De som har Kroona kan reservera det de tänker köpa. Du ser inte vad som reserveras, så överraskningen finns kvar." Knappen **Dela länk** (primary) öppnar systemets delning, och textlänken **Kopiera länk** visar snackbaren "Länken till **<lista>** är kopierad".
2. **Hantera delning** (samma sheet när listan har en länk): rubrik "Delad med N" (eller "Ingen har öppnat länken än"), mottagarna som rader (avatar 40, namn, ⋯ › Ta bort, utan notis till mottagaren; tryck på raden öppnar personens profil om den är publik, annars går raden inte att trycka på, 2026-12-21), Dela länk, Kopiera länk, **Skapa ny länk** (bekräftelse: "Den gamla länken slutar fungera. De som redan har listan behåller den.") och **Sluta dela** (destruktiv, bekräftelse: "Ingen kommer åt listan längre, och länken slutar fungera.").
3. Raden i Sparat: "Önskelista · N produkter · Delad". Heroraden: "Önskelista av dig · delad med N", eller "Önskelista av dig · delad" när listan har en länk men inga mottagare (siffran visas från 1, 2026-12-21).
4. **Ägaren ser aldrig något som beror på reservationer:** inga märken, ingen varning när hon tar bort en produkt, samma lista som före delningen.
5. Mottagarna ser visningsnamnet (brief 134). Önskelistor kräver redan konto (brief 91).
6. **Saknar storlek** (2026-12-21, båda vyerna): finns det produkter med flera storlekar men ingen vald visas raden "N produkter saknar storlek · Lägg till" (`label`, `textSecondary`, "Lägg till" som understruken textlänk) ovanför Dela länk. Lägg till stänger sheeten; inget filter och ingen markering. Ingen rad när allt är ifyllt. Produkter som inte säljs längre räknas inte.

### 11b. Detaljer per rad (ägaren) — ✅ brief 137 (hette Önskemål till 2026-12-21)
1. På den egna önskelistan: långt tryck eller ⋯ på produkten › **Lägg till detaljer** (inget ifyllt) eller **Ändra detaljer** öppnar sheeten **Detaljer** med **Storlek** (pillar ur produktens varianter, bara när det finns fler än en, "Valfri" förvald), **Antal** (stegare 1–10) och **Kommentar** (fält, högst 140 tecken, platshållaren "T.ex. helst den mörka"; hette Anteckning före 2026-12-21). Knappen Spara. Överst hjälptexten "Ange storlek, antal eller en kommentar, så blir det rätt. Alla du delar listan med ser det." (`body`, `textSecondary`), rubrikerna i `label` (`textPrimary`), `spacing.xl` mellan grupperna och `spacing.sm` mellan rubrik och kontroll. Produktnamnet visas inte längre i sheeten.
2. Kortet visar detaljerna under priset: "M · 2 st · helst den mörka". Tomma värden visas inte. **För ägaren är det en och samma tryckbara rad** (2026-12-21, masonry och en kolumn), som öppnar sheeten: "Välj storlek" (understruken) när produkten har flera storlekar och ingen är vald, annars "Lägg till detaljer" utan detaljer, och med detaljer raden själv. Produkter som inte säljs längre visar bara detaljerna. Mottagaren ser raden utan tryck.
2b. **Produktdetalj öppnad från den egna önskelistan** (2026-12-21): samma ram som mottagarens (11d.6) med listans namn, "Dina detaljer" och de märkta raderna, och knappen **Ändra detaljer** (secondary compact); utan detaljer bara **Lägg till detaljer**. Ingen reservationsdata.
3. Snackbaren när man sparar i en önskelista är oförändrad ("Sparad i **<lista>** · Ändra", brief 127).
4. Ingen inställning för färg: en annan färg är en annan produkt (Finns även i).

### 11c. Ta emot — ✅ brief 137; 11c.1 och 11c.6 ✅ för iOS i brief 140 (Android kvar: App Links och Play Install Referrer)
1. Länken (`kroona.com/o/<token>`, förslag i K) öppnar appen om den finns (universal link / App Link), annars webbsidan (11e). ✅ iOS (brief 140): bara `/o/` öppnar appen. Öppnas länken när appen är stängd ligger Hem under listan (Tillbaka och dra för att stänga går till Hem). En ny länk medan en lista är öppen visar den nya listan; samma länk två gånger lägger inte två skärmar på varandra. Android (App Links, `assetlinks.json`) kvar.
2. **Inloggad mottagare:** läggs till direkt och landar i listan (11d). Snackbar: "**<lista>** finns nu under Delat med mig · Visa".
3. **Gäst:** listan i läsläge som på webben, med raden "Logga in för att reservera" som öppnar inloggningsarket. Efter inloggningen läggs listan till och man landar i den, inte på Hem.
4. **Ägaren** som öppnar sin egen länk ser sin egen önskelista, som vanligt.
5. **Ogiltig länk:** "Länken fungerar inte längre" och "Be den som delade listan om en ny." Inget namn visas.
6. **Efter installation:** appen läser den sparade länken vid första start (K9) och fortsätter som i 2–3. ✅ iOS (brief 140): en gång per installation, när sessionen är klar och startbilden borta, och bara om appen inte öppnades med en länk och ingen länk väntar från en påbörjad inloggning. Urklipp läses bara om det innehåller en adress (iOS frågar då om lov); bara en giltig länk till en önskelista öppnas, annars händer ingenting. Nekar användaren visas inget fel. Android (Play Install Referrer) kvar.
7. **Sparat › Delat med mig** (egen flik sedan 2026-12-21, först underrubrik i Mina listor › Önskelistor): fliken mellan Mina listor och Följer, bara när användaren har minst en delad lista. Rad: mosaik, listans namn, "Från <namn> · N produkter"; rad- och kortvy som Mina listor. Önskelistor i Mina listor visar bara egna listor. Lämnar man den sista delade listan medan fliken visas byts den till Mina listor. "Visa" i snackbaren efter att man gått med öppnar fliken.
8. Mottagarens ⋯ på raden och i listan: **Dela** (samma länk via systemets delning) och **Lämna listan** (bekräftelse: "Dina reservationer tas bort.").
9. **Fortsätt där du var på Hem** (2026-12-21): en delad önskelista räknas som använd när man går med och varje gång den öppnas (tiden sparas lokalt som för senast öppnade egna samling) och sorteras in bland dialoger, sökningar och samlingar efter senast använd, högst 4 kort. Kortet: liggande `EditorialCard` 240 × 160 med listans mosaik, `gift`, titeln listans namn, statusraden "Önskelista · Från <namn>" och "N produkter"; tryck öppnar listan. Kortet visas bara om listan finns i Delat med mig: lämnad, borttagen som mottagare eller avslutad delning ger inget kort. En egen önskelista visas med `gift` och statusraden "Önskelista" (en samling: "Senast öppnad" med `folder`).

### 11d. Reservera (mottagare med konto) — ✅ brief 137
1. **Delad önskelista:** Samlingsdetalj med heroraden "Önskelista av <namn>" (gåva, tryckbar till profilen om den är publik), utan Följ. Under heron, en gång: "Det du reserverar syns för andra som listan är delad med, men inte för <förnamn>."
2. **Masonry som alla samlingar** (2 kolumner; ändrat 2026-12-21, först en kolumn som standard). Vyväljaren finns kvar och användarens val under sessionen gäller. Reservera syns även i masonry, vilket avviker med flit från B4 (inga synliga CTA:er i gridar). Gästens läsläge följer samma vyval.
3. **Läge per produkt**, under önskemålen:
   - **Ledig:** knappen **Reservera** (secondary, small).
   - **Reserverad av dig:** bock, "Reserverad av dig" och textknappen **Ångra**.
   - **Reserverad:** "Reserverad", ingen knapp (på kortet som overlay på bilden, se nedan).
   - **Antal över 1:** "1 av 3 reserverade", och knappen finns kvar tills alla är tagna. Den egna andelen visas som "Du har reserverat 2".
   - **På kortets bild (2026-12-21, ersätter nedtoningen):** helt reserverad av andra: scrim, `gift` och "Reserverad" i mitten. Reserverad av mig: scrim, bock och "Du har reserverat"; Ångra ligger kvar under texten. Delvis reserverad (antal över 1): etiketten "1 av 3 reserverade" nere till vänster, utan scrim. Under texten finns då bara knapparna Reservera och Ångra. Kortet går fortfarande att trycka på. Produktdetalj visar läget som text som förut.
4. **Reservera:** sheet "Reservera <produkt>?" med önskemålen (sedan 2026-12-21 under rubriken "Önskemål", en märkt rad per värde: "Storlek: 38", "Antal: 2", "Kommentar: helst den mörka"; tomma värden och antal 1 visas inte, utan önskemål ingen rubrik), stegaren **Du reserverar** (bara när fler än en är lediga; hette Antal till 2026-12-21) och texten "De andra som listan är delad med ser att den är reserverad. <Förnamn> ser det inte." Knappen **Reservera**. Snackbar: "Du har reserverat **<produkt>**".
5. **Någon hann före:** "Någon hann före. Den är redan reserverad." Listan uppdateras.
6. **Produktdetalj** öppnad från en delad lista: en ram direkt under produktinformationen och ovanför Hållbarhet (flyttad 2026-12-21, först ovanför "Köp hos"), med kant 1 px i `pressed` (2026-12-21, först hårlinje i `border`), ingen bakgrund, `radius.card` och padding 16 som butikskorten. Innehåll: listans namn, önskemålen som märkta rader och läget med knappen. Köp går som vanligt via erbjudandena.
7. **Filter och sortering** som i egna listor, plus snabbvalet **Ledig** först i filterraden.
8. **Notiser** till den som reserverat: "<Namn> tog bort <produkt> från sin önskelista. Din reservation är borttagen." · "<Namn> ändrade storlek på <produkt> till L." · "<Namn> ändrade antalet på <produkt>. N av dina reservationer togs bort." · "<Namn> tog bort önskelistan <lista>."

**Avvikelser i bygget (brief 137):**
- Länken i appen är `kroona://o/<token>` (i Expo Go `exp://…/--/o/<token>`, som Expo Go kräver); `https://kroona.com/o/<token>` är det som delas, och den öppnar appen med universal links (brief 140, iOS). Webbsidan är brief 139.
- Kortet visar inte "1 st"; antal visas från 2.
- Ingen snackbar när önskemål sparas.
- Ta bort mottagare utan bekräftelse, med snackbaren "<namn> togs bort från <lista>". Snackbarer efter Skapa ny länk och Sluta dela.
- Snabbvalet Ledig står direkt efter Filter-knappen, först bland snabbvalen.
- Raden om vem som ser reservationer visas första gången listan öppnas på telefonen (lagras lokalt per lista).
- Lämna listan ger snackbaren "Du har lämnat <lista>".

### 11e. Webbsidan (utan app eller konto)
**Adress:** `kroona.com/o/<token>` (förslag, K). `noindex`, inga cookies, ingen statistik utöver klickloggen.
1. Sidhuvud: Kroona-logotyp och knappen **Hämta appen**.
2. Rubrik "<Förnamn>s önskelista" (genitiv utan extra s efter s: "Lars önskelista"), listans namn och "N produkter".
3. Fast rad överst: "Kolla i appen om någon redan har reserverat, så köper ni inte samma sak." Knappen **Öppna i appen**.
4. Produkter i en kolumn (mobil) eller ett rutnät (dator): bild, märke, namn, önskemål, och **Köp hos <butik> · <pris>** via Kroonas redirect (`go` via GET). Inga reservationer och inga mottagare.
5. **Första köplänken under ett besök** öppnar en sheet: "Någon kan redan ha köpt den här", med **Kolla i appen** (primary) och **Fortsätt till butiken**. Den visas en gång per besök.
6. **Hämta appen:** på iOS kopieras länken till urklipp och App Store öppnas. På Android öppnas Google Play med token som referrer. Under knappen: "Öppna länken igen efter installationen om listan inte visas."
7. **Säljs inte längre:** som i appen (brief 111), utan köplänk.
8. **Ogiltig länk:** "Den här önskelistan finns inte längre" och knappen Hämta appen.
9. Sidfot: en rad om Kroona och länk till kroona.com.
10. **Varför appen** (2026-12-21, sajtens brief 08, bara när appen finns i butikerna, `appLive`):
   - **Rutan överst** ersätter raden i punkt 3: rubriken "I appen ser du" och tre punkter: "Vad som redan är reserverat, så att ni inte köper samma sak", "Alla butiker som säljer produkterna, och deras priser" och "Om produkten finns begagnad". Knapparna **Hämta appen** och **Öppna i appen**. Diskret yta, ingen accentfärg; på mobil under rubriken, före produkterna.
   - **Raden per produkt**, under köpknappen (dämpad, mindre): "Finns hos 4 butiker · även begagnad · **Se i appen**" (2+ butiker och begagnat), "Finns hos 4 butiker · **Se i appen**" (2+ butiker) eller "Finns även begagnad · **Se i appen**" (1 butik och begagnat). Annars, och när produkten inte säljs längre, ingen rad. Se i appen gör som Öppna i appen.
   - Inga fler butiksnamn eller priser än köpknappens. Data: `store_count` och `has_used` i `shared_wishlist` (`fas05-datamodell.md` › Delade önskelistor).

### Följder
- **B4:** delade listor har synliga Reservera-knappar (11d.2).
- **Kräver:** riktiga notiser i appen (i dag dummy), universal links och App Links på kroona.com, och en spärr mot många anrop på `go` via GET (fynd brief 103), eftersom länkarna blir publika.
- **Komponenter** (läge per produkt, sheeten Önskemål, sheeten Dela) förs in i `designsystem.md` när de byggs.

---

## Konsekvenser för andra dokument
- **produkt.md, plan.md, ia-karta.md** uppdaterade 2026-11-26.
- **designsystem.md** — komponenterna för avsnitten ovan.
- **Spec** — avvikelserna samlas i `spec-forslag.md` (till Spec v1.20).
