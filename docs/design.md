# Kroona — Design

*Grunden för hur Kroona ser ut och byggs visuellt. Levande dokument: justera värden här först, sedan i koden. Senast: 2026-11-26.*

**Designprincip:** så modern och stilren som möjligt, och så Apple-nära som möjligt. Tydlig hierarki, generöst med luft, få färger, fotografin bär designen, native känsla och lugn rörelse. Referenser: Apple HIG, Spotify, Pinterest. I kod stödjer skillen `expo-native-ui` (Apple HIG-styling) detta. I granskning används en HIG-kontroll före demot.

**Status på varje rad:**
✅ **Låst** = beslutat i designarbetet · 🔵 **Grund** = best-practice-värde så att ingenting är tomt, justeras fritt · 🟡 **Öppet** = behöver beslut

Komponenternas former (korttaxonomi, SectionHeader, TopBar, TextTabs) ligger kvar i `designsystem.md` tills de flyttas hit. Det dokumentets färg-, typsnitts- och spacingavsnitt är ersatta av detta.

---

## 0. Riktning: Apple-ren ✅ (godkänd 2026-11-18)
Källa: Claude Design "Kroona Looken A" (hela setet, mörkt och ljust). Implementerat i brief 04; tabellerna i §2–§8 nedan matchar koden.

- **Ingen konstgjord knapphet eller brådska.** Lager och rabatter visas bara som källan anger dem (Daniel 2026-12-07, brief 114).
- **Ingen accentfärg.** Neutral gråskala, fotot är enda färgen. Guld `#B8965A` utgår.
- **Vald** = inverterad text/yta för pillar (mörk pill på ljust, ljus pill på mörkt). **IconButton vald** = fylld ikon (outline → fylld, som iOS), yta och färg oförändrade, med kort pop vid markering (2026-11-19). **Nedtryckt** = djupare yta + lätt nedskalning. **Inaktiv** = 35 % opacitet.
- **Hörn:** squircle (`borderCurve: 'continuous'` i RN) på alla rundningar utom cirklar och pillar.
- **Kanter:** kort toning + gradvis blur överst (bakom statusfält/Dynamic Island, något högre än den) och underst (bakom navigationen). Nav-ikoner låga, nära hemindikatorn. Komponent `EdgeFade`.
  - **Regel (Daniel, brief 82): ingen skärm har en hård kant överst.** Alla har `EdgeFade` topp, som Kategorivy och Produktdetalj. Aldrig `paddingTop` på skärmen så att innehållet klipps mot en rak linje.
  - **Toppen på skärmar under flikarna = Produktdetalj (Daniel, brief 84, ersätter brief 83:s fasta topp med solid bakgrund):** samma kantblur överst som Produktdetalj (`EdgeFade` `clear` med `statusTint`, höjd safe area + toppbar + 16, blur safe area + 14), ingen solid yta och ingen kant. **Tillbaka (och knappar till höger) ligger fast** i `TopBar` (glas). **Allt innehåll skrollar bakom**, även den stora rubriken (`screenTitle`), Arkivets pillar, Kategorivyns "Fråga AI" och Sökresultatets fält. **När den stora rubriken passerat under toppen tonar en liten rubrik in** centrerad mellan knapparna (`body` i `headline`-vikt, toning över 24 px fram till tröskeln), precis som titeln på Produktdetalj. Komponent `ScreenTop` (`components/ScreenTop.tsx`). Gäller Idéer, Arkiv, Alla kategorier, Kategorivy, Alla områden, Områdesdetalj, Notiser, Inställningar, Profil (namnet tonar in), Sökresultat (söktermen eller "Förslag från dialogen") och platshållaren; Produkt-, Samlings- och Partnerdetalj har samma mönster sedan tidigare. Flikarnas egna sidor (Hem, Följer, Hitta, Sparat) skrollar med rubriken under `EdgeFade` topp.
- **Spara = bokmärke** (brief 41, ersätter hjärtat; namnet "Sparade produkter" sedan brief 61, tidigare "Gillade produkter"): **tryck = snabbspar** till Sparade produkter (snackbar "**<produkt>** lades till i sparade produkter · Ändra", Ändra öppnar kortet; nytt tryck tar bort den: "**<produkt>** togs bort från sparade produkter"), **långt tryck = kortet "Spara i …"** (Sparade produkter överst + egna samlingar; när kortet stängs "**<produkt>** lades till i **<samling>** · Visa"). Samma på produktkortets meny, en-kolumnsflödets bokmärke och Produktdetalj. Bokmärket är fyllt när produkten ligger i Sparade produkter eller i någon samling. "Sparade produkter" är bara namnet på den generella samlingen och har också bokmärke. Långt tryck-meny på produktkort: Spara/Sparad (snabbspar) · Spara i … (`folder-add`, brief 79) · **Följ <märke>** / **Sluta följa <märke>** (brief 72: märkets namn, t.ex. "Följ Filippa K"; bara när märket har en profil, samma följ-lagring som företagsprofilen; långa namn kortas med ellipsis; bekräftas med följ-snackbaren, brief 73) · Dela (platshållare, snackbar "Delning kommer senare") · Visa liknande (öppnar Produktdetalj scrollad till Liknande, `scrollTo=similar`; bara när produkten har en Liknande-rad).
- **Typsnitt:** Google Sans Flex för allt ✅ (Daniel, 2026-12-09, ersätter Familjen Grotesk för rubriker).
- **Delight** ✅ (Daniel, 2026-11-18): appen ska kännas rolig, med små oväntade saker som händer (rörelse, haptik, överraskningar). Följer med genom hela bygget. Lugnt och sansat gäller fortfarande: inget blinkar, inget spelas av sig självt. Idéer samlas i idebanken tills de prioriteras.
- **Glas över foto i ljust tema är ljust** (ändrat 2026-11-18, ersätter "fasta overlayer i båda teman" för glas; scrim är fortsatt fast).

| Token | Mörkt | Ljust |
|---|---|---|
| `bg` | `#15171B` | `#F5F6F8` |
| `surface` | `#1F2227` | `#FFFFFF` |
| `surface2` | `#2A2D33` | `#E9EBEE` |
| `pressed` | `#353840` | `#DCDFE3` |
| `text` | `#F5F6F8` | `#15171B` |
| `mute` | `#9298A2` | `#686E78` |
| `line` | `rgba(255,255,255,.10)` | `rgba(21,23,27,.10)` |
| `sep` | `rgba(255,255,255,.07)` | `rgba(21,23,27,.07)` |
| `placeholder` | `#24272D` | `#E2E5E9` |
| `glass` | `rgba(42,45,51,.72)` | `rgba(255,255,255,.72)` |
| `glassLine` | `rgba(255,255,255,.14)` | `rgba(21,23,27,.10)` |
| `scrim` | `rgba(8,9,11,.40)` | `rgba(21,23,27,.12)` |
| `menu` | `rgba(44,46,52,.80)` | `rgba(255,255,255,.82)` |

Radier: bildkort/lista/meny 14 · samlingskort 16–18 · jämförelse 18 · pill 17 (34 hög) · knapp/glasknapp 22 (44) · sökfält 25 (50) · bubbla 20 (6 nere höger) · varumärke cirkel. Kantblur: 8 px max, tre lager (20 / 50 / 100 %) med mask.

**Hållbarhet visas neutralt** (ingen grön/röd). `success` används av snackbarens plusmärke (brief 130, §8h). `warning`/`successSubtle` finns kvar i temat bara för att Hitta (`warning`), CardShowcase och ClusterCard använder dem. Städas när de filerna tas bort.

**Kvar att avgöra:** ljust glas över ren yta (syns knappt), solid scrim i botten i ljust, Spara-knappens storlek på små kort, om översta toningen i Expo Go är iOS 26 native scroll-edge.

## 1. Princip: två lager
1. **Grundtokens** är råa värden (`#15171B`, `16`). De används bara inuti temat.
2. **Semantiska tokens** är roller (`bg`, `textPrimary`, `pressed`). Komponenter använder bara dessa.

Då byts tema, märkesfärg eller typsnitt på ett ställe. Ingen hex, fontstorlek eller spacing-siffra skrivs i komponenter eller skärmar (undantag: lokala optiska justeringar, med kommentar).

## 2. Färg ✅ (Apple-ren, §0)
Kodens rollnamn behölls i brief 04. Kolumnen "§0" visar vilket §0-namn rollen motsvarar.

| Roll i koden | §0 | Mörkt | Ljust |
|---|---|---|---|
| `bg` | `bg` | `#15171B` | `#F5F6F8` |
| `surface` | `surface` | `#1F2227` | `#FFFFFF` |
| `surfaceRaised` | `surface2` | `#2A2D33` | `#E9EBEE` |
| `pressed` | `pressed` | `#353840` | `#DCDFE3` |
| `textPrimary` | `text` (även yta för vald) | `#F5F6F8` | `#15171B` |
| `textSecondary` | `mute` | `#9298A2` | `#686E78` |
| `textTertiary` | `mute` (§0 har två textnivåer) | `#9298A2` | `#686E78` |
| `border` | `line` | `rgba(255,255,255,.10)` | `rgba(21,23,27,.10)` |
| `sep` | `sep` | `rgba(255,255,255,.07)` | `rgba(21,23,27,.07)` |
| `placeholder` | `placeholder` | `#24272D` | `#E2E5E9` |
| `menu` | `menu` | `rgba(44,46,52,.80)` | `rgba(255,255,255,.82)` |
| `scrim` | `scrim` (bakom lyft meny) | `rgba(8,9,11,.40)` | `rgba(21,23,27,.12)` |
| `sheetScrim` | `sheetScrim` (bakom helskärms-sheet, ovanpå blur) | `rgba(8,9,11,.88)` (brief 80, var .72) | `rgba(245,246,248,.90)` (brief 80, var .80) |
| `success` / `warning` / `successSubtle` | — | `#4A9E5C` / `#C08A4A` / `#0C1A0E` | `#2F7D43` / `#8A5A1C` / `#E4F1E7` |
| `danger` | — | `#F5554D` (5,4:1 mot `bg`, 4,8:1 mot `surface`, 3,3:1 mot vitt, 4,1:1 mot `surfaceRaised`: där bara grafik, inte brödtext; `#FF6159` före brief 130) | `#C8231A` (5,2:1 mot `bg`, 5,7:1 mot `surface`) — brief 91: notispricken vid olästa, fel och destruktiva val; sedan brief 130 även snackbarens minusmärke (vitt tecken). AA för text och grafik i båda teman. |

**Ingen accent.** `accent`, `accentText`, `onAccent` och `cta`/`onCta` är borttagna. Vald = `textPrimary` som yta och `bg` som text.

**Profilbild som sparas** (brief 133): `overlay.avatarBusy` `rgba(14,16,20,0.32)` över bilden, med vit laddningsindikator. Samma i båda temana.

**Personavatarer** ✅ (brief 123, Daniel 2026-12-14, variant E på canvasen "Avatarer – ljust/mörkt"): `avatarPalette` i `theme/colors.ts`, samma i båda temana, åtta platta och dämpade färger med en vit initial (`avatarInk`): `#5B7FA6` `#628E6E` `#B07A5A` `#8A6FA8` `#9E7C46` `#548C8C` `#A8687A` `#7A8794`. Alla bär vit text för stor text (3,6–4,3:1, AA stor text; ingen når 4,5). Det är **det enda stället med färg utanför innehållet**, med motiveringen att användare är innehåll. Färgen väljs ur användarens id, inte namnet (se `designsystem.md` §29). Varumärken och butiker har ingen färg.

