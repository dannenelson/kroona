# Kroona — Designsystem (levande dokument)

*Startat aug 2026. Fylls på över flera sessioner i takt med att vi resonerar och bestämmer. Markerade som ✅ Bestämt / 🟡 Öppen fråga / 💡 Idé, ej beslutat.*

---

## 1. Korttaxonomi

Grundregel, gäller alla korttyper: **en rad = alltid samma kortform.** Variation kommer från innehållets rikedom, aldrig från att blanda storlekar/former inom en rad. Alla kort har rundade hörn (Pinterest-mönstret).

**Visningskontext:** varje korttyp visas tillsammans med andra kort av samma typ — antingen horisontellt (scroll-rad) eller vertikalt (grid, masonry där relevant). **Undantag: ClusterCard visas alltid ensam**, aldrig i rad/grid med andra ClusterCard — egen sektion. Pinterest väver in motsvarande kort i sina grids, vilket kan bli aktuellt för Kroona senare, men primärt är det en egen sektion på Hem tills vidare.

*Namnkonvention: engelska, `Card`-suffix genomgående, matchar befintlig kodstil. Namnen nedan är bekräftade av dig (aug 2026) med ett undantag noterat inline.*

### ProfileCard — ✅ Form bestämd
Användare, företag/butik eller varumärke som en identitet. **Alltid cirkel.** Länkar alltid till en profilsida. Egen rad, blandas aldrig med andra kortformer.

### ProductCard — ✅ Tre storlekar bestämda, "bara bilden rundas"-mönster tillämpat
- **Small** — bara bild, 3-kolumnsgrid
- **Medium** — bild + metadata under, 2-kolumnsgrid
- **Large** — bild + metadata under, 1-kolumnsgrid

Samma mönster som CollectionCard/PartnerCard/LinkCard Vertical: bara bildcontainern har `Radius.card` + kant, text under ligger utan bakgrund/rundning, flush med bildbredden. I **grid** (Följer/Sparat): masonry, bildhöjd styr korthöjd (medvetet, Pinterest-mönster; Följer se §21). I **horisontell rad** (`RecommendedProductsRow`): `fixedHeight`-prop tvingar samma höjd på alla kort — masonry hör bara hemma i grid-kontext, inte i en scroll-rad.

### CollectionCard — ✅ Form bestämd, namn bekräftat aug 2026, implementerad
Board-stil: 1 stor bild + 2 mindre i 2-kolumnsuppdelning. **Bara bild-containern är rundad — metadata under ligger utan bakgrund, ingen rundad yttre kortram.** Litet cirkulärt profilfoto på kuratorn överlagt bilden. Metadata under (antal objekt, ålder/senast uppdaterad). Används i `PopularCollectionsRow` (dummy-data, Fas 0-platshållare tills riktiga användarsamlingar finns).

**Namnkrocken är löst:** den gamla `CollectionCard.tsx` (varumärke/stil-korten) är omdöpt till `PartnerCard.tsx`. `CollectionCard` är nu byggd med sin nya betydelse.

### PartnerCard (tidigare "Samling — företag") — ✅ Form bestämd, implementerad
Rektangulär, liggande. Text/logotyp på kortet. Automatiskt populerad. Täcker både varumärken och återförsäljare. Används i `CollectionsRow` ("Du följer").

### DiscoveryCard — ✅ Alla tre varianter implementerade
- **Simple** — liggande eller stående, rektangulär, text/info på kortet. **Aldrig ensam** — raden kräver minst 3 kort för att visas alls, annars göms hela raden (`DiscoverBrandsRow`s mönster).
- **Mosaic** (`DiscoveryMosaicCard.tsx`) — **alltid ensam**, egen sektion, "Inspiration just nu". Äkta 3-kolumners masonry: varje kolumn = 2 staplade bilder, brytpunkten mellan bilderna skiljer sig per kolumn (t.ex. 55/45, 35/65, 65/35) — INTE ett radjusterat 3×2-rutnät. Egen tajt radie-token (`Radius.tile: 10`, se avsnitt 3) eftersom `Radius.card` (20) ger optisk för-bred gutter-känsla på små ytor.
- **Preview** (`DiscoveryPreviewCard.tsx`) — SectionHeader (preheader ELLER subheader, anroparens val) + pil (→, inte sökikon). Enradig rad med 4 jämnbreda bilder, tajt gutter (`gap:1`, samma "hopsvetsad"-konvention som CollectionCard/MixCards interna bildgrid — inte `Spacing.gutter`), bildhöjd 160 (appens standardhöjd för multibildsblock).

### EditorialCard (tidigare "Samling — kroona") — ✅ Bekräftad, layoutdetalj tillagd
- **Medium** — liggande rektangulär, ca 40% av skärmbredden
- **Large** — liggande, stor (byggd som "Utvalt"-raden)
Kan visas ensam ELLER flera i rad. **Vid flera i rad: korten görs smalare (ej fullbredd) så en skymt av nästa kort syns** — hintar att det finns fler att scrolla till. `HeroRow` är byggd fullbredd idag, behöver breddjusteras för att stödja detta.

### LinkCard (tidigare "Länk") — ✅ Form bestämd, tredje layoutvariant tillagd
För att länka till senaste chattar (Hitta) eller in till specifika kategorier. Tre layoutvarianter:
- **Horizontal** — liten tumnagel vänster, text vertikalt centrerad höger (Spotify-mönster, högst upp)
- **Vertical** — tumnagel centrerad överst, text/metadata under
- **Grid** — två kolumner, flera rader (Spotifys "Fortsätt"-mönster)
- **List** (tillagd aug 2026) — Horizontal-varianten staplad i en enda kolumn

### ClusterCard — ✅ Implementerad, avgränsad mot DiscoveryCard Mosaic
3 överlappande bokstavsavatarer (guld/sustainGreen/sustainAmber-bakgrund, mörk text — inte fotobaserade cirklar, dummy-nivån matchar CollectionCards kuratoravatar) på färgad platta, titel + relaterad-lista under. Visas alltid ensam, egen sektion. **Byggd men INTE monterad på Hem än** — finns bara i `CardShowcase.tsx`.

### ProfileCard — ✅ Implementerad
76×76 cirkel, initial i mitten, namn under. Används i `DiscoverBrandsRow` ("Fler varumärken i din stil"). Med `partnerId` öppnar den Partnerdetalj (brief 29), med `personId` profilvyn (brief 37) och har då kontextmenyn Följ/Sluta följa · Öppna. **Avatar** (`components/Avatar.tsx`, brief 37): rund initial-avatar i `surfaceRaised`, delad av listrader (48) och profilvyn (96, `profileAvatar`).

### AskBar — ✅ Implementerad, ej i taxonomin ursprungligen
"Fråga Kroona"-textfält, ingen SectionHeader ovanför (medvetet diskret). Riktig navigation: skickar frågan till Hitta som en ny konversation (inte fejkad). Sitter direkt under text-flikarna (TextTabs) på Hem.

### ContinueDialogRow — ✅ Implementerad (använder LinkCard Horizontal)
"Fortsätt din dialog". Dummy-data idag — kräver riktig chatthistorik för äkta villkorad synlighet (dölj om ingen aktiv dialog finns). Se roadmap avsnitt 7/12.

### RecommendedProductsRow — ✅ Implementerad (använder ProductCard)
"Kanske intressant för dig". Enskilda produkter (inte MixRows grupperade mixar — medvetet byte, starkare shoppingmekanik). Samma delade signallogik som MixRow (`lib/personalizationSignals.ts`), `fixedHeight`-prop håller alla kort i raden samma höjd (masonry hör bara hemma i grid-kontext, se ProductCard nedan).

---

## 2. Spacing-skala — ✅ Implementerad (värden justerade under bygget, se nedan)

`constants/spacing.ts`. Slutgiltiga värden skiljer sig något från första förslaget — testade visuellt, inte antagna:

| Roll | Värde | Not |
|---|---|---|
| Skärmmarginal (`Spacing.screenMargin`) | **16** | Nedjusterat från ursprungliga 20 |
| Kort-mellanrum i rader (`Spacing.gutter`) | **8** | Nedjusterat från ursprungliga 14 (INTE 16 som tidigare föreslaget här — 8 höll bättre i Expo Go) |
| Sektionsavstånd | 32 | Oförändrat |
| Rubrik→innehåll | 12 | Oförändrat, bakat in i `SectionTitle`/`SectionHeader` |
| Etikett→text | 4 | Oförändrat |

**Kända buggar — alla fixade:**
- ✅ Tab bar-utrymme: `CustomTabBar` exporterar nu en beräknad `TAB_BAR_HEIGHT`, används av index.tsx/ProductGrid/find.tsx istället för tre separata gissningar.
- ✅ `saved.tsx` tomt-state: `paddingHorizontal: 40` → `Spacing.screenMargin`.
- ✅ HeroRow post-titel: `marginBottom: 6` → `4`.

## 3. Border-radius — ✅ Implementerad, två tokens

`constants/spacing.ts`. Två radier, inte en — ett litet kort med samma radie som ett stort kort ger optiskt för bred gutter-känsla (upptäckt via DiscoveryMosaicCard-korrigeringen):

- **`Radius.card: 20`** — stora kort (CollectionCard, PartnerCard, MixCard, HeroRow, ProductCard-bilder m.fl.)
- **`Radius.tile: 10`** — små bild-plattor i täta flerbildsgrid (DiscoveryMosaicCard)

🟡 **Kvarstående öppen fråga:** cirkel-knappar (följ/spara) föreslogs bytas till `borderRadius: 999` (robust "alltid cirkel") — inte bekräftat genomfört.

## 4. Färgtokens