**Kontrast:** `mute` på `bg` ger 6,2 (mörkt) och 4,75 (ljust), båda AA.

**Scrim på foto är fast och identisk i båda teman** ✅ (glas på foto följer däremot temat, se §3): scrim enligt `scrimStops` nedan, mjuk och lång utfasning. Hero-rubriker på foto är det enda medvetna AA-undantaget. Knappar, pillar och priser ska alltid klara AA.

| Overlay-token | Värde (båda teman) | Status |
|---|---|---|
| `scrimStops` (hero- och partnerkort, toning till solid botten) | `rgba(14,16,20)` med alfa 0 / .56 / .75 / 1 vid 0 / .4 / .65 / 1 | 🔵 |
| `scrimSoft` (knapp/badge på foto) | `rgba(14,16,20,.6)` | 🔵 |
| `onPhoto` / `onPhotoSecondary` (text på scrim) | `#FFFFFF` / `#C4C4C4` | 🔵 |
| `photoFade` (kantblur över foto, topp) | `rgba(0,0,0,.4)` → 0 | ✅ |

**Ytan längst bak (Daniel, brief 132):** aldrig vitt i mörkt tema. Allt som kan skymta bakom en skärm, ett lager eller en bild har `colors.bg` för aktivt tema: rotvyn, navigationens tema och systemets fönster. `components/SystemAppearance.tsx` sätter fönstrets färg och låter tangentbord, systemdialoger och webbläsaren i appen följa appens tema i stället för telefonens. Före JS (brief 146): startbilden följer telefonens läge (ljus bakgrund `#F5F6F8` med mörk logga i ljust läge, `#15171B` med ljus logga i mörkt), och förvalt tema är System, så att första vyn har samma läge som startbilden. `app.json` har ingen fast `backgroundColor` längre: utan den är rotvyn på iOS svart i mörkt läge och vit i ljust (`systemBackgroundColor` i React Native, `ExpoSystemUIModule`), och sedan sätter `SystemAppearance` `colors.bg`. En yta som fotograferas (korstoningen vid färgbyte) ska ha egen bakgrund: jpg saknar genomskinlighet.

## 3. Glas ✅ (Apple-ren, §0)
Följer temat. Tre toner i `components/Glass.tsx`: `theme` (över innehåll), `photo` (direkt på foto, följer temat sedan 2026-11-18), `plain` (över ren yta).

| Egenskap | Mörkt (`glass`) | Ljust (`glass`) | Foto mörkt (`darkPhotoGlass`) | Foto ljust (`lightPhotoGlass`) |
|---|---|---|---|---|
| Fyllning | `rgba(42,45,51,.28)` | `rgba(255,255,255,.20)` | `rgba(20,22,26,.34)` | `rgba(255,255,255,.20)` |
| Kant (1 px, en linje) | `rgba(255,255,255,.14)` | `rgba(21,23,27,.10)` | `rgba(255,255,255,.24)` | `rgba(255,255,255,.60)` |
| Innehåll | `#F5F6F8` | `#15171B` | `#FFFFFF` | `#15171B` |
| Blur / saturate | 20 / 160 % | 20 / 160 % | 20 / 160 % | 20 / 160 % |
| Tint (expo-blur) | `systemThinMaterialDark` | `systemThinMaterialLight` | `systemThinMaterialDark` | `systemThinMaterialLight` |

**Opacitet (brief 06, Daniels kriterium):** lägsta fyllning som klarar text ≥ 4,5:1 och ikoner ≥ 3:1 mot de ljusaste och mörkaste produktfotona (inte helt svart/vitt), med iOS-materialets tint som extra stöd, golv 0,20 och utan att höja något. Temaglas bär ikoner (ikonkrav), foto-glas bär pillar (textkrav). Mörkt foto-glas står kvar på taket 0,34: fyllningen ensam ger 4,2:1 mot det ljusaste fotot, resten bärs av tinten och bedöms på enhet. 🟡

Vald glaspill är inverterad mot glaset: glasets innehållsfärg som yta, `bg` som text (mörkt tema ljus yta, ljust tema mörk yta, även på foto). IconButton på glas visar i stället fylld ikon.

**Rundning på glas:** blur-lagret, fyllningen och kanten får var sin radie, kanten är ett eget lager, och radien kläms till halva höjden. Annars klipps inte blurren av förälderns runda hörn på iOS (raka kanter). Inaktivt glas tonas inuti glaset, inte på blurrens förälder.

`expo-blur` tar intensitet, inte radie: blur 20 ≈ intensity 50. Saturate saknas (närmast är BlurViews tint). 🟡 Ljust glas över ren yta (`plain` i ljust tema) använder `surface` + `line` utan blur tills frågan är avgjord.

**Kantblur (`EdgeFade`):** max 8 px i tre lager (20 / 50 / 100 %), vart och ett med gradientmask (maskstopp 0–20→55 %, 0–40→80 %, 0–60→100 %), plus toning mot `bg`: topp alfa .80 / .50 / 0, botten .96 / .80 / 0. Höjd topp = safe area + 14 (≈ 68), botten 128. Kräver `@react-native-masked-view/masked-view`.

**Toppen på sidor med bild överst** ✅ (2026-11-26, Produkt-, Partner- och Samlingsdetalj): `EdgeFade` variant `clear` (samma blurlager och styrka, ingen tonad övergång mot `bg` över bilden) med `statusTint`. **Statusfältstint, bara mörkt läge** (vit statustext): `overlay.statusBarTint` = ink900, toppvärde `alpha` 0,32, som gradient över `edgeBlur.statusTint.length` 2,5 × statusfältets höjd med stopp `locations` 0 / 0,2 / 0,45 / 0,65 / 0,82 / 1 och `strength` 1 / 1 / 0,7 / 0,35 / 0,12 / 0 (full styrka där statustexten står, sedan ease-out till 0). Uppmätt mot den ljusaste bilden (Black Studio Sneaker) ger vit statustext minst 3,20:1. Ljust läge: mörk statustext, ingen tint. Blurlagrens masker tonar redan ut mjukt, ingen kant.

**Kontextmeny (långt tryck):** lager ovanför appen (ingen Modal), gest från kortet med dra-för-att-välja. Bakgrund lätt blur (intensity 30, ca hälften av referensens 18) + `scrim`, lyft kort skala 1,04 med radie 16 och skugga `lift`, meny 250 bred, rader 46, `menu`-yta med blur 40 (intensity 90) och `glassLine`-kant. **Rad (brief 61):** ikon 20 (`iconSize.md`) till **vänster**, `spacing.sm` till texten (`body`, `textPrimary`). Spara `bookmark` (fylld när sparad), Spara i … `folder-add` (brief 79, tidigare "Spara i samling"), Följ/Sluta följa `user-add` (sedan brief 67: företag `company-add`/`company-check`, person `user-add`/`user-check` efter läge; samlingar och områden `user-add`), Dela `share`, Visa liknande `images` (brief 73, tidigare `layers`). **Produktkortets val (brief 72):** Följ heter "Följ <märke>" / "Sluta följa <märke>" och visas bara när märket har en profil; Dela ger platshållarsnackbaren; Visa liknande öppnar Produktdetalj scrollad till Liknande och visas bara när raden finns. Rader med långa namn kortas med ellipsis (en rad). **Navigeringsrader** (Öppna) har `chevron-right` kvar till **höger** och en tom ikonplats till vänster, så att texten linjerar med de andra raderna (`ContextMenuItem.navigation`). **Gäller även samlings-/varumärkeskort** (`PartnerCard`, brief 30): menyval Följ/Sluta följa (befintlig följ-lagring) · Öppna · Dela (platshållare, snackbar i Fas 0). Kopian är kortets bild med namn/antal och radie `radius.collection` (18, samma som kortet). Följ-knappen (+/✓) på korten är borttagen; ingen synlig följ-indikator på kortet, läget syns i menyn och på detaljsidan. **Följ via meny bekräftas med snackbar (brief 73):** se §8h.

## 4. Typografi
Ett typsnitt: Google Sans Flex ✅ (Daniel, 2026-12-09, brief 120; Familjen Grotesk utgår). Typsnittet ska inte ha en egen identitet: formen kommer från hur det används. Statiska vikter 400, 500 och 600, ett fontfamilj-namn per vikt (inga variabla axlar i RN). Kan bytas genom att ändra typografitokens, utan att komponenter berörs.

**Regel:** hierarkin bärs av storlek, inte vikt. Rubriker sätts i 500, aldrig bold eller heavy som standard; stora steg får tät spärrning (tracking, px). Samma typsnitt i appen och portalen (§12).


**Undantag från regeln** (brief 122, Daniel 2026-12-14, ett prov som bedöms på enheten):
- **Text på foto får 600** för läsbarheten: titlarna på bildkort (`EditorialCard`: samlingskort, områdeskort, kategorikort i Kategorivyn och Hitta, idé- och mixkort) via `editorialLarge`/`Medium`/`Small` och `displayOnPhoto`. Det är ett uttalat undantag, ingen ny standard för rubriker. En stil som används både på foto och på ren yta ändras inte; den får en egen fotovariant (som `displayOnPhoto` för `display`).
- **Priset får 600** (`price`), eftersom det är data att skanna och inte en rubrik. "kr" ärver prisets vikt. Produktnamnet står kvar på 400.
- **Produktnamn** på produktkort har egna tokens med tätare radhöjd än `body`: `productName` 15/19 (små kort) och `productNameLarge` 17/21 (stora kort). `body` är oförändrad 15/22.
| Stil | Typsnitt | Vikt | Storlek / radhöjd | Tracking | Status |
|---|---|---|---|---|---|
| `display` | Google Sans Flex | 500 | 34 / 38 | −0,8 | ✅ |
| `title1` | Google Sans Flex | 500 | 26 / 30 | −0,5 | ✅ |
| `title2` | Google Sans Flex | 500 | 20 / 24 | −0,3 | ✅ |
| `greeting` | Google Sans Flex | 500 (brief 122; 400 i brief 120) | 28 / 32 | −0,6 | ✅ |
| `screenTitle` | Google Sans Flex | 500 | 28 / 32 | −0,6 | ✅ |
| `headline` | Google Sans Flex | 500 | 17 / 22 | 0 | ✅ |
| `body` | Google Sans Flex | 400 | 15 / 22 | | 🔵 |
| `label` | Google Sans Flex | 500 | 13 / 18 | | 🔵 |
| `caption` | Google Sans Flex | 400 | 12 / 16 | | 🔵 |
| `micro` (täta kortetiketter, badges, overline) | Google Sans Flex | 500 | 10 / 14 | | 🔵 |
| `price` | Google Sans Flex | 600 (undantag, brief 122) | enligt kontext | 0 | ✅ format |
| `editorialLarge` / `Medium` / `Small` (titel på bildkort, bara på foto) | Google Sans Flex | 600 (undantag, brief 122) | 20/24, 18/22, 16/20 | | 🔵 |
| `displayOnPhoto` (stora samlingskort på foto) | Google Sans Flex | 600 (undantag, brief 122) | 34 / 38 | −0,8 | 🔵 |
| `productName` / `productNameLarge` (produktnamn på produktkort) | Google Sans Flex | 400 | 15 / 19, 17 / 21 | | 🔵 |

**Prisformat** ✅: `1 490 kr`, "kr" direkt efter siffran på samma rad och cirka 70 % av prisets storlek. **Betyg** ✅: ikon före värde, `★ 4,8 (312)` och `🍃 4,2`. Raden radbryts aldrig: får den inte plats på ett smalt kort utelämnas antalet omdömen (brief 60). Produkter utan betyg visar bara hållbarhet (stjärnan är kontur, som lövet, brief 61). **Produktdetalj** (brief 62, ersätter raden "Betyg" i faktalistan från brief 60): betyget står direkt under namn och pris, `star` 12 (kontur) + "4,6" (`caption`, `textSecondary`) + "(128 omdömen)" (`textTertiary`), samma dämpade stil som på kortet; ingen rad utan betyg, inte tryckbart. Faktalistan under Hållbarhet har bara hållbarhetsfakta.
**Stora titlar på kort utan logotyp** ✅ (uppföljning brief 63, 2026-11-26): samlingskort (`EditorialCard` stort, `prominentTitle`) använder `displayOnPhoto` 34/38 (600, brief 122) med `display`s spärrning (−0,8, brief 120; tidigare 700 med −0,5), högst två rader, mjuka bindestreck (`lib/softHyphenate.ts`). Små kort (områden) använder `editorialSmall` 16/20, bryts bara mellan ord, ingen avstavning, ingen ellipsis; titeln växer uppåt från undertiteln.
Textstorlek skalas med systemets inställning för text, och layouten måste tåla det. 🔵

Referensen "Kroona Looken A" använder några storlekar utan egen stil (pill 14/500, flik och knapp 15/500, kortetikett 13/400, navigation 10,5/500). Koden använder närmaste stil (`label`, `caption`, `micro`) tills de eventuellt läggs till. 🟡

## 5. Spacing (4-punktsskala)
Alla nuvarande värden i appen passar in.

| Token | px | Används till (nu) |
|---|---|---|
| `xs` | 4 | etikett → text |
| `sm` | 8 | `gutter` mellan kort |
| `md` | 12 | rubrik → innehåll |
| `lg` | 16 | `screenMargin` |
| `xl` | 24 | 🔵 |
| `xxl` | 32 | sektionsavstånd |
| `xxxl` | 48 | 🔵 |

Layout sker med `gap`, aldrig `marginRight` eller `marginBottom` på enskilda kort ✅. Minsta tryckyta 44 × 44 🔵. Ikonstorlekar 20 och 24 🔵.

## 6. Radie ✅ (Apple-ren, §0)
| Token | px | Används till |
|---|---|---|
| `tile` | 10 | täta flerbildsgrid (ProductCard S) |
| `control` | 12 | raka knappar och fält |
| `card` | 14 | bildkort, grupperad lista, meny |
| `lifted` | 16 | lyft kort i kontextmeny, flödesbilder |
| `collection` | 18 | samlingskort, jämförelse |
| `bubble` | 20 | chattbubbla (6 nere höger) |
| `editorialLarge` | 22 | redaktionellt kort, stor stående (brief 43; 24 → 22 i brief 51) |
| `editorialMedium` | 20 | redaktionellt kort, liggande och kollagekort (brief 43) |
| `editorialSmall` | 16 | redaktionellt kort, liten stående och mixkort (brief 43) |
| `full` | 999 | pillar (34 hög) och cirklar (glasknapp 44, sökfält 50, varumärke) |

**Squircle:** alla rundningar utom cirklar och pillar har `borderCurve: 'continuous'`.

## 7. Elevation
Mörkt tema: ingen skugga, djup uttrycks med `surface`-steg och `border`. 🔵 Undantag i båda teman: `lift` (`0 30px 70px`, alfa .55 mörkt / .22 ljust) för lyft kort och `menu` (`0 20px 50px rgba(0,0,0,.25)`).
Glasknappar (IconButton på glas, TopBar-kapseln) har subtil skugga `glassButton` på ett yttre lager (Glass klipper): mörkt `0 1px 3px rgba(0,0,0,.18)`, ljust `0 2px 8px rgba(21,23,27,.14)` (brief 15). Ljust tema (`boxShadow`-strängar) 🔵: `card` `0 1px 2px rgba(20,24,29,.06)` · `raised` `0 4px 12px rgba(20,24,29,.10)` · `overlay` `0 8px 24px rgba(20,24,29,.18)`.

## 8. Rörelse
*Lugnt och sansat: kontrollerad rörelse, inget som blinkar eller spelar av sig självt.* ✅

| Token | Värde | Status |
|---|---|---|
| `fast` / `base` / `slow` | 150 / 250 / 400 ms | 🔵 |
| Easing | `cubic-bezier(0.2, 0, 0, 1)` | 🔵 |
| Spring (gester, sheets) | damping 20, stiffness 220, mass 1 | 🔵 |
| Nedtryckt | `pressed`-yta + skala 0,96 (navigation 0,92). Text-flik: opacitet 0,55. Kort (produkt-, samlings-, varumärkes- och profilkort, en implementation: `hooks/useCardPress`, brief 31): ingen opacitet, bara krympning i pixlar, `1 − pressInsetPx (4) / bredd`, klämt till `pressScaleMin`–`pressScaleMax` (0,975–0,99) | ✅ |
| Inaktiv | opacitet 0,35 | ✅ |
| Långt tryck | 450 ms, lyft skala 1,04 (S och M) och 1,02 (L), alltid större än originalet; ryms den inte flyttas den inåt, krymps aldrig | ✅ |
| Tryck (`pressIn` / `pressOutSpring`) | in 90 ms ease-out, ut fjäder damping 14, stiffness 320, mass 0,6. Skala och ytbyte animeras med native driver. Reduce motion: bara ytbytet. Ingen haptik på vanliga tryck | ✅ |
| Kontextmeny | spring damping 18, stiffness 260, mass 1 (in, ut utan översvängning). Kopian har originalets storlek och radie och lyfts med transform; originalet är dolt medan menyn är öppen och byts tillbaka i samma frame. Menyn växer från 0,6 och glider 12 px från kortet. Bakgrund tonar 150 / 180 ms. Reduce motion: bara toning | ✅ |
| Haptik (meny) | lätt vid öppning, `selection` vid radbyte, `success` vid val | ✅ |
| Haptik (komponenter) | `haptic.light()` vid tryck på IconButton och Pill, `haptic.selection()` vid flikbyte i TextTabs. Inte på kort, nav-flikar eller inaktiva element. Samlad i `utils/haptic.ts` (kan stängas av där) | ✅ |
| Fliktoning (`tabFade`) | 160 ms: text mute → text, understrykning tonar in och växer från 0,6. Reduce motion: direkt byte | ✅ |
| Pop (`popScale`) | IconButton vald: 1 → 1,15 (90 ms) → 1 med fjäder. Bara vid markering, inte med reduce motion | ✅ |
| Ny hämtning i produktlistor | Medan ett nytt resultat hämtas efter filter- eller sorteringsbyte tonas korten till `motion.refreshingOpacity` (0,5) på `motion.duration.fast`, och resultatraden visar en liten aktivitetsindikator i stället för antalet. Inte vid första sidan (skelett) eller nästa sida. Slutlig form tas med shimmer i designtråden (brief 95; skelettets shimmer finns sedan brief 107, toningen vid ny hämtning är oförändrad) | ✅ |
| Shimmer på skelettet (`motion.shimmer`, brief 107) | Ett ljusare band (`colors.placeholderShimmer`: vit 5 % mörkt, vit 55 % ljust, gradient från genomskinligt) sveper diagonalt (20°, 140 brett) över skelettets block på 1 400 ms, paus 600 ms, upprepas. En klocka på UI-tråden och bandet i skärmkoordinater, så alla block har samma fas. En implementation: `SkeletonBlock` i `components/LoadState.tsx`. Minska rörelse: ingen svepning, blocken pulserar i opacitet 1 → 0,6 → 1 (1 100 ms per halva) | 🔵 |
| Äldre komponenter | opacity 0,8 tills de görs om | 🔵 |
| Reduce motion | respekteras alltid | ✅ krav |