Etablerade: `Colors.background` (#0F0F0E), `Colors.textPrimary`, `Colors.textSecondary`, guld-accent (#B8965A).

**Kända läckor** (hex/rgba skrivna för hand istället för tokenreferens): gradient-overlayer i CollectionCard/HeroRow, halvtransparenta knapp-bakgrunder i CollectionCard/ProductCard, tab bar-gradienten. Alla refererar egentligen `Colors.background` i olika alfa-nivåer utan delad "translucent"-hjälpare.

**Öppen fråga:** `#ccc8c0` (ProductCard-pris) saknar motsvarighet i `Colors` — ny token eller konsolidera till `textSecondary`?

## 5. Typografi — ✅ Bestämt

**Google Sans Flex — enda typsnittet i hela appen** (aug 2026, ersatte Cormorant Garamond + DM Sans). Vikter: 400 Regular, 500 Medium, 700 Bold. Variabelt typsnitt, men RN-implementationen använder statiska viktinstanser, inte runtime-axlar.

---

## 6. SectionHeader (delad komponent) — ✅ Bestämt aug 2026

Generalisering av `SectionTitle`. Ligger alltid UTANFÖR kort-wrappern, aldrig inuti. Rad, allt vertikalt centrerat.

- **Rubrik** — alltid närvarande, samma stil överallt
- **Preheader** (valbar, ovanför rubriken) ELLER **Subheader** (valbar, under rubriken) — **aldrig båda samtidigt**
- **Ledande ikon** (valbar, brief 73): `leadingIcon` (ikonnamn) ritar en dekorativ ikon `iconSize.md` 20, `textPrimary`, framför rubriktexten med 6 px emellan (`sectionTitleIcon.gap`), centrerad mot rubrikens första rad (rutan = radhöjden 24). Rubriker med ikon har 8 (`sectionTitleIcon.marginBottom` = `spacing.sm`) till innehållet under i stället för 12 (`spacing.md`); övriga rubriker har kvar 12. Dold för skärmläsare. Antalet (" · N") står kvar efter texten. Används bara på Produktdetalj (Hållbarhet `leaf`, Finns begagnad hos `recycle`, Köp hos `shopping-bag`, Liknande `images`) och Partnerdetalj (Om … `info`, Hållbarhet `leaf`, Finns `map-pin`, Samlingar `folders`, Produkter `product`); övriga rubriker är oförändrade.
- **Icon** (valbar, höger, länkar vidare) ELLER **CTA-länk** ("Visa fler", höger, länkar vidare) — **aldrig båda samtidigt**
- **"Visa fler ›" är standard** (brief 53): `cta={{ onPress }}` ritar "Visa fler" 13/18 `textSecondary` + chevron 14 (linje 2,2). Stora chevroner i hyllrubriker används inte. Länken visas **bara när hyllan har en destination**. Sedan brief 54: Idéer för dig → Idéer, Kategorier → Alla kategorier, Områden och stilar (Hitta) och Områden (Hem) → Alla områden.

Ersätter `DiscoveryPreviewCard`s egenbyggda rubrikrad (byggdes fristående innan `SectionTitle` hade ikon-stöd) — konsolideras till samma komponent.

## 7. Filtrering och TextTabs — ✅ Uppdaterat 2026-12-01

- **Produktlistor filtreras med filterraden och Filter-sheeten** (§26): Kategorivy, Sökresultat, Områdesdetalj, Samlingsdetalj och Partnerdetalj. Se `wireframes.md` §10.
- **TextTabs** (`components/TextTabs.tsx`, 44 hög, understrykning, Pinterest-mönstret) **filtrerar inte**. De växlar mellan två eller flera listvyer av olika slag på samma skärm, t.ex. Sparat: Mina listor | Följer (brief 85). Ej vald `textSecondary`, vald `textPrimary` + understrykning. Samlingsdetaljens flikar (Alla, kategorier, stilar, Nytt) ersätts av filterraden.
- **Pill / FilterPills** (`components/Pill.tsx`, storlek `filter` 36): vald är inverterad (textfärg som yta, bakgrundsfärg som text). Används i filterraden och överst på Hem och Följer, som är oförändrade.

*Ersätter 2026-11-18 (brief 04): "Filtrering = TextTabs, FilterPills borttagen". Det stämde inte längre med koden (Hem, Följer och Kategorivy använder FilterPills).*

## 8. TopBar — delad navigationskomponent (tillagt aug 2026)

Alla detaljvyer (Produktdetalj, CollectionCard-/PartnerCard-/ProfileCard-detalj) och Hitta delar samma toppradsmönster. Byggs som EN delad container med fast struktur, varierande innehåll.

**Fast struktur (styrs globalt):**
- Höjd, padding, ikon-knappstorlek — samma överallt, glasbehandling enligt avsnitt 9
- **Vänster slot:** alltid navigation — tillbaka-pil (detaljvyer) eller meny/tillbaka (tab-rötter). Aldrig kontext-CTA:er.
- **Höger slot:** alltid kontext-specifika åtgärder, 0–2 ikoner. Innehållet varierar per skärm men positionen och stilen gör det inte.

**Exempel på höger-slot-innehåll per skärm:**
- Produktdetalj: Spara (bokmärke, brief 41): tryck = snabbspar, långt tryck = kortet "Spara i …". Menyn vid långt tryck på kort: Spara/Sparad · Spara i … · Följ <märke> / Sluta följa <märke> · Dela · Visa liknande; korten har ingen egen knapp.
- Hitta: Arkiv + Ny chatt
- Sparat (tab-rot, inget tillbaka-behov): Ny samling
- CollectionCard-/PartnerCard-/ProfileCard-detalj: Följ/Avfölj (följda) ELLER Dela/redigera (egna samlingar, se wireframes.md avsnitt 2)

**Viktigt undantag att inte upprepa:** en tidig Claude Design-leverans kopierade Följ-knapp + pil-uppåt-ikon till Hem:s hero-yta av misstag — Hem är en tab-rot, inte något man "följer". Följ-knappen hör bara hemma i TopBar på detaljvyer. Se avsnitt 10 (Hem-hero) för vad som faktiskt ska stå där istället.

**Tillbaka-knappen är alltid kontextuell** — returnerar till skärmen man kom från (t.ex. tillbaka från Produktdetalj till Hitta-chatten med bevarad konversation, inte till en fast tab-destination). Kräver att detaljvyer känner till sin ursprungsskärm (navigation-stack), inte en hårdkodad "tillbaka till Hem"-länk.

## 9. Glassystem — chrome ovanpå foto (tillagt aug 2026, framtaget i Claude Design)

> **Värdena nedan är ersatta** av `design.md` §0/§3 (Apple-ren, 2026-11-18). Avsnittet står kvar som historik för principerna (en kant, två kontexter, WCAG-undantaget).

Gäller alla ikon-knappar och pills som sitter direkt på fotografi eller på temats bas-yta (TopBar-innehåll, pillar). Iterativt framtaget — värdena nedan är senast bekräftade, men **alfa-värdet för glasets bakgrundsfyllning är fortfarande inte helt låst** (senast diskuterat runt 0,20–0,30).

**Grundregel:** mörkt tema → mörkt glas. Ljust tema → ljust glas. INTE ett fast glas oavsett tema (testat och förkastat under iterationen).

| Egenskap | Värde |
|---|---|
| Blur-radie | 8–12px (sänkt från ursprungliga 20–24px — för hög blur dolde konturerna helt, såg ut som en solid platta) |
| Saturate | 180% |
| Kant | EN linje — antingen `border` ELLER `inset`, ALDRIG båda staplade (dubbel kant var en bugg i ett mellansteg). Låg opacitet. |
| Innehållsfärg, mörkt tema | Vit |
| Innehållsfärg, ljust tema | Mörk (`#14181D` i senaste körningen) |

**Testat i två kontexter, båda måste hålla:** (1) ovanpå en bakgrundsbild, (2) ovanpå en vanlig yta utan bild — inte alla vyer har foto i toppen.

**Medvetet WCAG-undantag, bara för hero-rubriker (inte interaktiva element):** text som ligger direkt på ett foto (t.ex. en kampanjrubrik) kräver en gradient-scrim (mjuk, lång utfasning — inte en hård kant, något högre opacitet precis vid textens nederkant). Den behöver INTE garantera AA-kontrast i alla tänkbara bakgrundsbilder, eftersom hero-rubriker är sekundär information. Interaktiva element (knappar, pillar, priser) måste däremot alltid hålla kontrastkrav — blanda inte ihop de två.

## 10. Hem — hero-hälsning (tillagt aug 2026)

**Uppdaterat 2026-11-23 (brief 46), ersätter foto-heron nedan:** Hem-toppen är `components/Header.tsx`: toppraden (avatar **40** med initialer i `headline`, träffyta 44 (brief 51), centrerad Kroona-logotyp **12 px hög** utan ™ (18 i brief 46, sänkt i brief 49), notisikon), 24 luft, sedan en **hälsning som varierar** efter tid på dygnet (fem tidsintervall med tre rader var i `lib/greetings.ts`, t.ex. "Morgon, Daniel", "Dags för en paus, Daniel?"; en slumpad rad per appstart, samma hela sessionen) i `greeting` 28/32 (500 sedan brief 122), en rad i full storlek (vid oväntat långt namn högst två rader, aldrig krympt). Notisikonen har prick vid olästa (brief 64). Namn och initialer från `DUMMY_USER` (`data/user.ts`). Under den AskBar ("Vad är du intresserad av idag?") och sedan filterpillar (`FilterPills`), som hör till innehållet under: fält → pillar `spacing.xxl` 32, pillar → första hyllans rubrik `spacing.xl` 24 (ordning brief 63, avstånd uppföljning). Ingen foto-bakgrund. Se `design.md` §8k.

*Tidigare (aug 2026):* Kort, kompakt hero överst på Hem (INTE en fullskärms-hero) — foto-bakgrund + glassystem (avsnitt 9) på meny/sök-ikonerna. Inget kampanjbudskap, ingen Följ-knapp, ingen pil-uppåt (se avsnitt 8 för varför de INTE hör hemma här). Innehåll: personlig hälsning baserad på tid på dygnet — "Godmorgon [Namn]!" / "God eftermiddag [Namn]!" / "God kväll [Namn]!". Kopplar till Igenkänning-lagret i Kroona_Sammanstallning avsnitt 6.

## 11. Kortinnehåll — pris- och betygsformat (tillagt aug 2026)

**Pris:** `1 490 kr` — valutan direkt efter siffran, samma rad, mindre textstorlek än priset. Gäller överallt pris visas, inklusive minitumnaglar (dessa saknade tidigare "kr" helt).

**Betyg på ProductCard:** både kundbetyg och hållbarhetsbetyg visas med samma mönster — **ikon FÖRE värdet**, inte efter:
- Kundbetyg: `★ 4,8 (312)`
- Hållbarhetsbetyg: löv-ikon + värde, t.ex. `🍃 4,2`

**Produktkortets textblock (brief 62, 68):** **en komponent**, `components/ProductCardText.tsx`, används av alla produktkort (via `ProductCard`): Hem-hyllor, Följer (masonry och en kolumn), Sökresultat, dialogens produkthylla, kategori, område, samling, Sparade produkter, partnersidan och Liknande. Enda skillnaden mellan platserna är `showSave` (spara-knappen); avstånd och typografi är desamma.

**Priset på kortet (brief 131):** "Från" före priset bara när de aktiva erbjudandena (nya, begagnade och storlekar) har olika priser och kortets pris är det lägsta (`priceIsFrom`, regeln i `isFromPrice` i `lib/cardProduct.ts` och `private.price_is_from` i databasen). Begagnat pris vid filter: "Begagnat från X kr". Ordinarie pris är en egen text med `spacing.sm` mellan, aldrig mellanslag i den överstrukna texten.
- **Gemensam stil, storleksvariant:** stilen (vikt, färg) är densamma på alla kort: märke `label`, namn 400 `textPrimary`, pris 600 (`typography.price`, brief 122: data att skanna, inte en rubrik), "kr" mindre i prisets vikt. Storleken är en variant (`size` M/L i `ProductCardText`, `TEXT_SIZES`) som bara byter storlek och radhöjd: **M** (små kort) namn 15/19 (`productName`), pris 15/22 (`body`-storleken), "kr" 10 (`micro`); **L** (stora kort, en-kolumn i Följer) namn 17/21 (`productNameLarge`), pris 17/22 (`headline`-storleken), "kr" 12 (`caption`). Namnens radhöjd är tätare än `body` (brief 122). Inga separata stiluppsättningar.
- **Spara på namnraden** (bara med `showSave`, en-kolumn i Följer): märket överst, sedan namnet till vänster och den runda spara-knappen (`SaveButton`, glas 44, bara bokmärket) till höger, överjusterade. Samma lösning som Produktdetalj (`components/product/NameWithSave.tsx`): knappens överhöjd hänger ned bredvid priset i stället för att göra namnraden högre; knappens högerkant mot bildens.
- **Avstånd:** märke/namn/pris `productCard.textGap` 2, betygsraden `spacing.xs` 4. Märkesraden är alltid en rad (fast radhöjd). Rader som saknas tar ingen plats.
- **Namnregel:** namnet radbryter före spara-knappen, högst två rader, sedan ellipsis, och går aldrig in under knappen. Utan knapp tar namnet hela bredden.
- Produktdetalj visar betyget direkt under namn och pris (se `design.md` §4).

## 12. Button, Sheet och Snackbar (tillagt 2026-11-20, brief 33)
- **Regel:** knappar är aldrig fullbreddsrader (utom rader i listor). CTA är en pill som följer sitt innehåll, centrerad, minst 56 hög, 17/600. Primär = ljus yta, sekundär = tonad yta. Gäller hela appen framöver.
- **Button** (`components/Button.tsx`): `variant` primary/secondary, `size` cta (≥ 56) / medium (44) / compact (36), `disabled`, valfri `icon`. Tryckrespons som korten.
  - **medium** (brief 91–92): höjd `control.mediumHeight` 44, sidpadding `control.mediumPaddingX` 24, samma titel som cta (`headline` 17/500 sedan brief 120). Används i inloggningsarket ("Skicka kod", "Logga in"), direkt under fältet. Som alla knappar: aldrig full bredd, följer innehållet, centrerad.
  - **Sign in with Apple** (brief 92): systemets `AppleAuthenticationButton` (expo-apple-authentication), `CONTINUE` ("Fortsätt med Apple" på enhetens språk), `BLACK` i ljust tema och `WHITE` i mörkt, `cornerRadius` halva höjden (pill). Aldrig full bredd: fast bredd `control.appleButtonWidth` 240, centrerad, höjd `control.appleButtonHeight` 44 (Apples rekommenderade höjd; höjden styr systemets textstorlek). Texten blir svensk i ett eget bygge via `ios.infoPlist` (`CFBundleDevelopmentRegion` sv, `CFBundleLocalizations` [sv]), inte i Expo Go. Den egna knappen från brief 91 är borttagen; logotypfilerna ligger kvar i `assets/logos/`.
- **Sheet** (`components/Sheet.tsx`): helskärmslager för miniflöden (flera steg med tillbaka), blur + scrim som kontextmenyn. Steg = `{ title, render, swipeToClose? }`. Swipe nedåt stänger (= X); med en `SheetScrollView` i steget bara när listan står på toppen, längre ned skrollar draget listan (brief 79, samma koppling som kort-sheeten, UI-tråden). Kontroller som tar emot drag (RangeSlider) låser gesten med `useSheetDragLock()`.
- **Snackbar** (`components/Snackbar.tsx`): enda bekräftelsekomponenten (ersatte Toast). Text, bild till vänster (miniatyr eller ikon, brief 93) och valfri åtgärd.
- **Snackbar-regel (brief 61, 93):** alltid samma bredd, **ut till innehållsmarginalen** (skärmbredd minus `spacing.screenMargin` på båda sidor; ersätter `snackbar.maxWidth` 350), aldrig smalare efter innehållet. **Minsta höjd** = höjden med miniatyr (40 + 2 × 10 + kant), så att alla meddelanden är lika höga; två rader text får göra den högre. **Bild vid alla meddelanden:** miniatyren som förut när det finns en, annars en ikon för meddelandets sort på samma plats (ruta 40, `radius.tile`, `surfaceRaised`, ikon 20 i `textPrimary`). Sorten är en typ i API:t (`icon: SnackbarIcon`, obligatorisk), så samma sorts meddelande alltid får samma ikon: `saved` bookmark (fylld), `removed` trash, `created` folder-add, `edited` edit, `private` lock, `public` lock-open, `follow`/`unfollow` user-check/user-add (person, samling, område), `followCompany`/`unfollowCompany` company-check/company-add (varumärke, butik; som Följ-knapparna i brief 67), `share` share, `external` link-external, `account` check, `signedIn` log-in, `signedOut` log-out, `deleted` trash, `error` error i `danger`. Produkt- och samlingsnamn i fetstil; långa namn kortas med ellipsis så att resten av meningen alltid syns (namnet som inleder meningen på egen rad, `subject`; namnet sist, `object`). Texter: "**<produkt>** lades till i sparade produkter · Ändra", "**<produkt>** togs bort från sparade produkter", "**<produkt>** lades till i **<samling>** · Visa", "**<samling>** skapades · Visa".
- **Plus/minus-märke (brief 71):** `snackbar.show({ …, thumbUri, badge: 'add' | 'remove' })`. Rund cirkel (`snackbar.badge`: 18 inklusive kant 1,5 i `surface`, ikon 12) i miniatyrens övre högra hörn, halvt utanför. **Statusfärg (brief 130, ersätter den inverterade ytan):** `add` = yta `success`, `remove` = yta `danger`, ikon `plus`/`minus` i vitt (`overlay.onPhoto`) i båda temana. Uttalat undantag från regeln om ingen accentfärg: färgen är status, inte varumärke. Tecknet står kvar, så att färgen inte är enda signalen. Kort pop när snackbaren visas (1 → `popScale` → 1 efter `motion.duration.fast`, som `usePop`); Minska rörelse: ingen pop. Bara när det finns en miniatyr. Används för produkt i samling: lades till i sparade produkter / i <samling> / i N samlingar (`add`), togs bort från sparade produkter / från <samling> i Redigera innehåll (`remove`). Dekor: meningen bär betydelsen för skärmläsare.
- Detaljer och tokens: `design.md` §8h.

## 13. ListRow och vy-växlare (tillagt 2026-11-20, brief 35)
- **ListRow** (`components/ListRow.tsx`): thumb till vänster (bild, mosaik eller avatar), titel 15/500 och undertext `label` med valfri liten ikon (t.ex. lås). Standard 76 hög med 56-thumb, kompakt 64 med 48-thumb (`listRow` i `theme/spacing.ts`). Tryck = `pressed`-yta (rader krymper inte). Valfri zoom från thumben (`boundary`) och kontextmeny vid långt tryck (thumben lyfts).
- **Sparat, Mina listor (brief 85):** Sparade produkter är alltid en rad (thumb 56 med bokmärke) 24 under flikarnas understrykning (`savedList.tabsToSaved`), oberoende av vyväljaren.
- **Sparat, verktygsraden (brief 83):** textsegmentet Samlingar | Önskelistor till vänster med info-knappen intill (brief 129, `ListInfoSheet`: underrubriker `headline`, text `body` `textSecondary`, skrollar i kortet) och vy-växlaren till höger, under Sparade produkter och avdelaren. Flikarnas rubrikrad: `components/TabHeader.tsx`.
- **Vy-växlare** (`components/SegmentedIcons.tsx`): segmentkontroll med ikoner (rader/kort), pill-bakgrund `surface`, aktivt segment `surfaceRaised` i text-färg, övriga mute, 38 × 30 per segment (`segmented`). Byter direkt med selection-haptik.
- **Kontextmeny via hook:** `hooks/useLongPressMenu` delas av PartnerCard, samlingskort och listrader (en implementation).
- **Följ via meny (brief 73):** `hooks/useFollowToggle()` ger `({ followed, name, toggle, thumbUri? })`: växlar och visar snackbaren "Du följer **<namn>**" / "Du följer inte längre **<namn>**". Används av `useBrandFollowItem`, PartnerCard, ProfileCard och Sparat → Följer. Inte av Följ-pillen (`ProfileHero`, område, person), som bekräftas av att den byter text.
- **Mer-knapp på rader:** `ListRow` tar `menuButton` (more-horizontal, bare 44, ikonens kant mot marginalen) som öppnar en **förankrad meny** vid knappen (brief 70). Långt tryck på raden behåller lyftet. Används på egna samlingar i Sparat. Sedan brief 127 även på allt man följer (`components/saved/FollowingList.tsx`): Sluta följa <namn>, Dela.
- **Förankrad meny (`AnchoredMenu`, brief 70):** `useAnchoredMenu().open({ anchor, items })` (ankaret = knappens rect i fönstret, `measureInWindow`). Vanlig kontextmeny intill knappen: samma menyrad (`MenuRow`, ikon till vänster) och yta (`menu`-glas, 250 bred, rader 46) som långtrycksmenyn, men **utan lyft bild och utan blur-bakgrund**. Under knappen om den ryms, annars ovanför; högerställd mot knappen i skärmens högra halva, annars vänsterställd; alltid inom skärmmarginalen och safe area. Tryck utanför stänger, val stänger efter `onPress`. Växer ut från knappens hörn med `motion.menuSpring`; Minska rörelse: tonning. Lager i `app/_layout` ovanför skärmar och sheets. Används av mer-knappen på Produktdetalj och i Sparat.
- **Mer-menyn på Produktdetalj (brief 71):** samma val, ikoner och ordning som produktkortets kontextmeny utom Spara (bokmärket på namnraden): Spara i … (`folder-add`, brief 79, tidigare "Spara i samling"), Följ <märke> / Sluta följa <märke> (`company-add`/`company-check` efter läge, bara när märket har en profil), Dela (`share`, platshållare), Visa liknande (`images` sedan brief 73, öppnar listvyn "Liknande <namn>" sedan brief 131; bara när det finns liknande).
- **Produktkortets kontextmeny (brief 72):** Spara/Sparad · Spara i … (brief 79) · Följ <märke> / Sluta följa <märke> (`useBrandFollowItem(brand)` i `hooks/`, delad med mer-menyn: märkets profilnamn, följ-lagring via `FollowedCollectionsContext` + `getRetailerFollowKey`, null utan profil; följ-snackbaren via `useFollowToggle`, brief 73) · Dela (snackbar "Delning kommer senare" med kortets bild) · Visa liknande (brief 131: `router.push('/similar/[id]', { id })`, listvyn "Liknande <namn>"; valet visas alltid). Menyraden (`MenuRow`) är en rad med ellipsis.
  - **Bokmärket i menyn (brief 128):** text och ikon speglar bara Sparade produkter. Där: ifylld ikon och "Sparad". Annars: ofylld ikon och "Spara", även när produkten ligger i samlingar. Spara-knappen (`SaveButton`, Produktdetalj och en-kolumn-kortet) är som förut ifylld även när produkten bara ligger i en samling.
- **Redigera egna samlingar:** meny Redigera (`edit`, brief 75: Sheet-steget "Redigera samling" med samma namnfält som Skapa samling och raden "Håll samlingen privat" (`PrivateToggleRow`, delad med Skapa), förinställd efter läget; tomt namn eller inget ändrat går inte att spara; önskelistor bara namn), Redigera innehåll (`grid`, Samlingsdetalj i redigeringsläge: rad per produkt med `trash`, Klar), Dela (`share`, platshållare), Ta bort samling (`trash`, systemets dialogruta, destruktiv). Snackbar med fetstilta namn: "**<gammalt>** heter nu **<nytt>**", "**<namn>** är nu privat/publik", "**<produkt>** togs bort från **<samling>**", "**<samling>** togs bort".
- **Menyrader (brief 61):** ikon 20 till vänster, `spacing.sm` till texten. Öppna (navigering, `navigation: true`) behåller `chevron-right` till höger och linjerar texten med de andra raderna.

## 15. Kort-sheet (tillagt 2026-11-23, brief 40)
- `presentation: 'card'` på första steget ger Sheet som **kort** (YouTube/Instagram): luft runt om, radie 28, nästan solid yta över mörk overlay, vänsterställd rubrik, ingen X (stängs med svep, overlay-tryck eller skrollgesten). Valfri `headerAction` på steget = högerställd neutral textlänk på rubrikraden (t.ex. "Ny samling", brief 41). Utan CTA har kortet ändå luft och blur nedtill. **Luft runt kortet** (rättelse 2026-12-18): `sheetCard.inset` (8) på alla sidor, även nedtill. Safe area ligger som padding inne i kortet: CTA:n och listornas nederkant (`useSheetInsets().bottom`) får `max(spacing.lg, safe area − 8 + spacing.sm)` från kortets kant.
- **Snapp-beteende:** två lägen, 2/3 och full höjd, i en kontinuerlig gest på UI-tråden: fingret uppåt växer kortet till full höjd innan listan skrollar; nedåt med listan på toppen krymper kortet, och under 2/3 stängs det vid släpp efter avstånd eller fart (fly-out). Listor i kortet använder `SheetScrollView` (kopplas till kortets gest; i helskärm en vanlig ScrollView).
- Helskärmspresentationen (t.ex. Skapa samling från "+" i Sparat) är oförändrad.
- **Samling och Önskelista (brief 75):** `UserCollection.kind` = `'collection' | 'wishlist'`; lagrad data utan fält blir Samling (`normalize` i `UserCollectionsContext`), önskelistor är alltid `private`. Typvalet i Skapa är `SegmentedIcons` med textsegment ("Samling", "Önskelista"), vänsterställt överst med `spacing.xl` till fältet; rubriken byts med `sheet.setTitle` (ny i Sheet-API:t). `PrivateToggleRow` tar `locked` (på, avstängd) och egen hjälptext. **Sparat → Mina listor** (namn sedan brief 85): Samlingar och Önskelistor väljs med segmentet i verktygsraden (brief 83); Sparade produkter först, alltid som rad (brief 85). Önskelista i rad och kort: `gift` före "Önskelista · N produkter" (inget lås). **Spara i …:** grupperna Samlingar och Önskelistor, med en etikett (`label`, `textSecondary`) före varje grupp bara när båda finns. **Samlingsdetalj:** heroraden "Önskelista av dig" med `gift`, ingen Följ eller antal, tomläge "Önskelistan är tom", menyval "Ta bort önskelista". Ingen publik yta visar egna listor (Hem, personprofil och sökning läser bara kuraterad data). Delning och reservation är Fas 1+.

## 16. EditorialCard (tillagt 2026-11-23, brief 43)
- `components/EditorialCard.tsx`: redaktionellt bildkort med **text på bilden** (toning + blur i botten). Varianter `portraitLarge` (240 × 320, r22, titel 20/24, toning + blur; brief 51), `portraitSmall` (150 × 225, r16, bara toning) och `landscape` (320 × 213, r20, toning + blur, valfri `status`-rad). Stående = centrerad text, liggande = vänsterställd. Mått, typ och radier som tokens (`editorialCard`, `typography.editorial*`, `radius.editorial*`), se `design.md` §8j.
- Props: `title`, `subtitle`, `status`, `imageUrl` eller `cover` (t.ex. `CollectionMosaic` eller kollage), `chip` (överst till vänster), `size` (härlett format: mix, kollage), `boundary` (`{ id, group }`, zoom till detaljvy: hela kortet är källan, CollectionCard-mönstret) och `onPress`. Tryckrespons `useCardPress`. Utan `onPress` är kortet inte tryckbart.
- **Fortsätt där du var** (brief 63, 66 med uppföljning): liggande `EditorialCard` i idékortets mått (240 × 160, `radius.editorialMedium` 20; tidigare 320 × 213), ca 1,5 kort syns i bredd; statusrad, titel och undertext ryms. Det man senast använt över alla typer, sorterat på senast använd, högst 4: dialoger och fritextsökningar ur arkivet och senast öppnade egna samlingen (tiden sparas sedan uppföljningen; äldre öppning utan tid hamnar sist). Typikon 16 (`editorialCard.typeIcon`), vit, före titeln: dialog `stars`, sökning `search`, samling `folder`. **Bild:** första produkten i dialogen, första träffen i sökningen, samlingens mosaik; saknas bild en **toning** (`overlay.continueGradients`, sju mörka diagonala par, fasta i båda teman), vald stabilt ur postens id och text (samma post, samma toning), med samma scrim och textstil som bildkorten.
- **Samling/område utan logotyp** (brief 63 med uppföljningar, prop `prominentTitle`, Hems "Samlingar för dig" och "Områden"): större titel som balanserar mot kort med logotyp. **Ingen skalning:** alla titlar av samma korttyp har exakt samma storlek. **Stora kort** `typography.displayOnPhoto` (34/38, 600 på foto enligt brief 122, spärrning −0,8; brief 120 hade 500, tidigare 700 med −0,5). **Text på foto får 600** (brief 122, undantag för läsbarheten): alla titlar i `EditorialCard` (`editorialLarge`/`Medium`/`Small` och `displayOnPhoto`). Max två rader. **Små kort** `editorialSmall` (16/20): största steget där längsta ordet ("Vardagsuniform", 115 av 126 px innerbredd, uppmätt) ryms på en rad; titeln bryts bara mellan ord, ingen ellipsis och ingen avstavning. `spacing.sm` till undertiteln. Undertiteln ligger på samma höjd på alla små kort (kortets padding mot underkanten); titeln står direkt ovanför och växer uppåt om den blir två rader. **Avstavning (bara stora kort):** mjuka bindestreck (U+00AD) via `lib/softHyphenate.ts`, avstavningspunkter satta för hand för dummydatans titlar. OBS: iOS bryter inte på våra punkter: ett mjukt bindestreck slår på iOS egen avstavning för ordet, som väljer sista brytpunkt som ryms (t.ex. "Hemmakon-tor"). Öppen fråga; automatisk avstavning för levande innehåll är Fas 1+. Samlingar med logotyp är orörda.
- Används av Hems hyllor: `ContinueRow`, `MixCard` (via `MixRow`, en bild och `align="start"`, brief 52), `CollectionsForYouRow`, `AreasRow`. `PopularCollectionsRow` (kollage) använder inte längre EditorialCard: flerbildskort har texten under bilden (brief 52).
- **Regel (brief 52):** text på bilden bara när bilden är ett enda foto; flerbildskort (kollage) har titel (`typography.cardTitle` 14/500) och undertext (`caption` 12, `textSecondary`) under bilden, vänsterställda. `align` (`'center' | 'start'`) styr textens justering när varianten inte räcker. Cirklar i `MoreInYourStyleRow` använder `ProfileCard`.
- **Ligger kvar men monteras inte längre på Hem:** `ContinueDialogRow`, `CollectionRow` ("Du följer"), `DiscoverBrandsRow` (logiken delas via `useDiscoverBrandTiles`), `DiscoveryMosaicCard`, `HeroRow`, `DiscoveryPreviewCard`, `CollectionCard`.

## 17. Ikoner och SVG-filer (tillagt 2026-11-23, brief 45; ikonsystemet brief 57–58)
- **Filer:** gränssnittsikoner är `.svg` i `assets/svg/icons/` (24 × 24, linje 1,5, runda ändar och hörn, `currentColor`). **Filnamnet utan `.svg` är ikonens namn** (`home`, `back-arrow`, `chevron-right` …). Märkesikoner (SoMe, `some-*.svg`) ligger i `assets/svg/brands/`: officiella former, fyllda, ingen linje. Logotyper ligger i `assets/logos/`. **Alla ikoner i appen ritas med `Icon`** (brief 58); de gamla TSX-ikonerna och `assets/icons/` är borttagna.
- **`Icon`** (`components/Icon.tsx`): `<Icon name="search" size={iconSize.md} color={…} filled? strokeWidth? />`.
  - `name`: typad union (`IconName`) över alla filnamn.
  - `size`: standard `iconSize.lg` (24).
  - `color`: standard temats `textPrimary`.
  - `strokeWidth`: den **synliga** linjen i px, standard `icon.stroke` (1,5).
  - Ikonen är dekorativ (dold för skärmläsare); etiketten ligger på knappen eller raden.
- **Konstant linje:** filerna är ritade på 24-ruta, så `Icon` sätter `strokeWidth = icon.stroke × 24 / size` på roten (1,5 vid 24, 2,25 vid 16, ca 1,29 vid 28). Filernas egna `stroke-width` tas bort i `.svgrrc` (svgo `removeAttrs`), annars skulle de vinna över roten. Ändras `.svgrrc` måste Metro startas med `-c`.
- **Fylld (`filled`):** finns `<namn>-filled.svg` används den (i dag `find-filled`, `folders-filled`, `verified-filled` och `notification-filled`). Annars fylls formerna med kod: roten får `fill` i ikonens färg och formerna ärver den, linjen ligger kvar. Fungerar för slutna former utan inre detaljer (home, masonry, bookmark, heart, star, search, send, folder, gift, settings). Öppna linjer stängs och inre detaljer försvinner, så kodfyllning passar inte alla ikoner (lista i rapport 58); använd `filled` bara där den är granskad. Alla ikoner visas kontur och fyllt på dev-sidan (`app/components.tsx`, sektionen Ikoner).
- **Register:** `components/iconRegistry.ts` (`IconName`) och `components/brandIconRegistry.ts` (`BrandIconName`) är **genererade**: en import per fil. Kör `node scripts/generate-icon-registry.js` efter att en ikon lagts till, bytt namn eller tagits bort. Ändra inte filerna för hand.
- **Komponenter som tar en ikon tar ett namn (`IconName`):** `IconButton` och `TopBar`-åtgärder `name` (vald = `filled`), `Button` `icon`, `ListRow`/`UserCollectionCard` `subtitleIcon`, `SegmentedIcons` `icon` per segment, menyrader (`ContextMenuItem`) `icon` + valfri `filled`. Inga komponenter tar ikonkomponenter längre.
- **Flikfältet:** `home`, `masonry`, `find`, `folders` i `tabBar.iconSize` **28**; aktiv flik `filled`, inaktiv kontur.
- **Bestämda val (brief 57–58):** tillbaka = `back-arrow` (aldrig chevron-vänster), sök = `search` (även idékortet), AI = `stars`, fältet "Fråga eller sök" i ej valt läge = `find`, mikrofon = `microphone`, skicka = `send`, filter = `filter`, notis = `notification`, "Visa fler ›" = `chevron-right` 14, chevron i rader/banner/erbjudanden = `chevron-right` 16 (`iconSize.chevron`), stäng = `close`, spara = `bookmark` (fylld när sparad), spara i samling = `folder-add`, följ/sluta följa = `user-add`, dela = `share`, ny = `plus`, vald = `check`, visa liknande = `images` (brief 73; `layers` används inte längre men filen ligger kvar), produkter (rubrik) = `product`, vy = `list`/`grid`, privat = `lock`, betyg = `star` fylld, hållbarhet = `leaf`.
- **Lägga till en ny ikon:**
  1. Rita 24 × 24 med linje 1,5, runda ändar, svart eller `currentColor`, ingen `style` på roten. Spara som `assets/svg/icons/<namn>.svg` (fylld variant: `<namn>-filled.svg`).
  2. Kör `node scripts/generate-icon-registry.js`.
  3. Använd `<Icon name="<namn>" />`.
- **Wrappers:** `components/KroonaLogo.tsx` (`height`, bredden från proportionen 1440:238, `color` default `textPrimary`, `trademark` default från 40 px höjd: under det beskärs viewBox till ordbilden 1378 bred så att ™ döljs, brief 46) och `components/NotificationIcon.tsx` (`Icon name="notification"`, `size` default `iconSize.lg`, `color` default `textPrimary`). Provyta: dev-sidan `app/components.tsx`.
- **Pipeline:** Metro importerar `.svg` som React-komponent (`react-native-svg-transformer`, `metro.config.js`, typer i `types/svg.d.ts`). `.svgrrc` i roten tar bort fasta `width`/`height` (`dimensions: false`) och `stroke-width`, behåller `viewBox` och byter svart (`#000`, `#000000`, `black`) mot `currentColor`.

- **Följ-ikoner (brief 67):** företag (varumärke, butik, producent) `company-add`, följer redan `company-check`; person `user-add`, följer redan `user-check`. Ikonen följer läget i menyer (Följ / Sluta följa). Samlingar och områden följer samma mönster som förut (`user-add` i menyn). Följ-knappar med text (Pill) har ingen ikon och har inte fått någon. `history` = Arkiv/Tidigare (i dag Arkivets tomläge); `recycle` = Begagnat där en ikon används (ingenstans än). `filled` används inte på dessa.
## 18. Logotyper: BrandLogo, logoPlate och samlingslogotyp (tillagt 2026-11-23, brief 47)
- **Tillfälligt demomaterial:** `assets/dummy/logos/retailers/*.svg` och `assets/dummy/logos/collections/*.svg` (90 × 45-ram, transparent). Register i `data/logos.ts`: `RETAILER_LOGOS` (retailer-id → logotyp, beskurna till sin synliga form sedan brief 118) och `COLLECTION_LOGOS` (samlings- eller områdes-id → logotyp). Filerna behåller sina egna färger (ingen `currentColor`).
- **`BrandLogo`** (`components/BrandLogo.tsx`, `retailerId`, `size`, `height`, `initial`, `name`, `shape: 'circle' | 'plate'`, och för plattan `bare` och `area` sedan brief 119, `hug` sedan brief 121), regelverket från brief 118:
  1. **En platta:** alltid samma ljusa platta (`overlay.logoPlateLight`, `paper50`) i båda lägena, ingen kant, ingen mörk platta. Radie som förut (butikskortet `radius.tile`, varumärkeskortet `radius.control`, cirkel `radius.full`).
  2. **Inre luft:** `logo.platePaddingX` 10 på sidorna och `logo.platePaddingY` 6 uppe och nere.
  - **Undantag på butikskortet (brief 119, 121):** logotypen har samma storlek i båda temana, i rutan 92 × 28 med samma målyta (`area`) som plattan 112 × 40 hade i brief 118, 1 082 px². I ljust läge ingen platta (`bare`): logotypen direkt på kortet, vänsterställd. I mörkt läge läggs bara en platta till runt den (`hug`): bredden logotypen + 6 per sida, höjden fast 36 (28 + 4 uppe och nere), logotypen centrerad; utan logotyp bredden efter namnet.
  3. **Lika optisk yta:** filerna är beskurna till sin synliga form (`scripts/crop-logos.ts`, ersätter `RETAILER_LOGO_FILL`). Logotypen skalas så att bredd × höjd blir `logo.plateArea` (42 %) av innerrutan, och krymps proportionellt om den då blir för bred eller för hög. I cirkeln är innerrutan en kvadrat med `logo.circleInset` (15 %) luft per sida och målytan `logo.circleArea` (32 %). Logiken ligger i `lib/logoLayout.ts`.
  4. **Vita logotyper:** en logotyp i en enda ljus färg (luminans ≥ 0,7) ritas i `overlay.logoPlateInk`. Flerfärgade ljusa visas som namn. Ingen annan omfärgning.
  5. **Utan logotyp:** namnet i versaler på plattan, `label` 600 i `overlay.logoPlateInk`, alltid en rad, krymper till `logo.nameMinFont` 11 och kortas sedan med ellipsis. I cirkeln: initialavatar.
  6. **Samma överallt:** `BrandLogo` ritar alla butikslogotyper (butikskortet, varumärkeskortet, cirklarna på Partnerdetalj, Fler i din stil och Sparat → Följer).
- **Var:** cirklar i "Fler i din stil" (`ProfileCard` 76), Partnerdetaljens hero (cirkel `logo.heroCircle` 48 bredvid namnet, brief 65; tidigare 64 ovanför), varumärkesrader i Sparat → Följer (48), och `PartnerCard` variant `brand` (platta 2:1 i stället för namnet; namnet blir tillgänglighetsetikett).
- **Samlingslogotyp på kort:** `EditorialCard` tar `logo` (vit). Den ersätter titeln, ovanpå toningen: stående centrerad, liggande vänsterställd, bredd `logo.largeShare` **65 %** (stor/liggande) / `logo.smallShare` **85 %** (liten) men högst `logo.maxHeight` **72** hög, det som binder först (brief 51; tidigare 60 / 75 % och 36). Slutvärden: stort kort 144 × 72, liggande 144 × 72, litet 127,5 × 64. Undertiteln ligger kvar; titeln blir tillgänglighetsetikett. Används i "Samlingar för dig" och "Områden" via `COLLECTION_LOGOS`.

- **Storlek före brief 118** (brief 65, `logo.plateShare` 60 % av längsta sidan och handmätt `RETAILER_LOGO_FILL`) är ersatt av beskärningen och den optiska ytan ovan. `logo.plateShare` styr nu bara plattans bredd på varumärkeskortet.

## 23. Hero på Samlings- och Partnerdetalj (tillagt 2026-11-26, brief 65)
- **Parallax** (`hooks/useParallaxHero.ts`, Reanimated): hero-bilden flyttas ned med `motion.parallax` (0,5) av scrollen och klipps vid heroens nederkant, så att den aldrig syns bakom listan under heron (brief 124; produktlistans filterrad och kort är genomskinliga). Vid överscroll följer bildens överkant skärmens topp och bilden skalas upp till hero-botten. Minska rörelse: ingen parallax. Inte på Produktdetalj.
- **Partnerdetalj:** hero ca 60 % av den tidigare 4:5-höjden. **Svagare toning** `overlay.heroScrimSoft` (0 → 35 % → 70 %, över de nedre 60 %). På toningen: vänster rad 1 = rund logotyp `logo.heroCircle` 48 (initialer om logotyp saknas) + namn `title1`, rad 2 = områden `label` i `onPhotoMuted` (t.ex. "Kläder · Skandinavisk stil · Vintage"); höger **Följ** (Pill glas, foto), linjerad i botten med texten. Under Följ: antal följare (brief 74).
- **Områdesraden** härleds ur företagets produkter (`lib/retailerAreas.ts`): kategorierna Kläder/Möbler, "Begagnat" för andrahandstjänster, sedan områden med minst en av produkterna, högst tre.
- **Gemensam hero** (`components/ProfileHero.tsx`, tillägg till brief 65): Partnerdetalj och Samlingsdetalj. Samma höjd (`profileHero`: 60 % av 4:5), toning, parallax och rad längst ner: vänster rund logotyp + namn (företag) eller samlingslogotyp i stället för titeln (`COLLECTION_LOGOS`, 144 × 72 som på stora kort) eller titeln som text, undertext (företagets områden / samlingens "vad av vem"), höger Följ (utelämnas för det som inte går att följa). Sedan "Produkter · N" och filterflikarna.
- **Samlingens hero (brief 74):** undertexten är raden "vad av vem": "Tema av Kroona" (kurator Kroona), "Kollektion av <företag>" (kurator företag, även varumärkenas filtersamlingar), "Samling av <person>", "Privat samling av dig" (egen privat och Sparade produkter, `lock` `iconSize.xs` 12 i samma färg, `spacing.xs` 4 före texten) eller "Publik samling av dig". `ProfileHero` tar `subtitleIcon` och `onSubtitlePress`; raden är tryckbar till kuratorns Partner- eller Profildetalj (inte Kroona eller egna), tryckt = `motion.pressedOpacity`. Titeln högst två rader och går aldrig in under Följ-blocket (textkolumnen tar resten av bredden). Kuratorraden "Av …" under hero är borttagen.
- **Antal följare (brief 74):** `follow.count` i `ProfileHero` ritar "<N> följare" under Följ-pillen, högerställt, `label` i `overlay.onPhotoMuted` (samma som raden till vänster), `spacing.sm` under pillen, så att baslinjen ligger på samma rad som undertexten. Format `formatFollowers` (`utils/format.ts`): hårt mellanslag som tusentalsavgränsare, "1 240 följare", "1 följare". Antalet = `followers` (DUMMYDATA på `Retailer` och `Collection`, exklusive användaren) + 1 när användaren följer, och uppdateras direkt. Samlingar och företagsprofiler; inte egna samlingar och inte Profildetalj (person).
- **⋯-meny (brief 74):** Samlings- och Partnerdetalj har `more-horizontal` uppe till höger (TopBar, glas på foto) med `AnchoredMenu` förankrad vid knappen (`topBarRightAnchor` i `TopBar.tsx`, delad med Produktdetalj). Egen samling: Redigera · Redigera innehåll (växlar till redigeringsläget) · Dela · Ta bort samling (efter bekräftelse tillbaka), samma flöden som i Sparat via `hooks/useUserCollectionMenu`. Andras samling: Följ/Sluta följa <namn> (`user-add`) · Dela. Företagsprofil: Följ/Sluta följa <namn> (`company-add`/`company-check`) · Dela. Följ i menyn bekräftas med följ-snackbaren (`useFollowToggle`); Dela är platshållaren "Delning kommer senare". Sparade produkter har ingen ⋯ (kan inte byta namn eller tas bort). Menyn fylls på senare.
- **Märkesraden på Produktdetalj** öppnar varumärkets profil om märket har en (`getRetailerForBrand`, varumärken med `brandName`); annars vanlig text. Tryckyta textens bredd plus hitSlop. Ingen visuell skillnad mot vanlig text. **På produktkorten är märket inte klickbart** (risk för feltryck), kortet öppnar alltid produkten.
- **Antal vid rubriken:** `SectionTitle` tar `count` och visar " · N" dämpat efter rubriken: "Samlingar · 2", "Produkter · 6".

## 24. Hållbarhet på företag (tillagt 2026-11-26, brief 69)
- **Data** (`Retailer`, alla valfria): `sustainabilityIndex` (1–5, samma skala som produktens `sustainabilityScore`), `certifications` (`{ id, name, issuer?, description }`, definitioner i `data/certifications.ts`), `initiatives` (`{ id, title, description }`). DUMMYDATA i Fas 0, bara på påhittade aktörer (inga påståenden om riktiga bolag).
- **Visning** (`components/partner/SustainabilitySection.tsx`) på Partnerdetalj direkt efter "Om …": rubriken "Hållbarhet" som på Produktdetalj. **Index** som faktarad med samma `FactList` och format ("4,4 av 5"). **Certifikat** (`label`-rubrik) som chips i Pill-stil (34, `surfaceRaised`, `verified` 16 + namn, träffyta 44); tryck öppnar `Sheet` (`card`) med namn, utfärdare och förklaring. **Hållbara initiativ** som grupperad lista (som faktalistan): `leaf` 20, titel `body`, en rads beskrivning `label` mute.
- **Döljs** del för del utan data; utan någon uppgift ingen sektion alls (ingen tom ruta, inget "saknas"). Neutral visning, inga färger (som produktens hållbarhet).

## 25. Hållbarhetsindex: Ej redovisat och "Så räknar vi" (tillagt 2026-11-27, brief 70)
- **Indexraden** (`indexFact` i `components/product/FactList.tsx`), samma på Produktdetalj och företagsprofilen: "Hållbarhetsindex · 3,9 av 5" med chevron, tryckbar. Saknas index: "Ej redovisat" och en neutral rad under (`Fact.note`, `label` mute): "Företaget har inte redovisat sin hållbarhet." / "Produkten saknar redovisning av hållbarhet." / för varumärken utan ägare (brief 112) "Varumärket har inte redovisat sin hållbarhet hos Kroona än." ("än" säger att det går att ändra). Inte tryckbar då. Ingen färgkodning.
- **Företagsprofilen** visar alltid sektionen Hållbarhet (ändrar brief 69); certifikat och initiativ döljs var för sig när de saknas.
- **Produkter utan index (brief 71):** `sustainabilityScore` är valfri. Kortet visar då inget löv (saknas även betyg ritas ingen betygsrad); Produktdetalj visar "Ej redovisat" utan "Så räknar vi". Testdata: produkt 4, 5 och 7 (`// TESTDATA`).
- **"Så räknar vi"** (`components/SustainabilityIndexSheet.tsx`, `useOpenIndexSheet()`): kort-sheet (`Sheet`, `presentation: 'card'`). Indexet i `title1` med raden "Hållbarhetsindex, medelvärdet av delposterna nedan.", en grupp med fyra delposter (Material, Tillverkning, Transport, Företagets redovisning: namn och delbetyg på en rad, förklaring i `label` mute) och "Uppgifterna är exempeldata i demot." DUMMYDATA: `lib/indexBreakdown.ts` härleder delposterna stabilt ur indexet och id och justerar dem så att medelvärdet, avrundat till en decimal, är exakt indexet.

## 19. Hitta: fält, idékort och sökläge (tillagt 2026-11-24, brief 53)
- **AskBar** = tryckbart fält "Fråga eller sök" (56, pill, `find` vänster, `microphone` höger; `icon="search"` i Sökresultat, brief 57). Prop `value` visar söktermen (Sökresultat), `placeholder` ersätter "Fråga eller sök" (Hem: "Vad är du intresserad av idag?", brief 63; Hitta och sökläget: "Ställ en fråga eller sök", brief 66), `inline` tar bort sidomarginalen. Ingen riktig inmatning; sökläget (`app/search.tsx`) har det aktiva fältet.
- **Idékort** = `EditorialCard` `landscape` i formatet 240 × 160 med `titleIcon` (förstoringsglas). Data i `data/ideas.ts` (`id`, `title`, `image`, `filter`; filtret har områdets form plus `newOnly`, `maxPrice`, `material`).
- **Kategorikort** (Hitta: högst 4, 109 × 150, i en rad som rullar i sidled med marginal 20 och 12 mellan (`findCards.categoryRowMargin`/`categoryGap`), det fjärde syns delvis; Alla kategorier: rutnät 3 kolumner inom skärmmarginalen, samma bildformat, A–Ö svensk sortering) 109 × 150 och **områdeskort** (2-kolumnsgrid, 92 höga) är också `EditorialCard` med härlett format. Text på bild eftersom varje kort är ett enda foto.
- **Sökläge:** fältet med `find` (brief 81), handlingsrader "Fråga om" först och "Sök efter" under (brief 81), sedan förslag eller senaste sökningar. Se design.md §8l.
- **Dialogens fält och skriver-indikator (brief 81):** `components/DialogInput.tsx` (AskBar-stil, mikrofon avstängd vid tomt fält, skicka-knapp 40 inne i fältet vid text, växer till fyra rader; tokens `dialogInput`), `components/TypingDots.tsx` (tre hoppande punkter på UI-tråden, opacitetspuls med Minska rörelse; tokens `typingDots`) och `components/MarkdownText.tsx` med `lib/markdown.ts` (fet och punktlistor). Toppen: centrerad titel "Fråga AI" med avgränsningen som undertext.

## 20. Kategorier, områden och ScreenHeader (tillagt 2026-11-24, brief 54)
- **ScreenHeader** (`components/ScreenHeader.tsx`): rubrik 28/32 (`screenTitle`, `screenHeader.titleTop` 8 under toppbaren) + valfria rader under. Sedan brief 84 är `ScreenHeader` bara den stora rubriken (och `action`) överst i innehållet och skrollar med. Toppen ligger i **`ScreenTop`** (`components/ScreenTop.tsx`): Produktdetaljens mönster med `EdgeFade` `clear` + `statusTint`, fast `TopBar` (glas) och en liten rubrik som tonar in vid skroll (`useScrollTitle()` ger `scrollY`/`onScroll` för en `Reanimated.ScrollView`; `TOP_BAR_HEIGHT` är innehållets marginal under safe area; `SCREEN_TITLE_THRESHOLD` är tröskeln för en ScreenHeader-rubrik). `FixedTop` (brief 83) är borttagen. Valfri `action` till höger om rubriken (brief 78, Kategorivyns "Fråga AI"; Områdesdetaljens Följ, brief 126): mittlinjerad mot rubrikens första rad, rubriken radbryter före den. Delas av Kategorivy, Alla kategorier, Alla områden, Områdesdetalj och Idéer.
- **AreaGrid** (`components/AreaGrid.tsx`): områdeskorten i 2-kolumnsgrid (Hitta med `limit` 6, Alla områden utan). Tryck öppnar Områdesdetalj, liksom korten i Hem-hyllan Områden.
- **IdeaCard** (`components/IdeaCard.tsx`): idékortet, 240 × 160 eller `width` (fulla bredden) med samma proportion.
- **Kategorier** i `data/categories.ts`: namn, kortbild, urval och pillar (visas bara om de ger träffar).
- **Följ område:** samma mängd som samlingar och varumärken (`FollowedCollectionsContext`), nyckel = områdets id. Sparat → Följer har sektionen **Områden**.

## 21. Följer: masonry-kort och en-kolumn-kort (tillagt 2026-11-25, brief 59)
- **Masonry-kort** = `ProductCard` M med `aspectRatio` från `masonryRatio(product)` (`lib/followFeed.ts`): produktbildens proportion avrundad till 3:4, 2:3, 4:5 eller 1:1, annars stabil från id. Två kolumner, varje kort i den kortaste (`layoutMasonry`), `followFeed.masonryRowGap` 20 i höjdled, `spacing.gutter` mellan kolumnerna.
- **En-kolumn-kort** = `ProductCard` L i full bredd med `aspectRatio={followFeed.singleRatio}` (4:5) och **`saveButton`**: textblocket (`ProductCardText` med `showSave`) med den runda spara-knappen på namnraden (fylld när sparad), se Produktkortets textblock. Tryck = snabbspar (som "Spara" i kontextmenyn), långt tryck = "Spara i …". `followFeed.singleRowGap` 28 mellan korten.
- **Filter:** `lib/productFilters.ts` (`ProductFilter`, `BASE_FILTER_OPTIONS`, `filterOptionsWithAreas`, `filterProducts`), tänkt att delas med Hems pillar senare.
- **Flödet:** `lib/followFeed.ts` (`buildFollowFeed` med frö, `getFollowedProducts`, `getInspirationProducts`, `FEED_LIMIT` 40).

## 22. Tema, Profil, Notiser och Inställningar (tillagt 2026-11-26, brief 64)
- **Tema:** `ThemeProvider` (`theme/ThemeProvider.tsx`) har valet `preference` = `light` / `dark` / `system`, sparat i AsyncStorage (`@kroona/themePreference`), standard mörkt. `system` följer enhetens läge via `useColorScheme` (kräver `userInterfaceStyle: "automatic"` i app.json). Appen visar laddvyn tills valet är inläst, så att fel tema inte blinkar vid start. `useTheme()` ger `preference`, `setPreference` och `scheme` (det läge som gäller).
- **Utseende-växeln** i Inställningar är `SegmentedIcons` med `sun`, `moon` och textsegmentet "System" (segment kan ha `text` i stället för `icon`).
- **Grupperade listor** (`components/GroupedList.tsx`: `GroupedSection`, `GroupedRow`; plattare sedan brief 135): rader direkt på profilpanelens yta, minst 52 höga, utan grupp-yta och hårlinjer. Text 17/22 400, ikon 20 vänster, värde (`body`), eget element (växel, segment) eller chevron till höger. Sektionsrubrik 13/18 400 i `textSecondary`. Används i profilpanelen.
- **Profilpanelen** (`components/profile/ProfilePanel.tsx`, brief 135): ritas en gång i `app/_layout.tsx`, över skärmarna och under arken, och har en egen liten stack. Inte en route. Öppnas med `openProfilePanel({ settings?, opener? })` (`lib/profilePanel.ts`). Sidorna använder `usePanel()`: `push`, `pop`, `close` och `leave(then)` (stänger och går sedan ut i appen). `PanelPage` är ramen för varje sida: kryss eller tillbakapil (`IconButton` `bare`), rubrik `screenTitle` som tonar in liten i toppen, och valfri knapp längst ned ovanför tangentbordet. Mått och rörelse: `design.md` §8o.
- **Profil** (`components/profile/ProfileHome.tsx`): avatar 64 (`profilePanel.avatar`), namn `title2`, @handle och räknare 13/18, hårlinje, sedan raderna. Andras profiler har kvar avatar 96 (`profileAvatar`).
- **Notiser** (`app/notifications.tsx`): `ScreenHeader`, grupper Idag / Tidigare (`label`), rad med ikon i cirkel 44 (`surfaceRaised`), titel `body`, text `label` mute, tid `caption` tertiär. Tomläge med klocka, `title2` och hjälptext. Klockan på Hem visar `notification-filled` (pricken i `currentColor`) vid olästa.
- **Växel** (`components/Toggle.tsx`, uppföljning brief 64): egen växel i vår palett, iOS-mått 51 × 31 (`toggle`), samma färglogik som vald pill: **på** = spår `switchTrackOn` (textfärgen) med reglaget i motsatt färg `switchThumbOn` (bakgrunden), **av** = spår `switchTrackOff` (upphöjd yta) med reglaget i `textPrimary`. Reglaget glider med `motion.spring`; Minska rörelse: direkt byte. iOS egen Switch används inte: den ignorerar reglagets färg.
- **Inställningar** (`components/profile/SettingsPage.tsx`): Utseende, Notiser (växlar i vår palett, dummy), Om (version från app-konfigurationen), Konto, Utvecklare (Komponenter (dev), bara `__DEV__`).
- **Kort med logotyp är alltid centrerade** (`EditorialCard`, alla tre storlekar); vänsterställt bara för liggande kort med enbart text (Fortsätt där du var).

## 14. Sheet-steg med lista (tillagt 2026-11-20, brief 36)
- Mönster för val i en lista inuti Sheet: valfritt chip överst (bild 40 / `radius.tile`, namn, undertext, hårlinje under), sökfält (56, `radius.card`, `surface`, sökikon i `textTertiary`), lista med `ListRow` (kompakt) och **val-cirkel** till höger (`control.checkSize` 28: tom ring i `textTertiary`, vald = fylld `textPrimary` med bock i `bg`). Tryck växlar direkt utan att stänga. CTA (Button med ikon) centrerad nederst.
- **SaveSheet, två lägen (brief 127):** `components/saved/SaveSheet.tsx`. Ett val (standard): listorna saknar val-cirkel, tryck sparar, stänger och visar "Sparad i **<namn>** · Ändra". Flerval (från Ändra, eller när produkten redan ligger i en samling eller önskelista): val-cirklarna växlar utan att stänga. Sparade produkter växlar alltid utan att stänga. Läget bestäms när kortet öppnas.
- Steget kan ha `onClose` för en sammanfattande snackbar när lagret stängs.
- **Sheet-footer och blur (brief 39):** `SheetContent` tar `header` (fasta element under titeln), `footer` (CTA) och `edgeToEdge` (barnet är en skrollande lista). Innehållet skrollar bakom header, fasta element och CTA och blurras progressivt där med `EdgeFade` (variant `clear`, bara blur). Listan hämtar marginalerna med `useSheetInsets()`. Två CTA:er i foten ligger alltid på en rad (sekundär vänster, primär höger), centrerade som grupp, `spacing.sm` emellan; knapparnas sidpadding är `control.ctaPaddingX` (28).

## 26. Filter och sortering (tillagt 2026-12-01, ✅ byggt i brief 77)
Skärmarna i `wireframes.md` §10, mått i `design.md` §8n, beslut i `spec-forslag.md` G.

- **FilterRow** (`components/FilterRow.tsx`, ny): horisontell scroll inom skärmmarginalen, `gap` 8, Pill `filter` 36. Barn i ordning: FilterButton, valda värden som inte är snabbval, snabbval. Selection-haptik som Pill. Inga ×, inga gruppetiketter.
- **FilterButton:** Pill med `filter` 16 + "Filter". Med minst ett valt filter: vald (inverterad) och **CountBadge** inuti efter texten. Etikett för skärmläsare "Filter, 3 valda".
- **CountBadge** (ny): cirkel 18 (växer till pill vid två siffror), `micro` 600, yta `bg`, siffra `textPrimary` (inverterad mot den valda pillen). Ligger inuti pillen, inte utanför (en scroll klipper det som sticker ut). Pop (`popScale`) när antalet ökar; Minska rörelse: ingen pop.
- **ResultBar** (`components/ResultBar.tsx`, ny): rad 44. Vänster "N produkter" (`label` 500, `textPrimary`). Höger sortering (`label`, `textSecondary` + ikon `sorting` 16) med träffyta 44, sedan `SegmentedIcons` masonry / `one-column-grid`. Antalet visas alltid (brief 78; `showCount` borttagen).
- **SortMenu:** `AnchoredMenu` vid sorteringen, `MenuRow` utan ikon till vänster, vald rad med `check` till höger. Val: Rekommenderat (Relevans i Sökresultat), Lägst pris, Högst pris, Nyast. Egna listor (`useProductFilters` med `ownList`, brief 78): Senast sparad (förvald), Lägst pris, Högst pris.
- **Pris på kortet** (brief 78): `ProductCard`/`ProductCardText` tar `priceIsUsed` ("Begagnat" före priset, 400 `textSecondary`) och `originalPrice` (överstruket, `caption` `textTertiary`). `cardPriceFor` i `lib/productFilters.ts` räknar fram dem; `ProductListView` tar `priceFor`.
- **FilterSheet** (`components/FilterSheet.tsx`, ny): `Sheet` helskärm, titel "Filter", X. `SheetContent` `edgeToEdge` med `SheetScrollView`; footern har två `Button` på en rad: "Rensa" (secondary) och "Visa N produkter" (primary), `spacing.sm` emellan. Sheeten arbetar på en kopia av tillståndet; Visa skriver tillbaka, X kastar.
  - **Sektion:** rubrik `headline`, antal valda " · 2" i `textSecondary`, `sep`-linje och `spacing.xl` mellan sektioner.
  - **OptionRow:** rad 44, val-cirkel `control.checkSize` 28 (samma som §14) till vänster, namn `body`, antal `caption` `textTertiary` till höger. Ett val (Hållbarhet) och flerval ser likadana ut. **Färg:** färgprov 20 med 1 px `border` mellan cirkel och namn; det enda stället appen visar en produktfärg som yta (innehåll, ingen accent).
  - **ChipGroup:** Storlek, Mått och skick som Pill 34 som radbryts, vald inverterad. Mått (brief 109) visar de åtta vanligaste i listan i storleksordning och "Visa alla (N)" för resten; etiketter "160 × 230" och "Ø 200", vald pill i filterraden "160 × 230 cm", Storlek "Storlek M". Skick visas i klartext (brief 80, `lib/conditionGrade.ts`): Nyskick · Mycket bra · Bra · Okej · Dåligt (A–E i datan, F visas aldrig). Som vald pill i filterraden med ordet skick: "Mycket bra skick", "Bra skick", "Okej skick", "Dåligt skick", men "Nyskick".
  - **PriceRange:** två fält (§8h, 56, "kr" i `textTertiary`) i två kolumner, under dem ett reglage (`RangeSlider`, ny): spår 4 i `surfaceRaised`, valt spann `textPrimary`, handtag 28 i `textPrimary` med skugga `glassButton`, träffyta 44, steg 100 kr, selection-haptik per steg.
  - **Visa bara:** `Toggle`-rader (I lager, Nedsatt).
  - **Valda filter:** Pill 34 i `surfaceRaised` med `close` 14 efter texten. Tryck tar bort.
  - **Visa alla (N):** textlänk `label` `textSecondary` + `chevron-down` 14 efter fem värden, expanderar på plats.
- **Sökresultat från dialogen** (brief 79, ersätter DialogChips): `ScreenHeader` "Förslag från dialogen" i stället för sökfält och banner; tolkningen blir vanliga valda filter (`parseFilterState` i `lib/productFilters.ts`, param `dialog=1` och `filters` som JSON). `DialogChips` är borttagen.
- **Filer (brief 77):** `components/FilterRow.tsx` (med `FilterButton`), `CountBadge.tsx`, `ResultBar.tsx` (sorteringsmenyn via `AnchoredMenu`; `MenuRow` har valrader utan ikon med `checked`), `FilteredProducts.tsx` (filterrad + resultatrad + grid + tomläge), `ProductListView.tsx` (masonry / en kolumn, delad med Följer), `FilterSheet.tsx` (`useFilterSheet()`), `RangeSlider.tsx`. Tillståndet per skärm: `hooks/useProductFilters.ts`; vyvalet: `hooks/useSessionViewMode.ts`. `Pill` har fått `icon` och `trailing`. Tokens: `filterList` i `theme/spacing.ts`.
- **Tillstånd:** `lib/productFilters.ts` utökas med `ProductFilterState` (skick, skickgrad, pris från/till, i lager, nedsatt, storlek, färg, material, varumärke, butik, stil, kön, minsta index) och `sort`. Ett tillstånd per skärminstans, som snabbval och sheet skriver till. Hjälpare: `availableFacets(products)` (filter med minst två värden), `countFor(state)` ("Visa N" och antal per värde), `quickPicks(products, screen)`.

## 27. OfferCard: butikskortet (tillagt 2026-12-07, brief 113; omgjord i brief 115 och 117)
- `components/product/OfferCard.tsx` (ersätter `OfferRow`), bara på Produktdetalj (Köp hos och Finns begagnad hos). Props (brief 119): `retailerId`, `name`, `signals` (`OfferSignal`: bara `rating` och `index`, ikon och text), `price`, `stockNote` (lagervarningen, behålls alltid), `notes` (`OfferNote`: `used`, `condition`, `auction`, `shipping`, i den ordningen efter lagret), `onBuy`, `details` (`OfferDetail`: ikon, text, valfritt `onPress`), `onOpenPage` (navigeringsraden) och `menuItems` (långt tryck med logotypen som lyft kopia). Tokens `offerRow` (`expand` 32, `logoWidth` 92, `logoHeight` 28, `plateHeight` 36, `platePaddingX` 6, `platePaddingY` 4 (brief 121), `logoGap` 6, `noteGap` 2, `signalIcon` 12, `detailIcon` 20, `noteMaxWidth` 160; `plateWidth`, `linkIcon` borttagna), `overlay.logoPlateLight` och `logoPlateInk`, `typography.bodySmall` (14/20).
- **Butikskortet, kompakt (brief 119, ersätter det ihopfällda kortet från brief 117; godkänd av Daniel 2026-12-09 i canvasen [Kroona – butiksraden på Produktdetalj](https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo), artboards "Kompakt – ljust" och "Kompakt – mörkt"):** en rad, allt vertikalt centrerat. Padding 12 upptill och nedtill, 12 till vänster om chevron-knappen och 16 till höger (`spacing.md`/`spacing.lg`). Chevron-knappen som förut; till vänster logotypen och 6 under den (`offerRow.logoGap`) butiksbetyg (`star` 12) och hållbarhetsindex (`leaf` 12) med " · " emellan, inget annat. Till höger en tät grupp: priset (17/600, "kr" mindre) och 2 under (`offerRow.noteGap`) all extra information på en rad, högerställd, med " · " emellan i ordningen lager (brief 116) · begagnat · skick · auktion · frakt, t.ex. "Begagnat · Nyskick", "Få kvar · Fri frakt", "Slut i lager · + frakt". Gruppen följer inte raderna till vänster. Ryms raden inte (högst `offerRow.noteMaxWidth` 160) behålls lagret och resten kortas med ellipsis, ingen radbrytning. **Ingen ikon för extern länk** efter priset (Daniel 2026-12-09); tillgänglighetsetiketten "Köp hos <butik>, <pris>" ligger kvar. **Logotypen:** i ljust läge ingen platta, logotypen direkt på kortet, vänsterställd i en ruta 92 × 28 (`offerRow.logoWidth`/`logoHeight`) med samma optiska yta som plattan i brief 118 (1 082 px²). **Mörkt läge (brief 121, ersätter den fasta plattan 104 × 32 från brief 119): logotypen har samma storlek i båda temana; i mörkt läge läggs bara plattan till runt den.** Logotypen räknas i samma ruta 92 × 28 med samma målyta (Filippa K 42 × 26, H&M 41 × 26, Lindex 79 × 14, Nordic Nest 51 × 21, Royal Design 92 × 12). Den ljusa plattan (`overlay.logoPlateLight`, radie `radius.tile`) sluter tätt kring den: bredden logotypen + 6 per sida (`offerRow.platePaddingX`; Filippa K 54, H&M 53, Lindex 91, Nordic Nest 63, Royal Design 104), höjden fast 36 för alla (`offerRow.plateHeight`, rutans 28 + `offerRow.platePaddingY` 4 uppe och nere), logotypen centrerad. Plattan är vänsterställd där logotypen står i ljust läge, med betyg · index `logoGap` under. Namn utan logotyp enligt brief 118: i ljust läge utan platta, i mörkt läge på samma platta med bredden efter texten (högst 104). Den utfällda delen nedan är oförändrad.
- **Butikskortet (brief 117, ersätter radens utseende från 115–116; godkänd design i canvasen [Kroona – butiksraden på Produktdetalj](https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo), artboards "Köp hos – ihopfällt" och "Utfällt B – lista med ikoner"; det ihopfällda kortet ersatt av brief 119 ovan):** varje erbjudande är ett eget kort (`surface`, `radius.card`, ingen kant, padding 16), 8 mellan korten, i både Köp hos och Finns begagnad hos. Rad 1, centrerad i höjd: chevron-knappen (32, träffyta 44, `surfaceRaised`, `chevron-down` 16, vrids 180° öppen), logotypplattan 112 × 40 (radie `radius.tile`) och priset till höger (17/600, "kr" mindre) med `link-external` 14. Rad 2 under plattan: butiksbetyg (`star` 12 + värde, DUMMYDATA), hållbarhetsindex (`leaf` 12 + värde eller "Ej redovisat"), Begagnat, skick och Auktion; under priset, högerställt, lager före frakt (brief 116). `caption`, `textSecondary`. Plattan är ljus i båda lägena (`overlay.logoPlateLight`, med hårlinje `border` i ljust läge) med logotypen i mörk variant; vita logotyper står kvar på den mörka plattan (`overlay.logoPlate`) tills portalen ger varianter; utan logotyp namnet i versaler (`label` 600) på den ljusa plattan. Hela kortet köper utom chevron-knappen; långt tryck: Följ/Sluta följa och Visa butikens sida. Utfällt, under en hårlinje: en lista med ikon (20, egen kolumn) och text (14/20, `spacing.md` mellan raderna), bara det som har data: leverans (`truck`, fraktexten) · lager (`package`) · butiksbetyg ("Butiksbetyg 4,6 av 5 (1 240 omdömen)") · hållbarhet ("Hållbarhetsindex 4,2 av 5" som öppnar "Så räknar vi", eller "Hållbarhet ej redovisat. Butiken har inte redovisat sin hållbarhet hos Kroona än."). Retur och betalning visas när data finns. Sist, under en hårlinje, navigeringsraden "<Butik> i Kroona ›". Ingen knapp till butiken. Inga rubriker eller indrag: listan börjar vid kortets vänsterkant. Pristrend bara som text när prishistorik bevisar den (plats lämnad).
- **Inkl. frakt (brief 115):** ovanför den första erbjudandelistan "Sorterat på lägsta pris" (`caption`, `textSecondary`) och till höger växeln "Inkl. frakt" (`Toggle`) med etiketten "Inkl. frakt" (`label`) till vänster om den (pillen från brief 117 är återställd till växeln, Daniel 2026-12-08), sparad lokalt för alla produkter. På: priset är pris + känd frakt (fri = 0), listan sorteras på det och texten blir "Sorterat på lägsta pris inkl. frakt"; okänd frakt visar varans pris med "+ frakt" och sorteras efter de kända. Gäller nya och begagnade erbjudanden (begagnat per tjänst). **Slut i lager sorteras sist** i sin lista (brief 116), oavsett pris och "Inkl. frakt", inom slut-gruppen samma ordning; okänt lager räknas inte som slut. Ordningen är neutral och visas öppet.
- Frakten: `lib/offerShipping.ts` (`shippingCost`, `shippingLabel`, `offerTotal`, `sortOffers`, `sortOfferGroups`) läser beloppet bara ur texter som anger det ("Fri frakt", "Frakt 49 kr", "Fri frakt över 500 kr" när varan når gränsen). Växeln: `hooks/useIncludeShipping.ts` (AsyncStorage `@kroona/includeShipping`).
- `FactList` har varianten `inline` (utan egen grupp, etiketter i `label`) och `Fact.hint` för en tryckbar rad som inte är indexet.

## 28. ColorSiblings: "Finns i N färger" (tillagt 2026-12-07, brief 114)
- `components/product/ColorSiblings.tsx`, bara på Produktdetalj. Props: `products` (modellens produkter som säljs, den aktuella först), `currentId`, `onSelect`. Tokens `colorSiblings` (`size` 44, `ring` 2, `ringGap` 2, `edge` 1).
- **Finns i N färger (brief 114):** direkt under pris och betyg, före Hållbarhet. Rubrikrad **"Färg · <namn>"** (brief 131, ersätter "Finns i N färger"; `label`, "Färg" i `textSecondary` och namnet i `textPrimary`; namnet är variantens färg ur butikens fil och byts med valet; saknas det står bara "Färg" ovanför rutorna; visas även med en enda färg, då utan rutor, men inte alls om även namnet saknas) och en rad runda miniatyrer (44, tumnageln, 1 px `imageEdge`) av modellens färger, i modellens fasta ordning (slug, samma på alla färger, brief 117), den aktuella markerad där den står med en ring på 2 px i `textPrimary` med 2 px luft (`colorSiblings`); raden skrollar så att den aktuella syns. Raden skrollar i sidled ut till skärmkanten, `spacing.sm` mellan bilderna. Etikett: färgnamnet ur datan ("Svart, vald"). Tryck på en annan färg byter produkten på samma skärm (`setParams`, tillbaka går dit man kom ifrån), `selection`-haptik, ingen zoom, korstoning mellan den gamla och den nya produkten utan att passera bakgrunden (brief 115: en ögonblicksbild av den gamla tonas ut över den nya, `motion.duration.base`; Minska rörelse: direkt byte). Inget vitt blink (brief 117): den nya produktens bild förladdas före bytet (högst `motion.swapPrefetchMs`) och heron ritas utan intoning efter bytet. Visas bara när modellen har minst två produkter som säljs. Bilder, inte färgprover.
- Data: `fetchProducts({ model })` (modellens produkter, utan dem som inte säljs) och `Product.modelId`.

## 29. Avatar: personer med färg och initial (tillagt 2026-12-14, brief 123)
- `components/Avatar.tsx`. **Personavatar** när `personId` (användarens id, `profiles.id`) skickas, med `name`, `handle` och `imageUrl` (`profiles.avatar_url`). Ordning:
  1. **Egen bild** (`imageUrl`) med `expo-image`, med avatarfärgen som bakgrund medan den laddar.
  2. **Genererad avatar:** platt färg ur `avatarPalette` (design.md §2) och **en** initial i vitt (`avatarInk`), 600, i samma storlekssteg som förut (`micro` under 32, `body` för små, `title1` från 64). Initialen är första bokstaven eller siffran i visningsnamnet, med versal; tecken som "@" och emoji hoppas över; namnet saknas: handle.
  3. **Personikonen** (`user` på `surfaceRaised`) för gäst (`anonymous`), eller när varken namn eller handle ger en initial.
- **Färg ur id, inte namn:** `avatarColorIndex(id, 8)` i `lib/avatar.ts` (FNV-1a 32 bitar modulo antalet färger). Byter någon visningsnamn byter avataren initial men inte färg. Enhetstest i `scripts/verify-avatar.ts` (körs av `db:verify`); ändras hashen byter alla användare färg.
- **Bara personer:** Hem-toppen (40), Profil (96), Profildetalj (96), Sparat → Följer (personrader) och kuratorchippet på samlingskort (20); även förhandsvisningen i "Gör profilen publik" (32). **Varumärken och butiker** (utan `personId`: `BrandLogo`s initialcirkel, `ProfileCard`) är neutrala som förut: `surfaceRaised` med initialerna i `textPrimary`. `ProfileCard` visar också personer i "Fler i din stil" och är ännu neutral där (ingen `Avatar`, inte med i brief 123).
- **Egen bild laddas upp (brief 133):** `components/auth/useAvatarMenu.ts` ger `open` (menyn: systemets action sheet på iOS, dialog på Android) och `busy`. Ingångar: avataren på Profil och raden Profilbild i Inställningar → Konto. Bara riktiga konton. Systemets beskärare (1:1), sedan 512 × 512 JPEG utan EXIF (`lib/avatarFile.ts`). Bilden visas direkt i alla egna avatarer; misslyckas det kommer den gamla tillbaka med en snackbar.
- **`busy`:** vit laddningsindikator på en svag dämpning (`overlay.avatarBusy`) medan bilden sparas.
- **Bilden går inte att hämta** (t.ex. nyss borttagen): färg och initial visas i stället.
- Ingen Gravatar.

## 30. Delade önskelistor (tillagt 2026-12-18, brief 137)
Alla i `components/wishlist/`. Texter enligt wireframes.md §11a–d. Tokens `wishlist` (`memberAvatar` 40, `quantityMax` 10, `noteMax` 140).
- **ShareWishlistStep** (`makeShareWishlistStep(collection)`): sheet "Dela önskelista", kort presentation. Första gången: texten, **Dela länk** (primary, systemets delning) och textlänken **Kopiera länk** (snackbar "Länken till **<lista>** är kopierad"). Med länk: Hantera delning med "Delad med N" / "Ingen har öppnat länken än", mottagarrader (`Avatar` 40, namn, ⋯ › Ta bort), Skapa ny länk och Sluta dela (bekräftelser). `TextLink` exporteras.
- **WishStep** (`makeWishStep(collection, productId, name)`, `formatWish`): sheet Önskemål med hjälptext överst (`body`, `textSecondary`), storlekspillar (bara vid fler än en, "Valfri" förvald), `QuantityStepper` 1–10 och Kommentar (140 tecken, räknare). Rubriker `label` i `textPrimary`; `spacing.xl` mellan grupperna, `spacing.sm` mellan rubrik och kontroll (2026-12-21). `formatWish` ger "M · 2 st · helst den mörka" (antal från 2, tomma värden utelämnas).
- **QuantityStepper:** minus, värdet (`headline`, tabellsiffror) och plus som `IconButton` (`tone="theme"`), inaktiva vid gränserna; `accessibilityRole="adjustable"`.
- **ReservationState:** läget per produkt under önskemålen: Ledig (**Reservera**, secondary compact), Reserverad av dig (bock, text, textknappen Ångra), Reserverad (text), antal över 1 ("1 av 3 reserverade", "Du har reserverat 2"). Med `onImage` (på kortet) bara knapparna Reservera och Ångra. Inget läge för produkter som inte säljs. Bara för mottagare.
- **ReservationOverlay** (2026-12-21): läget på kortets bild via `ProductCard.imageOverlay`. Helt reserverad av andra: `overlay.scrimSoft` över hela bilden, `gift` (24) och "Reserverad" (`label` 500, `overlay.onPhoto`) i mitten. Reserverad av mig: samma med `check` och "Du har reserverat". Delvis: etiketten "1 av 3 reserverade" (`caption`, pill i `overlay.scrimSoft`, som Nyhet-märket) nere till vänster. Fasta fotofärger, samma kontrast i båda teman. Ersätter nedtoningen (`dimImage` borttagen).
- **ReserveStep** (`makeReserveStep`, `useReservationActions`): sheet "Reservera <produkt>?" med önskemålen, `QuantityStepper` (bara när fler än en är lediga för mig) och texten om vem som ser reservationen. Svaren ok / taken / unavailable / denied blir snackbarer; läget läses om.
- **WishlistProductRow:** raden på Produktdetalj (param `wishlist` = listans slug): listans namn med `gift`, önskemålen och `ReservationState`.
- **GuestWishlist:** gästens läsläge (titel, "Önskelista av <namn>", **Logga in för att reservera**) med korten och önskemålen, en kolumn.
- **Kortet:** `ProductCardText` har en valfri önskemålsrad (`wish: { text, action }`, `caption`/`label` efter kortets storlek, `textSecondary`; `action` som understruken tryckbar text, t.ex. "Välj storlek"). `ProductCard` tar `wish`, `footer` (under textblocket, inte i S), `extraMenuItems` (först i menyn), `imageOverlay` och `wishlist`. Skärmen skickar dem per kort via `ProductList`s `cardExtras` (`CardExtras`), inte genom kortet självt.
- **TopBar:** `rightExtra` = en egen rund knapp till vänster om höger slot (utanför kapseln), högerknappens plats oförändrad. Används för Dela på den egna önskelistan, till vänster om ⋯; titeln i toppraden får då lika stor marginal på båda sidor.
- **FilterRow:** `leadingPills` (snabbval direkt efter Filter, utanför filtertillståndet; Ledig). **FilteredProducts:** `ownViewMode` (eget vyval med förval i stället för sessionens; delade listor `single`) och `refreshControl`.

## Öppna frågor — sammanfattat

1. `#ccc8c0` (ProductCard-pris) — ny färgtoken eller konsolidera till `textSecondary`?
2. Cirkel-knappars `borderRadius: 999`-konvention — föreslagen, ej bekräftat genomförd
3. ClusterCard — byggd, väntar på en sektion att monteras i (inte del av dagens Hem-ordning)
4. Profilsida — `ProfileCard` länkar dit, sidan finns inte byggd (se ia-karta.md)
5. Glassystemets exakta alfa-värde (avsnitt 9) — inte helt låst, senast runt 0,20–0,30
6. Hela glassystemet (avsnitt 9) och Hem-hero-hälsningen (avsnitt 10) är beslutade i design-iteration men **inte verifierade mot faktisk kod** — se `kroona_projektoversikt.md` avsnitt 4 för kodläge, som är okänt tills en färsk Claude Code-inventering görs