## 8b. Produktdetalj (brief 13)
Byggd i `app/product/[id].tsx` med delar i `components/product/` (SaveButton, FactList, OfferRow) och den delade `Snackbar` (brief 33, ersatte `Toast`).
- **Topp (brief 15, ersatt 2026-11-26: bara blur + statusfältstint, se §3):** en enda `EdgeFade` i temats toning hela vägen (ljus i ljust tema, även över hero; ingen foto-toning). Toningen är safe area + 44 + 2 × 8 + 16 hög och täcker titelraden; blurzonen är kort, safe area + `edgeBlur.topExtra` (≈ 68). Statusfältet följer temat, inget byte vid scroll. Glaset har en ton (`photo`). Titeln tonar in med scroll.
- **Hero** 4:5 full bredd. **Märke** `label`/mute, **namn** `title1`. **Pris** "X kr", med "Från" före bara när de aktiva erbjudandena har olika priser (brief 131, samma regel på korten), i `price` med `title2`-storlek, "kr" i `label`. **Spara** (justering efter brief 68): rund glasknapp 44 med bara bokmärket (`IconButton`, samma som toppens tillbaka/dela, tonen `theme`), på namnraden, överjusterad med namnet och mot högermarginalen; namnet radbryter före knappen (`components/product/NameWithSave.tsx`, samma som stora produktkort). Fyllt när sparad någonstans (brief 41), etikett "Spara"/"Sparad". Tryck = snabbspar, långt tryck = kortet "Spara i …". **Textblocket** märke, namn, pris och betyg med `spacing.xs` mellan raderna, utom namn → pris `spacing.md` (knappens överhöjd hänger ned bredvid priset och gör inte raden högre); "Hållbarhet" `spacing.xl` under, övriga sektionsrubriker `spacing.xxl`.
- **Listor:** grupperade (radie `card`, `surface`, `sep`-linjer), faktarader minst 44, erbjudanderader minst 64 med initialcirkel 36, namn `body` 500, detalj `label` 400 mute, pris `body` 600. Tryck tonar den tryckta delen till `pressed`.
- **Butikskortet, kompakt (brief 119, ersätter det ihopfällda kortet från brief 117; godkänd av Daniel 2026-12-09 i canvasen [Kroona – butiksraden på Produktdetalj](https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo), artboards "Kompakt – ljust" och "Kompakt – mörkt"):** en rad, allt vertikalt centrerat. Padding 12 upptill och nedtill, 12 till vänster om chevron-knappen och 16 till höger (`spacing.md`/`spacing.lg`). Chevron-knappen som förut; till vänster logotypen och 6 under den (`offerRow.logoGap`) butiksbetyg (`star` 12) och hållbarhetsindex (`leaf` 12) med " · " emellan, inget annat. Till höger en tät grupp: priset (17/600, "kr" mindre) och 2 under (`offerRow.noteGap`) all extra information på en rad, högerställd, med " · " emellan i ordningen lager (brief 116) · begagnat · skick · auktion · frakt, t.ex. "Begagnat · Nyskick", "Få kvar · Fri frakt", "Slut i lager · + frakt". Gruppen följer inte raderna till vänster. Ryms raden inte (högst `offerRow.noteMaxWidth` 160) behålls lagret och resten kortas med ellipsis, ingen radbrytning. **Ingen ikon för extern länk** efter priset (Daniel 2026-12-09); tillgänglighetsetiketten "Köp hos <butik>, <pris>" ligger kvar. **Logotypen:** i ljust läge ingen platta, logotypen direkt på kortet, vänsterställd i en ruta 92 × 28 (`offerRow.logoWidth`/`logoHeight`) med samma optiska yta som plattan i brief 118 (1 082 px²). **Mörkt läge (brief 121, ersätter den fasta plattan 104 × 32 från brief 119): logotypen har samma storlek i båda temana; i mörkt läge läggs bara plattan till runt den.** Logotypen räknas i samma ruta 92 × 28 med samma målyta (Filippa K 42 × 26, H&M 41 × 26, Lindex 79 × 14, Nordic Nest 51 × 21, Royal Design 92 × 12). Den ljusa plattan (`overlay.logoPlateLight`, radie `radius.tile`) sluter tätt kring den: bredden logotypen + 6 per sida (`offerRow.platePaddingX`; Filippa K 54, H&M 53, Lindex 91, Nordic Nest 63, Royal Design 104), höjden fast 36 för alla (`offerRow.plateHeight`, rutans 28 + `offerRow.platePaddingY` 4 uppe och nere), logotypen centrerad. Plattan är vänsterställd där logotypen står i ljust läge, med betyg · index `logoGap` under. Namn utan logotyp enligt brief 118: i ljust läge utan platta, i mörkt läge på samma platta med bredden efter texten (högst 104). Den utfällda delen nedan är oförändrad.
- **Butikskortet (brief 117, ersätter radens utseende från 115–116; godkänd design i canvasen [Kroona – butiksraden på Produktdetalj](https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo), artboards "Köp hos – ihopfällt" och "Utfällt B – lista med ikoner"; det ihopfällda kortet ersatt av brief 119 ovan):** varje erbjudande är ett eget kort (`surface`, `radius.card`, ingen kant, padding 16), 8 mellan korten, i både Köp hos och Finns begagnad hos. Rad 1, centrerad i höjd: chevron-knappen (32, träffyta 44, `surfaceRaised`, `chevron-down` 16, vrids 180° öppen), logotypplattan 112 × 40 (radie `radius.tile`) och priset till höger (17/600, "kr" mindre) med `link-external` 14. Rad 2 under plattan: butiksbetyg (`star` 12 + värde, DUMMYDATA), hållbarhetsindex (`leaf` 12 + värde eller "Ej redovisat"), Begagnat, skick och Auktion; under priset, högerställt, lager före frakt (brief 116). `caption`, `textSecondary`. Plattan följer regelverket för butikslogotyper (brief 118, `designsystem.md` §18): alltid ljus (`overlay.logoPlateLight`) utan kant, inre luft 10/6, logotyperna beskurna och skalade till samma optiska yta, vita enfärgade logotyper ritade mörka (`overlay.logoPlateInk`), utan logotyp namnet i versaler (`label` 600) på en rad som krymper till 11 px och sedan kortas med ellipsis. Hela kortet köper utom chevron-knappen; långt tryck: Följ/Sluta följa och Visa butikens sida. Utfällt, under en hårlinje: en lista med ikon (20, egen kolumn) och text (14/20, `spacing.md` mellan raderna), bara det som har data: leverans (`truck`, fraktexten) · lager (`package`) · butiksbetyg ("Butiksbetyg 4,6 av 5 (1 240 omdömen)") · hållbarhet ("Hållbarhetsindex 4,2 av 5" som öppnar "Så räknar vi", eller "Hållbarhet ej redovisat. Butiken har inte redovisat sin hållbarhet hos Kroona än."). Retur och betalning visas när data finns. Sist, under en hårlinje, navigeringsraden "<Butik> i Kroona ›". Ingen knapp till butiken. Inga rubriker eller indrag: listan börjar vid kortets vänsterkant. Pristrend bara som text när prishistorik bevisar den (plats lämnad).
- **Inkl. frakt (brief 115):** ovanför den första erbjudandelistan "Sorterat på lägsta pris" (`caption`, `textSecondary`) och till höger växeln "Inkl. frakt" (`Toggle`) med etiketten "Inkl. frakt" (`label`) till vänster om den (pillen från brief 117 är återställd till växeln, Daniel 2026-12-08), sparad lokalt för alla produkter. På: priset är pris + känd frakt (fri = 0), listan sorteras på det och texten blir "Sorterat på lägsta pris inkl. frakt"; okänd frakt visar varans pris med "+ frakt" och sorteras efter de kända. Gäller nya och begagnade erbjudanden (begagnat per tjänst). **Slut i lager sorteras sist** i sin lista (brief 116), oavsett pris och "Inkl. frakt", inom slut-gruppen samma ordning; okänt lager räknas inte som slut. Ordningen är neutral och visas öppet.
- **Finns i N färger (brief 114):** direkt under pris och betyg, före Hållbarhet. Rubrikrad **"Färg · <namn>"** (brief 131, ersätter "Finns i N färger"; `label`, "Färg" i `textSecondary` och namnet i `textPrimary`; namnet är variantens färg ur butikens fil och byts med valet; saknas det står bara "Färg" ovanför rutorna; visas även med en enda färg, då utan rutor, men inte alls om även namnet saknas) och en rad runda miniatyrer (44, tumnageln, 1 px `imageEdge`) av modellens färger, i modellens fasta ordning (slug, samma på alla färger, brief 117), den aktuella markerad där den står med en ring på 2 px i `textPrimary` med 2 px luft (`colorSiblings`); raden skrollar så att den aktuella syns. Raden skrollar i sidled ut till skärmkanten, `spacing.sm` mellan bilderna. Etikett: färgnamnet ur datan ("Svart, vald"). Tryck på en annan färg byter produkten på samma skärm (`setParams`, tillbaka går dit man kom ifrån), `selection`-haptik, ingen zoom, korstoning mellan den gamla och den nya produkten utan att passera bakgrunden (brief 115: en ögonblicksbild av den gamla tonas ut över den nya, `motion.duration.base`; Minska rörelse: direkt byte). Inget vitt blink (brief 117): den nya produktens bild förladdas före bytet (högst `motion.swapPrefetchMs`) och heron ritas utan intoning efter bytet. Visas bara när modellen har minst två produkter som säljs. Bilder, inte färgprover.
- **Liknande:** horisontell rad med ProductCard M, 140 bred, bild 176. "Visa fler ›" till höger om rubriken (`SectionTitle` `cta`, som hyllorna) öppnar listvyn "Liknande <namn>" (brief 131).
- **Snackbar** (ersatte toasten, brief 33): se §8h.
- **Avvikelser från referensen (egna):** sidmarginal 16 (referens 20) · typstorlekar närmast token (märke 13 mot 15, namn 26 mot 25, pris 20 mot 22, rubriker 20 mot 19) · Liknande-korten visar också namn och betyg (ProductCard M) · toppens toning växlar vid en tröskel i stället för kontinuerligt.

## 8c. Rörelse: hierarki ✅ (godkänd på enhet 2026-11-19)
- **Princip:** man tar sig visuellt ner och upp i hierarkin. Går man djupare zoomar bilden från källelementet (kortbilden) till detaljvyn, och informationen under tonas in sist. Tillbaka är samma rörelse baklänges, till exakt det kort man öppnade från. Flikbyten har ingen zoom.
- **Stängning:** swipe ned överst i innehållet följer fingret (hela skärmen, telefonens hörnradie via `radius.screenDynamicIsland`/`screenNotch`) och går att avbryta genom att dra upp. Stänger vid släpp efter ca 20–25 % av skärmhöjden i lugnt tempo (`motion.dismissVelocityImpact` = 1,0; biblioteket stänger när förflyttning + hastighet × impact > 0,5). Kantswipe från vänster i en 24 px remsa (`motion.dismissEdgeWidth`). Högersvep mitt på skärmen stänger inte. Scroll har normal studs; gesten tar bara över överst (`Transition.ScrollView`). Produktlistorna i Samlings- och Partnerdetalj (FlashList) renderar samma `Transition.ScrollView` som skrollvy (`TransitionScrollComponent` i `components/ProductList.tsx`, brief 125), så att bibliotekets gest sitter på den riktiga skrollvyn. Med `createTransitionAwareComponent(FlashList)` hamnade den på FlashLists yttre View och tappade beröringen, och då tog stäng-gesten varje drag nedåt.
- **Djup:** bara ETT steg bakom syns (föregående skärm, dämpad och skalad). Skärmar med två eller fler ovanför döljs (`withDepthVisibility`, explicit opacitet 0/1 per djup).
- **Rätt kort:** varje ProductCard (och PartnerCard → Samlings-/Partnerdetalj, ProfileCard → Partnerdetalj) har ett unikt boundary-id per instans (`produktId_instansnyckel`; avgränsare `_` eftersom `:` tolkas som grupp:id) som skickas som route-param `b`, så att zoomen går från/till rätt kort även när samma produkt finns på flera ställen. Kort med egen `onPress` har ingen zoom.
- **Utan källa (brief 124):** öppnas en detaljvy utan kort att zooma från (varumärkesraden och sidlänken i erbjudanderadens meny på Produktdetalj, Säljs hos, kuratorraden på Samlingsdetalj, Öppna i menyn på ett följt varumärke i Sparat, och Produktdetalj efter färgbyte) tonas den in från lätt förminskad (`motion.detailNoSourceFromScale` 0,96), följer fingret under stäng-gesten och tonas ut. Skärmen bakom ligger still. Minska rörelse: bara opacitet. Tidigare gav zoomen ingen stil alls här: skärmen stod still under gesten och försvann vid släpp.
- **Teknik:** roten använder react-native-screen-transitions v4.2.0 (BlankStack via Expo Router-adaptern, ren JS, fungerar i Expo Go). Expo Routers `Link.AppleZoom` + egen gest (brief 16–17) övergavs: inkonsekvent överlämning, föregående sida syntes inte, kantswipe försvann. Nya skärmar med hierarkirörelse får sina options från `hierarchyScreenOptions(group)` i `components/product/productTransition.ts` (en egen boundary-grupp per skärmtyp): `product`, `collection` (brief 28) och `partner` (brief 29).
- **Lightbox: fade in, flygning tillbaka vid swipe (brief 22–24, 131).** Produktdetalj → lightbox zoomar inte från heron. Öppning: lightboxen tonas in (opacitet 0 → 1, skala `motion.lightboxFade.fromScale` 0,96 → 1, `lightboxFade.open` 240 ms) över en lätt genomskinlig backdrop (`overlay.lightboxBg` med `motion.lightboxBackdropOpacity` 0,94, enda mörka lagret, man anar bara detaljvyn); detaljvyn bakom ligger still (brief 26). **Kryss och kantswipe** (biblioteket, bara horisontell kantgest) stänger med omvänd fade: `lightboxFade.close` 320 ms ease-out, opacitet 1 − (1 − p)^k där backdropen lämnar sist. **Swipe ned/upp** är lightboxens egen gest, som i Apple Foto: bara den aktiva bilden följer fingret och krymper svagt (`lightboxDismiss.minScale`), bakgrunden (`LightboxBackdrop`, brief 132) tonas med avståndet (borta vid `fadeDistance` 40 % av höjden) och under flygningen, kryss, punkter och grannbilder tonas bort vid dragstart. Släpp efter `distance` (12 %) eller med `velocity` (800 px/s): bilden **flyger tillbaka till sin plats i heron** (brief 131, `flyBackDuration` 340 ms, ease-out, släppfarten följer med i början), från `contain` i helskärm till heronens `cover`-beskärning. Heron har ingen hörnradie, så bilden landar med raka hörn. Heron är tom medan bilden är utlyft (`lightboxHeroHidden`) och står på den bild man lämnade; sist tonas lightboxens kopia bort (`duration.fast`) och `router.back()`. Annars fjädrar den tillbaka (`motion.spring`). Inzoomad bild: pan, ingen stängning (kantswipen av via `lightboxGestureLock`). Minska rörelse: bilden tonar bort på plats (`fadeDuration`), ingen skala eller flygning. Kort → detalj är fortfarande zoom.
- **Känd begränsning:** håller man stilla innan släpp krävs ca 50 % drag. Går bara att ändra genom att patcha biblioteket.

## 8d. Lightbox och PagerDots (brief 19–22)
- **Hero-pager (brief 20):** fler än en bild → heron är en horisontell pager (`components/product/HeroPager.tsx`) med PagerDots nedtill direkt på fotot, utan bakgrund: inaktiva 55 % (`pagerDots.inactiveOpacityOnPhoto`) och mjuk mörk skugga (`photoShadows.pagerDot`), brief 21. En bild: ingen pager. Heron är fortfarande målet för kortets zoom (första bilden). Pagern är en `Transition.ScrollView`, så vertikal scroll, stängning och kantswipe går vidare.
- **Rätt bild tillbaka:** valt index delas via `lib/lightboxStore.ts` (shared values). Heron rör sig inte medan lightboxen är öppen; den hoppar (utan animation, UI-tråden) till bilden man lämnade först när lightboxen börjar stängas (`lightboxHeroIndex`): kryss och kantswipe när progress börjar sjunka, swipe-stängning vid beslutet om utfart (brief 27).
- **Gestarbitrering (brief 20), på UI-tråden:** två fingrar → nyp, och låset `lightboxGestureLock` stänger av stängningsgesten i samma bildruta (interpolatorn returnerar `options.gestureEnabled`). Inzoomad: ett finger panorerar. Inte inzoomad: ett finger i sidled bläddrar (egen pager, `motion.pageFlickVelocity`), upp/ned är lightboxens egen swipe-stängning (§8c), och drag från vänsterkanten lämnas till bibliotekets kantswipe.
- **Lightbox** (`app/lightbox/[id].tsx`): tryck på heron öppnar produktens bilder i helskärm på den bild som visas, i riktig proportion (`contain`), på lätt genomskinlig mörk bakgrund oavsett tema (`overlay.lightboxBg`, `motion.lightboxBackdropOpacity`) med ljust statusfält. Stängs med swipe ned, kantswipe eller kryss (IconButton i glas-ton `dark`). Övergången är en **fade, inte zoom** (se §8c).
- **Zoom:** nyp 1–4x, pan när inzoomad, dubbeltryck 1x ↔ 2,5x, fjädrar tillbaka under 1x (`motion.lightbox*`). Inzoomad bild stänger av paging och swipe ned.
- **Flera bilder:** paging i sidled. `getProductImages()` = `imageUrl` + valfria `images`.
- **PagerDots** (`components/PagerDots.tsx`): 6 px cirklar, aktiv 18 px pill, inaktiva 40 % (`pagerDots` i `theme/spacing.ts`), längd och opacitet följer scroll-positionen. Minska rörelse: byter direkt. Återanvändbar (hero senare).

## 8e. Samlingsdetalj (brief 28)
- **Route:** `app/collection/[id].tsx`, nås från samlingskorten på Hem (`CollectionRow` → `PartnerCard`). Samma hierarkirörelse som Produktdetalj (§8c): kortets bild zoomar till covern (grupp `collection`, unikt id per kortinstans), swipe ned överst och kantswipe stänger, ett steg bakom syns.
- **Innehåll uppifrån:** cover 4:5 med namnet överlagt (`typography.display`, på `overlay.scrimStops`), samma toppkant (EdgeFade + TopBar i glas, tillbaka) och titel som tonar in vid scroll · metadata "N produkter · Kroona · Varumärke/Tema" · Följ/Följer (`Pill`, följ-lagringen i `FollowedCollectionsContext`) · text-flikar (§11) · masonry (`ProductGrid`/`ProductCard`, öppnar Produktdetalj med zoom). Innehållet under covern tonas in i slutet av övergången (`motion.detailRevealFrom`), direkt med Minska rörelse.
- **Flikar** härleds ur datan och visas aldrig tomma: Alla · kategori (om fler än en) · stil (bara varumärkessamlingar med fler än en) · Nytt (om någon är ny).
- Ingen beskrivning: `Collection` har inget sådant fält.

## 8f. Partnerdetalj (brief 29)
- **Route:** `app/partner/[id].tsx` (varumärken), samma uppbyggnad och rörelse som Samlingsdetalj (§8e), grupp `partner`. Nås från varumärkeskort på Hem (PartnerCard med `partnerId`, ProfileCard i "Fler varumärken") och från kuratorraden i Samlingsdetalj.
- **Innehåll:** cover 4:5 med namnet (covern = varumärkessamlingens bild, annars första produktens; `Retailer` har ingen egen bild) · antal produkter + Följ · Om varumärket · Finns (e-handel/butiker, hoppas över om tomt) · Samlingar (hylla med PartnerCard, öppnar Samlingsdetalj med zoom) · Alla produkter (masonry).
- **Samlingsdetalj** fick kuratorraden "Av Kroona" / "Av <varumärke>" (varumärket öppnar Partnerdetalj).
- **Sedan brief 65 och 69:** gemensam hero med Samlingsdetalj (`ProfileHero`, se `designsystem.md` §23) och Hållbarhet (§24).
- **Hero sedan brief 74:** Samlingsdetaljens hero byggs som företagsprofilens: längst ned vänster logotyp eller titel (högst två rader) och raden "vad av vem" (`label`, `overlay.onPhotoMuted`): "Tema av Kroona", "Kollektion av <företag>", "Samling av <person>", "Privat samling av dig" (med `lock` 12, 4 px före) eller "Publik samling av dig". Raden öppnar kuratorns profil (inte för Kroona och egna). Höger: Följ (inte egna) och under den "<N> följare" i samma stil, på samma baslinje som raden till vänster; samma antal på företagsprofilen under Följ. Kuratorraden "Av …" under hero är borttagen. Toppen har ⋯ (`more-horizontal`) uppe till höger på Samlings- och Partnerdetalj, med förankrad meny (se `designsystem.md` §23).
- **Logotyp i cirkel och på platta** ✅ (regelverket i brief 118, ersätter brief 65): samma ljusa platta (`overlay.logoPlateLight`) i båda lägena, ingen kant. Filerna är beskurna till sin synliga form och skalas till samma optiska yta: på plattan `logo.plateArea` 42 % av innerrutan (luft 10 på sidorna, 6 uppe och nere), i cirkeln `logo.circleArea` 32 % av en kvadrat med `logo.circleInset` 15 % luft per sida. Enfärgade ljusa logotyper ritas i `overlay.logoPlateInk`; flerfärgade ljusa och saknade visar namnet på en rad (plattan) eller initialer (cirkeln). Hela regelverket: `designsystem.md` §18.

## 8g. Sparat (brief 32)
- **Header** "Sparat" + glasknapp "+" (brief 33, öppnar Sheet: Skapa samling); **segment** Samlingar | Följer som text-flikar (§11).
- **Samlingskort (egna):** kvadratiskt mosaikomslag (`CollectionMosaic`: 1 fyller, 2 sida vid sida, 3 = en stor + två små, 4 = 2 × 2, tunna skarvar; tom = `placeholder`-yta), radie `radius.collection`, namn (`body`) och "N produkter · Privat/Publik" (`micro`). Samma tryckrespons (`useCardPress`) och zoom till Samlingsdetalj. Ingen kontextmeny än (redigera/radera kommer i del 2). "Ny samling"-kortet: samma kvadrat i `surface` med ett +.
- **Följer:** samma PartnerCard som på Hem i 2 kolumner (proportion 150 × 310), kontextmenyns Sluta följa.
- **Ny samling:** Sheet-steget "Skapa samling" (§8h): överst typvalet **Samling | Önskelista** (`SegmentedIcons` med text, förvald Samling; brief 75), sedan fält "Namn på samlingen" (autofokus, max 40), raden "Håll samlingen privat" (på som standard) med hjälptext, CTA "Spara". Vid Önskelista byter rubriken till "Skapa önskelista", fältet heter "Namn på önskelistan" och växeln är på och låst med hjälptexten "Önskelistor är alltid privata. Du kan dela dem med andra senare." Därefter snackbar "**<namn>** skapades · Visa".
- **Redigera (brief 75, ersätter Byt namn):** Sheet-steget "Redigera samling": namnfältet och raden "Håll samlingen privat", förinställd efter samlingens läge; Spara bara när namnet inte är tomt och något ändrats. Snackbar: "**<gammalt>** heter nu **<nytt>**" om namnet ändrats (även när synligheten också ändrats), annars "**<namn>** är nu privat" / "är nu publik". Önskelistor: "Redigera önskelista", bara namn. Typen går inte att ändra.
- **Samlingsdetalj för egna och Sparade produkter:** mosaiken som cover (4:5), "Av dig", "N produkter · Privat/Publik", ingen Följ, tom-vy.

## 8i. Sparat ny struktur (brief 35, ersätter §8g:s layout)
- **Header:** "Sparat" (`title1`) + glasknapp "+" (Sheet: Skapa samling). **Flikar** (text-flikar): **Mina listor** | Följer (brief 85, tidigare "Mina samlingar": fliken innehåller Sparade produkter, samlingar och önskelistor).
- **Mina listor (brief 83, 85):** "Sparade produkter" överst, **alltid som rad** (thumb 56 med bokmärke, titel, "N produkter") oavsett vyväljaren, **24 under flikarnas understrykning** (`savedList.tabsToSaved`, `spacing.xl`), avdelare (`sep`), sedan **verktygsraden**: textsegmentet **Samlingar | Önskelistor** (`SegmentedIcons`, som typvalet i Skapa, valet hålls under sessionen) till vänster, **info** precis intill (`IconButton` bare, tryckyta 44, centrerad mot segmentet utan att göra raden högre, brief 129) och **vy-växlaren** rader | kort till höger. En lista i taget, inga gruppetiketter; "N samlingar" utgår. Tomläge "Inga samlingar än" / "Inga önskelistor än" (`body`, `textSecondary`) med "Skapa samling" / "Skapa önskelista" (secondary); "+" och tomläget öppnar Skapa med segmentets typ förvald. Rader: `ListRow` 76 hög, thumb 56 / `radius.card`, mosaikthumb och "Privat · N produkter" med lås 12 / "Publik · N produkter" / "Önskelista · N produkter" med `gift` 12. "N samlingar" räknar bara Samlingar. Kort: 2 kolumner, kvadratiskt omslag `radius.collection`; vyväljaren styr bara listan under Samlingar | Önskelistor. Tryck = `pressed`-yta på rader, `useCardPress` på kort; zoom till Samlingsdetalj från thumb/omslag.
- **Följer:** sektioner med `title2`-rubrik och "Visa alla" (`label`, `textSecondary`, till höger på rubrikens baslinje, tryckyta 44, bara vid > 3, öppnar egen listvy, brief 127–128). Varumärken: kompakt rad 64, rund avatar 48 med initialer. Samlingar: mosaik 48 / `radius.control`, "Av Kroona/<varumärke>".
- **Tomlägen:** kort text (`body`, `textSecondary`) + `Button` (wrap): "Skapa samling" respektive "Utforska" (→ Hitta).
- **Säljs inte längre (brief 111, egna listor):** produktkortets bild med `motion.unavailableOpacity` 0,5 (0,35 = `disabledOpacity` blev för mörk mot mörk bakgrund; kortet i övrigt i full styrka och tryckbart), "Säljs inte längre" i prisets plats och storlek (`price`-token, vanlig vikt, `textSecondary`), ingen betygsrad, inga märken (Nyhet, Begagnad, rabatt). Kontextmenyn: **Ta bort ur listan** (`trash`) och **Visa liknande** (`images`); bekräftelse med snackbaren "**<produkt>** togs bort från **<lista>**". Produktdetalj: "Säljs inte längre" i prisets plats (`title2`-storlek, vanlig vikt, `textSecondary`), rubriken Köp hos med raden "Ingen butik säljer den just nu." (`body`, `textSecondary`, skärmmarginal).

## 8j. Korttyper och Hem (brief 43)
- **Två sorters bildkort.** **Redaktionella kort** (samlingar, mixar, områden, fortsätt-kort, `components/EditorialCard.tsx`): **text på bilden**, med mörk toning (#0E1014, 0 → 56 % → 78 %) över nedre 58 % och **äkta blur** (ca 12 px, fyra maskade BlurView-lager à 25 % så att den byggs upp gradvis) över nedre 48 %. Små kort (liten stående, mix, kollage) har bara toning (0 → 50 → 76 % över 56 %). **Produktkort är oförändrade:** text under bilden, `radius.card` 14, pris och betyg aldrig på foto.
- **Regel (brief 52): text ligger på bilden bara när bilden är ett enda foto.** Flerbildskort (kollage) har texten **under** bilden.
- **Textregel:** stående kort har **centrerad** text, liggande **vänsterställd** (undantag: mixkorten är vänsterställda, brief 52) (valfri statusrad ovanför titeln). Titel max 2 rader med ellipsis; undertitel 1 rad, vit 76 % (`overlay.onPhotoMuted`).
- **Format** (`editorialCard` i `theme/spacing.ts`): stor stående **240 × 320** (3:4), radie **22**, titel **20/24** (brief 51; tidigare 280 × 373, 24, 22/26, ca 1,5 kort syns); liten stående 150 × 225 (2:3), radie 16, titel 16/20, undertitel 12; liggande 320 × 213 (3:2), radie 20, titel 18/22, undertitel 13. Härledda: **mix** 160 × 160, radie 16, **en** omslagsbild (mixens första produkt) med vänsterställd titel och undertitel på bilden och toning (brief 52; tidigare 2 × 2-mosaik); **kollage** (Populära samlingar) bildyta 200 × 250 (4:5, en bred bild över två små), radie 20, 1 px inre kant, glaschip med kurator överst till vänster, **ingen toning**, titel `typography.cardTitle` 14/500 och antal `caption` 12 dämpat **under bilden**, vänsterställda (brief 52; tidigare 200 × 267 med text på bilden). **Radien skalar med storleken**, squircle.
- **Kant:** en 1 px inre linje ovanpå bilden (`colors.imageEdge`: vit 12 % mörkt, mörk 10 % ljust), aldrig dubbel kant. Utan bild: `placeholder`-yta, texten ligger kvar på toningen.
- **Cirkel = identitet:** varumärken och personer (76 px, namn under). Aldrig cirklar för samlingar eller innehåll.
- **Hem, ordning** (32 px mellan hyllorna, rubrik `SectionTitle`): Fortsätt där du var (liggande) · Skapat för dig (mix) · Samlingar för dig (stor stående) · Fler i din stil (cirklar) · Områden (liten stående) · Populära samlingar (kollage) · Kanske intressant för dig (produktkort). En hylla utan innehåll döljs, aldrig tom rubrik.

## 8k. Hem-topp och nedre menyn (brief 46, justerad i brief 49)
- **Toppraden** 44 hög (`homeHeader`), `tabHeader.top` 8 under safe area så att den ligger på samma höjd som flikarnas rubrikrad (brief 83), skärmmarginal: avatar **44** (brief 83; 40 i brief 51, förut 32) med initialer i `headline` och träffyta 44 (hitSlop) (`DUMMY_USER` i `data/user.ts`) till vänster, **Kroona-logotypen 12 hög absolut centrerad** (18 i brief 46) (eget lager över raden, oberoende av sidoelementens bredd, ™ visas först från 40 px), notisikon **28** (brief 83, samma som flikfältets `tabBar.iconSize`; förut 24) i en 44 × 44 träffyta till höger (ikonens kant linjerar med marginalen).
- **Hälsning** under raden: "God morgon / God eftermiddag / God kväll, Daniel" (05–11 / 12–17 / övrigt), `typography.greeting` (28/32, 400), `textPrimary`.
- **Ordning och avstånd** (brief 63 med uppföljning): toppraden → hälsning 24 (8 i brief 46), hälsning → AskBar 16 (`spacing.lg`), AskBar → pillar 32 (`spacing.xxl`), pillar → första hyllans rubrik 24 (`spacing.xl`). Pillarna läses ihop med innehållet de växlar, inte med fältet. Dev-länken (bara `__DEV__`) ligger längst ned.
- **Nedre menyn (brief 49, 50):** flikraden 56 hög (`tabBar.rowHeight`), **ikon 28** (`tabBar.iconSize`, en lokal siffra, synlig glyf ca 20; 32 i brief 50, 24 innan, `iconSize.lg` oförändrad), ikon → etikett 3, sidomarginal **18** (`tabBar.sideInset`; 28 i brief 49, 8 innan) så att de fyra flikarna (80 breda, jämnt fördelade) samlas. Etikettblockets underkant **36 från skärmkanten** med safe area nedtill (`tabBar.labelBottom`), **24** utan safe area (`tabBar.labelBottomNoInset`). Raden räknas från etiketten, så en större ikon växer uppåt: med ikon 28 ligger radens underkant 34,5 (22,5 utan safe area). Kantblurren nedtill är oförändrad (128, samma stopp). Skärmarnas nedre utrymme: `tabBarSpace(insets.bottom)` = radens avstånd + 56 + 8 (98,5 resp. 86,5 med ikon 28).
- **Tryck på aktiv flik (brief 126):** flikens startsida skrollar mjukt till toppen (`useScrollToTopOnTabPress`, utan animation med Minska rörelse); står den redan överst händer ingenting. Följer skrollar sin produktlista, Sparat den skrollvy där båda text-flikarna ligger. Att gå tillbaka till startsidan från en djupare skärm behövs inte i dag: detaljskärmarna ligger i rotstacken och täcker flikraden.

## 8l. Hitta, sök och dialog (brief 53)
- **Fältet "Fråga eller sök"** (`AskBar`, Hem, Hitta och Sökresultat): tryckbart fält, inte en inmatning. 56 högt (`control.fieldHeight`), pill (`radius.full`), `surfaceRaised`, `find` (förstoringsglas + stjärna) 20 till vänster, `microphone` 24 till höger (brief 57) (bara ikon i Fas 0), platshållare `body` i `textSecondary` (prop `placeholder`; standard "Fråga eller sök", Hem "Vad är du intresserad av idag?", brief 63). Tryck öppnar sökläget.
- **Sökläget:** samma fält aktivt (`find` 20 i `textPrimary` som `AskBar`, brief 81; markör, rensa-knapp 20 rund `textSecondary` med kryss), "Avbryt" till höger. Två handlingsrader (cirkel 44 `surface` med ikon, titel `headline`, undertext `caption`), **"Fråga om ”ord”" (stjärna) / "Få hjälp att välja" först** (brief 81: dialogen är det primära sättet), sedan "Sök efter ”ord”" / "Visa träffar direkt". Enter gör en vanlig sökning. Därunder "Förslag" (max 4) eller "Senaste sökningar" (max 5), rader 44 höga med litet förstoringsglas. Tonar in (`motion.searchFade`), ingen förflyttning.
- **Sökresultat och Dialog** glider in från höger (`pushScreenOptions`) och stängs med tillbaka eller kantswipe. Bannern i Sökresultat: `surface`, `radius.card`, stjärna i cirkel 44, titel `label` "Osäker på vad du behöver?", undertext `caption` "Få hjälp att hitta rätt" (brief 79, utan sökordet), chevron. Från dialogen: ingen banner, `ScreenHeader` "Förslag från dialogen". **Kantblur (brief 80):** Sökresultat skrollar toppen (fält eller rubrik) bakom statusfältet under `EdgeFade` topp, som Kategorivy. Dialog har `EdgeFade` topp (fast tillbaka och avgränsning) och botten (som flikfältets, 128), med inmatningsfältet ovanpå utan egen bakgrund eller kant; listan har marginaler för topp och fält och krymper med tangentbordet.
- **Dialogen (brief 81):**
  - **Topp:** tillbaka till vänster, centrerad titel **"Fråga AI"** (`headline`), avgränsningen som undertext (`caption`, `textSecondary`) i stället för pill. Ligger fast, listan skrollar bakom kantblurren.
  - **Fält** (`DialogInput`): som `AskBar`, 56, pill (radien halva höjden vid en rad, annars `radius.bubble` 20), `surfaceRaised`, `body`, platshållare "Ställ en fråga" i `textSecondary`, skärmmarginal 16. Knappen inne i fältet till höger: tomt = `microphone` 24 avstängd (`disabledOpacity`, Fas 1+), text = rund skicka-knapp 40 (`textPrimary`, `send` 20 i `bg`), tonad övergång `motion.duration.fast` (Minska rörelse: direkt). Inaktiv medan AI:n svarar. Växer till fyra rader och skrollar sedan inuti (`dialogInput`).
  - **Bubblor:** högst 82 % av bredden, AI:ns följer innehållet.
  - **Produkthylla (brief 107, tidigare masonry):** under AI:ns bubbla (`spacing.md`), en horisontell skrollbar rad (`ProductShelf`, samma som Hems "Kanske intressant för dig"): kort 140 breda med bildhöjd 148 (`productCard.shelf`), `spacing.gutter` emellan, börjar vid skärmmarginalen och skrollar ut till skärmkanten. Tryck öppnar Produktdetalj med zoom, långt tryck kontextmenyn. Felgränsen visar "Kunde inte visa produkterna."
  - **Tomläge och startförslag (brief 107):** text med avgränsning "Berätta vad du letar efter inom X, så hjälper jag dig att utforska." (utan avgränsning oförändrad). Förslagen väljs efter kategorins nivå 1 (`data/dialogStarters.ts`): Mode "Till vardags", "Till fest", "Något varmt", "Under 1 000 kr"; Hem & inredning "Till vardagsrummet", "Liten yta", "Som present", "Under 3 000 kr"; annat eller okänt (ingen avgränsning, sökterm, Elektronik) de allmänna.
  - **Skroll (brief 82, som ChatGPT och Claude-appen):** när en fråga skickas skrollar listan så att frågan ligger överst under toppen, och svaret växer fram under den; listan skrollar inte med när svaret kommer. Luft i botten (krymper när svaret växer) gör att det går även med korta svar. En sparad dialog öppnas med den senaste frågan överst. **Tangentbordet stängs när man skickar**; fältet ligger kvar och tryck öppnar det igen.
  - **Skriver-indikator** (`TypingDots`, iMessage-mönstret): liten AI-bubbla med tre punkter 6 i `textSecondary`, 3 emellan (brief 82, var 8 och 4), som hoppar 3 px i tur och ordning (cykel 1 s, en tredjedel förskjutning, mjuk easing, Reanimated). Svaret ersätter punkterna i samma bubbla. Minska rörelse: punkterna pulserar i opacitet (`typingDots`).
  - **Svarstext:** **fet** som 600 och punktlistor med punkt och indrag (`lib/markdown.ts`, `MarkdownText`); rubriker visas som vanlig text.
- **Idékort** (Hitta, Idéer för dig): liggande redaktionellt kort **240 × 160**, radie 20, text vänsterställd på bilden med förstoringsglas 16 före titeln (`EditorialCard` `titleIcon`). Tryck öppnar Sökresultat direkt.
- **Kategorikort:** stående **109 × 150**, radie 16, centrerad titel på bilden. **Områdeskort:** 2-kolumnsgrid, **92 höga**, bredden räknas fram (två kolumner inom skärmmarginalen, gap 8; 169 i skissen med marginal 20), radie 16, titel + "N produkter" vänsterställda på bilden. Mått i `findCards` (`theme/spacing.ts`).
- **List- och filtervyer utan bild (brief 54):** Kategorivy, Alla kategorier, Alla områden, Områdesdetalj och Idéer delar toppen `ScreenHeader`: TopBar med tillbaka, rubrik `typography.screenTitle` (28/32, 500), därunder rader med `gap` 12. Glider in från höger (`pushScreenOptions`).
- **Kategorivy:** "Fråga AI" (brief 78, tidigare "Fråga om …" på egen rad) är en `Pill` **36 hög** (`filter`), `surfaceRaised`, `stars` 16 + `label`, till höger om rubriken (`ScreenHeader` `action`), mittlinjerad mot första raden. Filterraden `spacing.md` under rubriken, sedan resultatrad och grid (§8n).
- **Kategorivy med underkategorier (brief 108, designpunkt 1):** under rubriken en rad bildkort, ett per underkategori med produkter, i datans ordning. Samma kort som Hittas kategorikort (`EditorialCard` `portraitSmall`, `findCards.category` 109 × 150, `radius.editorialSmall`), skärmmarginal till vänster, skrollar ut till kanten, `findCards.categoryGap` emellan. Bilden är kategorins egen, annars första produkten i underkategorin (Rekommenderat, stabilt). Rubrik → kortrad `filterList.rowTop` (24), kortrad → filterrad `filterList.cardsToRow` (`spacing.xl` 24). Ingen rubrik över raden. Platshållare (shimmer) medan antalen hämtas. Tryck öppnar underkategorins Kategorivy med samma övergång (`pushScreenOptions`). Snabbval: Begagnat, Nedsatt, I lager och de vanligaste märkena. Navigering är kort och filter är pillar; text-flikar används inte för nivåer.
- **Alla kategorier:** `ListRow` (76 hög) med bild 56 × 56 radie 14, namn, antal, chevron. **Områdesdetalj:** Följ-pill (`size="filter"`) till höger om rubriken som Kategorivyns "Fråga AI" (brief 126), beskrivning `body` dämpad under; antalet står i resultatraden (brief 77). **Idéer:** idékorten i en kolumn, fulla bredden, samma proportion som 240 × 160.
- **"Visa fler ›"** i hyllrubriker (`SectionTitle` `cta`): `label` 13/18 i `textSecondary` + chevron 14 med linje 2,2 (`sectionLink`), till höger i rubrikraden. Ersätter stora chevroner. **Visas bara när hyllan har en destination.**

- **Skärmar under flikarna (brief 84):** toppen följer Produktdetalj (§0 Kanter, `ScreenTop`): fast tillbaka, allt innehåll skrollar bakom kantblurren och en liten rubrik tonar in när den stora passerat. Sökresultat: fältet skrollar med, söktermen tonar in i toppen.
## 8m. Följer (brief 59)
- **Rubrik** "Följer" i samma stil och läge som Hitta och Sparat (`title1`). **Brief 83:** flikarnas rubrikrad (`TabHeader`, `tabHeader`) har fast höjd 44, ligger 8 under safe area och centrerar innehållet, så att rubriken ligger på samma pixelrad på Följer, Hitta och Sparat (och Hem-toppraden på samma höjd), oavsett "+" eller vyväljaren; 12 till innehållet under. **Vyväljare** `SegmentedIcons` till höger: `masonry` (förvald) / `one-column-grid`, etiketter "Masonry" / "En kolumn", valet hålls under sessionen.
- **Pillar** (`FilterPills`) under rubriken, 16 till flödet: Alla, Kläder, Möbler, Begagnat, sedan en pill per följt område. Filtrerar på riktigt (`lib/productFilters.ts`); vyn behålls vid byte.
- **Masonry:** två kolumner, `spacing.gutter` emellan, **20** mellan korten i höjdled (`followFeed.masonryRowGap`). `ProductCard` M, bildradie 14; proportion från produktbildens egen, avrundad till närmaste av 3:4, 2:3, 4:5 och 1:1 (liggande bilder blir kvadrat), annars stabil från id. Varje kort läggs i den kortaste kolumnen.
- **En kolumn:** `ProductCard` L i full bredd, bild **4:5**, radie 14, text under till vänster och **bokmärke** till höger (`saveButton`, fyllt när sparad, tryck = snabbspar, långt tryck = "Spara i …"); **28** mellan korten (`followFeed.singleRowGap`).
- **Pull-to-refresh** ger ny blandning. Inget tomt utrymme bakom flikfältet (`tabBarSpace`).
- **Tomläge:** "Följ något som du gillar" (`title2`), undertext (`body`, `textSecondary`), fyra områdeskort (`AreaGrid`), "Se alla områden" (Button primary, `cta`). Inga pillar eller vyväljare.

## 8n. Filter och sortering (byggt i brief 77, 2026-12-01)
Skärmarna i `wireframes.md` §10, komponenterna i `designsystem.md` §26. Alla värden 🔵 tills de prövats på enhet.

| Token | Värde |
|---|---|
| `filterRow.height` | 36 (Pill `filter`), `gap` 8 (`spacing.sm`) |
| Avstånd | skärmens innehåll → filterrad `spacing.xl` 24 · filterrad → resultatrad `spacing.sm` 8 · resultatrad → grid `spacing.sm` 8 (brief 79; var 16 och 4) |
| `countBadge` | 18, `micro` 600, yta `bg`, text `textPrimary`, 6 px efter "Filter" |
| `resultBar.height` | 44; sortering `label` + `sorting` 16, träffyta 44 |
| `filterSheet.row` | 44; val-cirkel 28; antal `caption` `textTertiary` |
| `filterSheet.section` | rubrik `headline`, `spacing.md` till värdena, `spacing.xl` + `sep` mellan sektioner |
| `filterSheet.chip` | Pill 34, `gap` 8, radbryts |
| `filterSheet.swatch` | 20, 1 px `border` |
| `filterSheet.showAllAfter` | 5 värden |
| `filterSheet.dimensionsTop` | Mått: de 8 vanligaste som pillar (brief 109) |
| `rangeSlider` | spår 4 (`surfaceRaised`), spann `textPrimary`, handtag 28 (`textPrimary`, skugga `glassButton`), träffyta 44, steg 100 kr |

**I koden (brief 77):** `filterList` i `theme/spacing.ts`: `rowTop` 24, `rowToResult` 8 (brief 79), `resultToGrid` 8, `countBadge` 18 (`countBadgeGap` 6, `countBadgePadding` 5 vid två siffror), `resultBarHeight` 44, `icon` 16, `smallIcon` 14, `sheetRow` 44, `swatch` 20 (`swatchBorder` 1), `showAllAfter` 5, `sliderTrack` 4, `sliderThumb` 28, `priceStep` 100. Sorteringen och vyväljaren står med `spacing.md` emellan. Sektioner i sheeten: `spacing.md` till värdena, `spacing.xl` + `sep` mellan. Färgprovens hex ligger i `data/colors.ts` (innehåll, inte UI-färg).

**Storlek och Mått (brief 109, designpunkt 5):** två filter som aldrig blandas. **Storlek** (kläder, skor, One size) som pillar i ordningen XXS → XXXL, tal stigande (jeans och EU-storlekar i Kläder), W/L-par på midja och sedan längd ("W32 L34"), skostorlekar stigande, One size sist (brief 110); bokstavsstorlekar i Hem är också Storlek och visas vid minst två värden; vald pill "Storlek M". **Mått (cm)** (B×L och diameter, exakta mått, inga grupper eller reglage) som pillar "160 × 230" och runda "Ø 200", sorterade efter yta och sedan bredd; de åtta vanligaste i listan visas (i storleksordning, och valda alltid), resten bakom "Visa alla (N)" (`filterList.dimensionsTop`); vald pill "160 × 230 cm". Ett filter visas vid minst två värden; Storlek står alltid före Mått (hem: Material, Färg, Storlek, Mått …). Tolkningen sker i databasen (`variants.size_kind`, `size_key`), etiketter och sortering i `lib/sizes.ts`.

**Skick (brief 80):** begagnat skick visas med Svensk Handels namn: Nyskick, Mycket bra, Bra, Okej, Dåligt (A–E i datan, `lib/conditionGrade.ts`); F (Återvinning) visas inte. Valda pillar har ordet skick ("Mycket bra skick", men "Nyskick").

**Brief 78:** antalet står alltid i resultatraden. Kortets pris följer filter som rör erbjudandet: "Begagnat" (400, `textSecondary`) före priset och ordinarie pris överstruket i `caption` `textTertiary` efter, ingen färg.

**Rörelse:** sheeten som §8h. Värden växlar direkt. Siffran i "Visa N produkter" byts utan räkneanimation (lugnt). CountBadge poppar när antalet ökar. Minska rörelse: inga pop.

## 8o. Profilpanelen (brief 135) ✅
Canvas: [Kroona – butiksraden på Produktdetalj](https://claude.ai/artifact/R8jVoej23gHSbxeTWwH2Eo), artboards "Profilpanel – start (mörkt/ljust)" och "Profilpanel – Inställningar (mörkt)".
- **Regel: navigeringen sitter där man öppnade.** Panelen öppnas från avataren uppe till vänster, så krysset sitter där. På undersidor tar tillbakapilen kryssets plats. Aldrig båda.
- **Mått:** bredd 85 % av skärmen (`profilePanel.widthRatio`, 332 på 390), full höjd, inga rundade hörn. Knappen 44 × 44, `spacing.sm` från kanten och på samma höjd som avataren på Hem. Innehållets marginal 16, rader minst 52.
- **Ytor:** panelen `surface`, skugga `shadows.panel` (`8px 0 32px rgba(0,0,0,.25)`), appen bakom under `panelScrim` (mörkt `rgba(0,0,0,.45)`, ljust `rgba(21,23,27,.35)`).
- **Rörelse:** samma fjädrar som skärmövergångarna (`motion.zoomSpec`), scrimen följer panelen. Minska rörelse: bara toning.
- **Gester:** på första sidan stänger drag åt vänster, efter halva vägen eller med en flick (`motion.pageFlickVelocity`). På en undersida går drag från vänsterkanten (`motion.dismissEdgeWidth`) tillbaka, med samma tröskel som `pushScreenOptions`.

## 8h. Sheet, Button och Snackbar (brief 33, godkänt 2026-11-20)
- **Knappar är aldrig fullbreddsrader** (utom i listor). CTA = `Button` (`components/Button.tsx`): pill som följer sitt innehåll, centrerad, minst `control.ctaHeight` 56 hög, `headline` (17/500 sedan brief 120), sidmarginal `control.ctaPaddingX` 28 (sänkt från 44 i brief 39 så att två CTA:er ryms på en rad). **primary** = ljus yta (`textPrimary`, text i `bg`), **secondary** = tonad yta (`pressed`). Kompakt storlek (`control.compactHeight` 36) för t.ex. snackbarens åtgärd. Tryckrespons som korten (`useCardPress`), lätt haptik, inaktiv = `disabledOpacity`.
- **Sheet** (`components/Sheet.tsx`, `useSheet()`): helskärmslager på rotnivå, ingen RN Modal. Blur (`edgeBlur.menuBackdropIntensity`) + `sheetScrim` (kraftigare än kontextmenyns `scrim`, brief 34: skärmen under ska bara anas; ljust tema = ljus slöja; mörkare sedan brief 80, §2). Mini-stack `open/push/pop/close`; header med glasknappar 44: **X alltid till höger** (stänger hela flödet), **tillbaka-chevron till vänster** i senare steg, centrerad titel (`headline`) med lika breda sidor så att den står still mellan stegen. Innehåll via `<SheetContent footer={<Button/>}>`: CTA centrerad nederst (40 px eller safe area) och ovanför tangentbordet. Öppna/stäng: tonar och stiger `motion.sheet.rise` (`open` 280 / `close` 220 ms); stegbyte tonar och glider `stepShift` (220 ms); Minska rörelse: bara tonning. Stängs med X, Androids bakåt och swipe nedåt (`motion.sheet.dismissDistance` eller fart `motion.sheetCard.snapVelocity`, = X). Steg med skrollande lista (`SheetScrollView`, brief 79): swipen gäller bara när listan står på toppen, längre ned skrollar draget listan; prisreglaget låser gesten.
- **Fält** i sheets: placeholder i `textTertiary` (t.ex. "Min samling"), `control.fieldHeight` 56, `radius.card`, `surface`, kant 1,5 i `border` (fokus: `textSecondary`), etikett `label` ovanför. **Toggle-rad:** `surface`, `radius.card`, titel 15/500 + hjälptext `label`, systemets Switch (spår `textPrimary` på, `pressed` av).
- **Snackbar** (`components/Snackbar.tsx`, `useSnackbar().show({ icon, subject?, text, object?, thumbUri?, action? })`): ersätter toasts och bekräftelseskärmar. Radie `radius.bubble` (20), blur i `menu`-ton med glaskant och skugga `menu`, **alltid samma bredd** (brief 61, 93): ut till innehållsmarginalen (`spacing.screenMargin`), aldrig smalare efter innehållet; minsta höjd som med miniatyr; utan miniatyr en ikon för meddelandets sort (`icon`, se designsystem.md §12); åtgärden står längst till höger. Miniatyr 40 (`radius.tile`), åtgärd som kompakt secondary-Button. **Plus/minus-märket på miniatyren** (brief 71, 130) har statusfärg: vitt plus på `success` när något lades till, vitt minus på `danger` när något togs bort. Uttalat undantag från regeln om ingen accentfärg: färgen är status, inte varumärke, och tecknet gör att den inte är enda signalen. **Text** (brief 61): meningen i `body` 15/400; **namn i fetstil** (600): `subject` (produkt- eller samlingsnamnet som inleder meningen) står på en egen rad och kortas med ellipsis, och resten av meningen (högst två rader) följer under, så att den alltid syns; `object` (samlingsnamn sist i meningen) kortas med ellipsis i slutet. Centrerad, ovanför flikfältet när det syns, annars `snackbar.bottomOffset` 40 från botten. En i taget, ca 4 s (`motion.snackbar.duration`), svep nedåt döljer, haptik `success`. Glider in med fjäder; Minska rörelse: tonning. `accessibilityRole="alert"` + live region.
- **Följ-bekräftelse (brief 73):** följ och sluta följa **via meny** (produktkortets kontextmeny, mer-menyn på Produktdetalj, PartnerCard, ProfileCard, raderna i Sparat → Följer) visar "Du följer **<namn>**" / "Du följer inte längre **<namn>**" (namnet som `object`, fetstil sist). Samma text för varumärke, butik, samling, område och person. Ingen åtgärd, ingen Ångra. Miniatyr bara för samlingar (omslaget); varumärken, personer och områden utan. **Följ-pillen på canvas** (profil, samling, område, person) får ingen snackbar: knappen byter själv till "Följer". Delas via `hooks/useFollowToggle.ts`.
- **Kort-sheet** (brief 40, `presentation: 'card'`, YouTube/Instagram-stil): kort med luft runt om (`sheetCard.inset` 8 + safe area), radie `radius.sheetCard` 28 (squircle), yta `colors.sheetCard` (`surface` vid 0,96) över mörk overlay `colors.sheetCardScrim` (tryck stänger), vänsterställd rubrik (`headline`), ingen X. Snapp 2/3 (`sheetCard.midRatio`) och full höjd: fingret uppåt växer kortet först, sedan skrollar listan; nedåt på listans topp krymper det och under 2/3 stängs det vid släpp (`motion.sheetCard`: avstånd 80, fart 800 px/s, utfart 200 ms). Snapp med `motion.spring`. Kantblur upptill och nedtill som i övriga sheets. Minska rörelse: kortet tonar in/ut, snapp utan fjäder. Senare steg (Skapa samling) får full höjd med chevron tillbaka.
- **Spara i …** (brief 40–41, ersätter Lägg till i samling från brief 36–39): kort-sheet med rubrik + högerställd textlänk "Ny samling" (neutral, 600, ≥ 44), Sparade produkter överst + egna samlingar, ingen CTA nedtill (blur kvar); tidigare: Sheet-steg med lista, se `designsystem.md` §14 och `wireframes.md` §8b. **Sheet-layout** (brief 38–39, gäller `SheetContent` generellt): headern ligger ovanpå stegets innehåll, och innehållet fyller lagret. Fasta element (`header`, t.ex. produktchip + sök) och CTA-ytan (`footer`) ligger fast; innehållet skrollar bakom dem och blurras progressivt med kantblurren (`EdgeFade` variant `clear`: samma maskade blurlager som skärmarnas kanter och flikfältet, utan färgtoning eftersom slöjan är genomskinlig), suddigt närmast kanten och skarpt längre in. Skrollande listor (`edgeToEdge`) lägger `useSheetInsets()` som marginaler, så att första raden börjar under de fasta elementen och sista raden kan skrollas fri från CTA:n. I Lägg till i samling: **Skapa ny** (sekundär, +) och **Klar** (primär) alltid på en rad, centrerade som grupp med `spacing.sm` mellan; utan samlingar bara "Skapa ny samling", primär.
- **Används för:** snabbspar ("**<produkt>** lades till i sparade produkter · Ändra" / "**<produkt>** togs bort från sparade produkter", brief 41, 61), spara i kortet (när det stängs: "**<produkt>** lades till i **<samling>** · Visa" eller "… i N samlingar", brief 40, 61), skapa samling, Dela-platshållare, erbjudanderadens "Du skulle nu gå till …".

**Växel (`Toggle`)** ✅ (2026-11-26, Inställningar): egen växel i appens palett i stället för iOS-grönt (iOS ignorerar reglagets färg). 51 × 31 (`toggle`), samma färglogik som vald pill: på = spår `switchTrackOn` (textfärgen) och reglage `switchThumbOn` (bakgrunden), av = spår `switchTrackOff` (upphöjd yta) och reglage `textPrimary`. Fjäder `motion.spring`; Minska rörelse: direkt byte. (Toggle-raden i Skapa samling, §8h, använder fortfarande systemets Switch.)

## 9. Komponentkontrakt
Varje delad komponent har uttryckligen: **variant** (visuell avsikt), **size** (`sm`/`md`/`lg`, default `md`), **states** (default, pressed, disabled, loading, selected), och en **`style`-prop som slås ihop sist** (anroparen justerar layout, aldrig identitet). Innehåll går via `children`, inte via fler props.

**När något blir en delad komponent:** det används på två eller fler skärmar, har en nameable roll, och API:et är mindre än implementationen. Annars bor det kvar hos skärmen.

## 10. Hur det byggs i koden
- **En** ingång: `theme/` (ersätter `constants/colors.ts` och `constants/spacing.ts`, inget andra system bredvid).
- Filer: `colors.ts` (mörk + ljus, semantiska roller), `typography.ts`, `spacing.ts`, `radius.ts`, `shadows.ts`, `motion.ts`, `glass.ts`, `index.ts`.
- `useTheme()` ger aktivt tema. Färger används bara inuti komponenter vid render.
- Typsnitt laddas med `expo-font` via `@expo-google-fonts/google-sans-flex` (400/500/600). Familjen Grotesk-paketet är borttaget (brief 120).
- **Migrering:** färgerna migrerades i steg 1a. Typsnittet är sedan brief 120 bara Google Sans Flex.

## 11. Filter, pillar och flikar ✅ (uppdaterat 2026-12-01)
- **Produktlistor** (Kategorivy, Sökresultat, Områdes-, Samlings- och Partnerdetalj) filtreras med **filterraden** (Filter-pill + snabbval) och **Filter-sheeten**, se §8n och `designsystem.md` §26.
- **Pillar** (`FilterPills`, Pill `filter`, 36 hög, 8 mellan, vald inverterad, selection-haptik, horisontell scroll) används i filterraden och överst på Hem och Följer.
- **Text-flikar** (44, understrykning) **filtrerar inte**: de växlar mellan olika listvyer på samma skärm (Sparat: Mina listor | Följer).

*Ersätter 2026-11-18: "Filtrering görs med text-flikar … Pillar byter innehåll".*

## 12. Portalen (portal.kroona.com) 🔵 (beslut Daniel 2026-12-04)
Appen och portalen är två produkter som används på olika sätt: appen är mobile-first, portalen desktop-first. De behöver inte linjera till 100 %, men varumärket ska kännas igen på så många sätt som möjligt. Referens för känslan: macro.com (monokromt, tätt, ljust och mörkt läge).

**Samma som appen (hämtas från `theme/`, inga egna värden):**
- Logotyp (`assets/logos/kroona.svg`, `currentColor`) överst i menyn.
- Färgroller i ljust och mörkt tema (`theme/colors.ts`), ingen märkesfärg. Primärknapp = `textPrimary` som bakgrund och `bg` som text, så att den inverteras med temat.
- Typsnitt och regeln i §4: bara Google Sans Flex (brief 120). Sidrubriken (h1) är `display` med samma vikt och spärrning som i appen (CSS-variablerna `--type-*-weight` och `--type-*-tracking` ur `theme/typography.ts`).
- Linjeikonerna i `assets/svg/icons/` (linje 1,5, `currentColor`).
- Tonen i texterna och prisformatet (§4).

**Portalens egna:**
- Sidomeny 220–248 bred med logotyp, menyrader 36 höga (ikon 18 + text 14), avdelare i `sep`. Temaväxlare och inloggad användare längst ner.
- Tätare text: bröd 15/22 i tabeller och formulär, menyer och små etiketter 13–14.
- Tabeller i kort (`surface`, kant `border`, radie 12), rubrikrad i `label` och `textSecondary`, rader avdelade med `sep`, siffror högerställda med tabellsiffror. Breda tabeller skrollar i sidled i sin ruta.
- Hovring och synligt tangentbordsfokus på allt klickbart. Tryckytor minst 44 för knappar, 36 för menyrader.
- Ljust, mörkt eller system; valet sparas i webbläsaren.

Wireframes: Claude Design, "Kroona portal – Inläsningar och Kategorimappning" (2026-12-04).

## 🟡 Öppet
0. ~~UI-typsnitt~~ ✅ Google Sans Flex vald 2026-11-18
1. ~~`danger`-färg~~ ✅ 2026-12-02 (brief 91), se tabellen
2. ~~Glasets exakta alfa~~ ✅ .72 enligt §0 (foto .34)
3. ~~Ikonbibliotek och ikonvikt~~ ✅ 2026-11-25 (brief 57): egen samlad uppsättning, SVG-filer i `assets/svg/icons/` (24 × 24, linje 1,5, runda ändar, `currentColor`) via `Icon`-komponenten. Synlig linje 1,5 i alla storlekar (`icon.stroke`). Se designsystem.md §17.
4. Ljust temas foto-tonade ytor (hur färgtonad fotografi beter sig i ljust läge)
