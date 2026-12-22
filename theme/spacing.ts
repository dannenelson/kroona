// Spacing, 4-punktsskala (docs/design.md §5).
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  screenMargin: 16,
  gutter: 8,
} as const;

export const touchTarget = 44;

/** Produktkortets textblock (brief 62): märke, namn och pris sitter tätt,
 *  2 px mellan raderna utöver radhöjden (utanför 4-punktsskalan med avsikt). */
export const productCard = {
  textGap: 2,
  /** Skydd: minsta bredd för kort i storlek M/L. Smalaste avsiktliga kort är 140
   *  (Liknande, Hem-hyllan); under det saknar föräldern bredd (varnas i __DEV__). */
  minWidth: 120,
  /** Produkthyllan (`ProductShelf`): Hems "Kanske intressant för dig" och dialogen
   *  (brief 107). Fast bredd och bildhöjd, samma på alla kort i raden. */
  shelf: { width: 140, imageHeight: 148 },
} as const;
/** "Finns i N färger" på Produktdetalj (brief 114): runda miniatyrer 44 (en
 *  tryckyta), vald med en ring på 2 och 2 luft mellan ring och bild. */
/** Butikskortet (brief 115–119, canvasen "Kroona – butiksraden på Produktdetalj",
 *  artboard "Kompakt"): expandera-knappen 32 (träffyta 44). Logotypen (brief 119):
 *  i ljust läge utan platta i en ruta `logoWidth` × `logoHeight` (samma innerruta
 *  och optiska yta som plattan 112 × 40 i brief 118). I mörkt läge har logotypen
 *  samma storlek, och en ljus platta sluter tätt kring den (brief 121): bredden
 *  logotypen + `platePaddingX` per sida, höjden fast `plateHeight` (rutans 28 +
 *  `platePaddingY` uppe och nere).
 *  `logoGap` mellan logotypen och signalraden, `noteGap` mellan priset och
 *  informationsraden under det. Signalikoner 12, ikonkolumnen i den utfällda
 *  listan 20. `noteMaxWidth`: informationsraden under priset kortas med ellipsis
 *  inom denna bredd (brief 116, 119). */
export const offerRow = {
  expand: 32,
  logoWidth: 92,
  logoHeight: 28,
  plateHeight: 36,
  platePaddingX: 6,
  platePaddingY: 4,
  logoGap: 6,
  noteGap: 2,
  signalIcon: 12,
  detailIcon: 20,
  noteMaxWidth: 160,
} as const;

export const colorSiblings = { size: 44, ring: 2, ringGap: 2, edge: 1 } as const;

/** Ikonrutor. `chevron` 16: chevron i rader, banner och erbjudanden (brief 58). */
export const iconSize = { xs: 12, chevron: 16, sm: 18, md: 20, lg: 24 } as const;

/** Ikonsystemet (brief 57): `stroke` är den SYNLIGA linjen i px, lika i alla storlekar.
 *  Icon räknar om den till ritrutan 24: strokeWidth = stroke × 24 / size. */
export const icon = {
  stroke: 1.5,
  /** Ritrutan som SVG-filerna är ritade i (viewBox 24 × 24). */
  grid: 24,
} as const;

/** Knappar (brief 33, 39): aldrig fullbredd, pill som följer innehållet.
 *  CTA minst 56 hög med sidpadding 28 (två CTA:er ryms på en rad);
 *  kompakt (t.ex. snackbarens åtgärd) 36. Fält 56 höga. */
export const control = {
  ctaHeight: 56,
  ctaPaddingX: 28,
  compactHeight: 36,
  compactPaddingX: 16,
  /** Medium (brief 91–92): 44, samma höjd som Apples knapp i inloggningsarket. */
  mediumHeight: 44,
  mediumPaddingX: 24,
  /** Sign in with Apple (systemets knapp): höjden styr textstorleken; fast bredd, centrerad. */
  appleButtonHeight: 44,
  appleButtonWidth: 240,
  fieldHeight: 56,
  /** Val-cirkel i listor (tom ring / fylld med bock), brief 36. */
  checkSize: 28,
  /** Sheet: höjd där innehållet tonas ut ovanför den sticky CTA-ytan (brief 38). */
  sheetFadeHeight: 48,
} as const;

/** Profil-hero (brief 65): Partner- och Samlingsdetalj. Höjden är `heightShare`
 *  av en 4:5-cover i full bredd. Samlingslogotypen på hero är lika stor som på
 *  stora kort (`logo.maxHeight` hög, 2:1). */
export const profileHero = {
  aspect: 4 / 5,
  heightShare: 0.6,
} as const;

/** Växel (brief 64): iOS-måtten 51 × 31, reglage 27 med 2 i inre luft. */
export const toggle = {
  width: 51,
  height: 31,
  thumb: 27,
  inset: 2,
} as const;

/** Listrader (brief 35): samlingsrad 76 hög med 56-thumb, följ-rad 64 med 48. */
export const listRow = {
  height: 76,
  thumb: 56,
  compactHeight: 64,
  compactThumb: 48,
} as const;

/** Kort-sheet (brief 40): luft runt kortet (sidor och botten, plus safe area)
 *  och snapp-läget i mitten som andel av skärmhöjden. */
export const sheetCard = {
  inset: 8,
  midRatio: 2 / 3,
} as const;

/** Redaktionella kort (brief 43, skissens mått på 390 bred skärm).
 *  Text på bilden; toning över nedre `fadeShare`, blur över nedre `blurShare`.
 *  `mix` (Skapat för dig) och `collage` (Populära samlingar) är härledda format. */
export const editorialCard = {
  portraitLarge: { width: 240, height: 320 }, // 280 × 373 före brief 51
  portraitSmall: { width: 150, height: 225 },
  landscape: { width: 320, height: 213 },
  mix: { width: 160, height: 160 },
  collage: { width: 200, height: 250 }, // bildytan, 4:5 (brief 52; 200 × 267 med text på bild förut)
  /** Andel av höjden som toningen täcker (stor/liggande, liten). */
  fadeShare: 0.58,
  fadeShareSmall: 0.56,
  /** Andel av höjden som blurren täcker, och blurradie i px (≈ 3,5 intensity per px). */
  blurShare: 0.48,
  blurPx: 12,
  /** Progressiv blur: fyra lager à 25 % av `blurPx`; lagren staplas, så blurren ökar nedåt
   *  (maskens start/slut som andel av blurzonen). */
  blurLayers: [
    { strength: 0.25, maskStops: [0, 0.3] },
    { strength: 0.25, maskStops: [0.2, 0.5] },
    { strength: 0.25, maskStops: [0.4, 0.7] },
    { strength: 0.25, maskStops: [0.6, 0.9] },
  ],
  /** Typikonen före titeln på Fortsätt-korten (brief 63). */
  typeIcon: 16,
  /** Inre luft för texten på bilden (stor/liggande, liten). */
  padding: 16,
  paddingSmall: 12,
  /** Kuratorchippet överst till vänster (kollagekort): avatar 20. */
  chipAvatar: 20,
} as const;

/** Logotyper (brief 47). Återförsäljare: regelverket i brief 118 (nedan). Samlingar på EditorialCard: `largeShare` / `smallShare` av kortets
 *  bredd, högst `maxHeight` hög. */
export const logo = {
  /** Regelverket för butikslogotyper (brief 118): plattans inre luft (6 uppe/nere,
   *  10 på sidorna), målytan som andel av plattans innerruta (alla logotyper
   *  täcker ungefär lika stor yta; breda begränsas av bredden, kvadratiska av
   *  höjden), cirkelns inre ruta (kvadrat, `circleInset` luft per sida av
   *  diametern) och dess målyta, och minsta textstorlek för namnet på plattan. */
  platePaddingX: 10,
  platePaddingY: 6,
  plateArea: 0.42,
  circleInset: 0.15,
  circleArea: 0.32,
  nameMinFont: 11,
  /** Plattans bredd på varumärkeskortet (PartnerCard) som andel av kortets bredd. */
  plateShare: 0.6,
  largeShare: 0.65, // brief 51 (0,6 i brief 47)
  smallShare: 0.85, // brief 51 (0,75 i brief 47)
  maxHeight: 72, // brief 51 (36 i brief 47)
  /** Logotypcirkeln i Partnerdetaljens huvud (före brief 65). */
  headerCircle: 64,
  /** Logotypcirkeln bredvid namnet på Partnerdetaljens hero (brief 65). */
  heroCircle: 48,
} as const;

/** Nedre menyn (brief 46, 49, 50). Etikettblockets underkant ligger `labelBottom`
 *  (36) från skärmkanten på enheter med safe area nedtill, `labelBottomNoInset`
 *  (24) utan. Flikraden har `sideInset` (18 sedan brief 50, 28 i brief 49) sidomarginal. */
export const tabBar = {
  rowHeight: 56,
  /** Flikikonernas ruta (brief 50; prova 28 eller 32). Glyfen fyller ca 73 %, dvs. ca 23 synligt vid 32.
   *  Ikon + 3 + etikettens radhöjd 14 måste rymmas i `rowHeight` (högst 39). */
  iconSize: 28, // brief 52 (32 i brief 50)
  iconLabelGap: 3,
  labelBottom: 36,
  labelBottomNoInset: 24,
  sideInset: 18,
} as const;

/** Hem-toppen (brief 46, 49, 51): toppraden 44, avatar 40, logotyp 12 (™ visas från 40),
 *  filterpillar 36. */
export const homeHeader = {
  rowHeight: 44,
  avatar: 44, // 32 före brief 51, 40 före brief 83
  logoHeight: 12,
  logoTrademarkMinHeight: 40,
  filterPillHeight: 36,
} as const;

/** Avatar på profilvyn (brief 37). Rader använder `listRow.compactThumb` (48). */
export const profileAvatar = 96;

/** Profilpanelen (brief 135): andel av skärmens bredd (332 på 390) och avataren överst. */
export const profilePanel = {
  widthRatio: 0.85,
  avatar: 64,
} as const;

/** Vy-växlare (segmentkontroll med ikoner, brief 35): knapp 38 × 30, inre luft 3. */
export const segmented = {
  itemWidth: 38,
  itemHeight: 30,
  padding: 3,
  gap: 2,
} as const;

/** Snackbar (brief 33, 61): alltid full bredd (skärmbredd minus marginaler) upp till maxWidth, miniatyr 40,
 *  40 px från botten när flikfältet inte syns. */
export const snackbar = {
  thumb: 40,
  padding: 10,
  bottomOffset: 40,
  /** Plus/minus-märke på miniatyren (brief 71): cirkel 18 inklusive kant 1,5 i snackbarens yta, ikon 12. */
  badge: { size: 18, icon: 12, border: 1.5 },
} as const;

/** Sidindikator (PagerDots, brief 19): cirkel 6, aktiv punkt 18 lång, avstånd 6. */
export const pagerDots = {
  size: 6,
  activeLength: 18,
  gap: 6,
  inactiveOpacity: 0.4,
  /** Direkt på foto (heron, brief 21): högre, eftersom ingen bakgrund ligger bakom. */
  inactiveOpacityOnPhoto: 0.55,
} as const;

/** "Visa fler ›" i hyllrubriker (brief 53, 57): `chevron-right` 14 med ikonsystemets
 *  linje (`icon.stroke`; 2,2 i brief 53), 2 mellan text och chevron. */
export const sectionLink = {
  chevronSize: 14,
  gap: 2,
} as const;

/** Sektionsrubrik med ledande ikon (brief 73, justerat 2026-11-27): 6 mellan ikon
 *  och text (utanför 4-punktsskalan med avsikt) och tätare till innehållet under
 *  (`spacing.sm` i stället för `spacing.md`). Gäller bara rubriker med ikon. */
export const sectionTitleIcon = {
  gap: 6,
  marginBottom: spacing.sm,
} as const;

/** Följer (brief 59): masonry 2 kolumner (`spacing.gutter` emellan) med 20 mellan
 *  korten i höjdled; en kolumn med kort i full bredd och 28 mellan. */
export const followFeed = {
  masonryRowGap: 20,
  singleRowGap: 28,
  /** En kolumn: bild 4:5 (bredd / höjd). */
  singleRatio: 4 / 5,
} as const;

/** Hitta (brief 53): idékort 240 × 160, kategorikort 109 × 150, områdeskort 92 höga
 *  (bredden räknas fram: två kolumner inom skärmmarginalen). */
export const findCards = {
  idea: { width: 240, height: 160 },
  category: { width: 109, height: 150 },
  /** Kategoriraden på Hitta rullar i sidled: egen sidomarginal och kortavstånd. */
  categoryRowMargin: 20,
  categoryGap: 12,
  areaHeight: 92,
  /** Förstoringsglaset före idékortets titel. */
  ideaIcon: 16,
  /** "Fråga om …" i kategorivyn (brief 54): pill 40 hög. */
  askChipHeight: 40,
} as const;

/** Filter och sortering i produktlistor (brief 77, design.md §8n). */
export const filterList = {
  /** Skärmens innehåll → filterrad (24 sedan brief 79, var 16). */
  rowTop: spacing.xl,
  /** Kategorivyns kortrad med underkategorier → filterrad (brief 108). */
  cardsToRow: spacing.xl,
  /** Filterrad → resultatrad (8 sedan brief 79, var 4). */
  rowToResult: spacing.sm,
  /** Resultatrad → grid. */
  resultToGrid: spacing.sm,
  /** Antalsmärket i Filter-pillen: cirkel 18, 6 efter texten. */
  countBadge: 18,
  countBadgeGap: 6,
  countBadgePadding: 5,
  resultBarHeight: 44,
  /** Ikoner: sortering och filter 16, stäng och chevron (sheeten) 14. */
  icon: 16,
  smallIcon: 14,
  /** Filter-sheeten: rad 44, färgprov 20 med 1 px kant, "Visa alla" efter fem värden. */
  sheetRow: 44,
  swatch: 20,
  swatchBorder: 1,
  showAllAfter: 5,
  /** Mått (brief 109): de åtta vanligaste i listan som pillar, resten bakom "Visa alla (N)". */
  dimensionsTop: 8,
  /** Reglaget: spår 4, handtag 28, steg 100 kr. */
  sliderTrack: 4,
  sliderThumb: 28,
  priceStep: 100,
} as const;

/** Dialogens inmatningsfält (brief 81): som AskBar, skicka-knapp 40 inne i fältet,
 *  växer till fyra rader. */
export const dialogInput = {
  sendSize: 40,
  maxLines: 4,
} as const;

/** Skriver-indikatorn i dialogen (brief 81, mindre i brief 82): punkter 6 med 3
 *  emellan, hopp 3 px, cykel 1 s; Minska rörelse pulserar opaciteten ned till dimOpacity. */
export const typingDots = {
  size: 6,
  gap: 3,
  jump: 3,
  cycle: 1000,
  dimOpacity: 0.35,
} as const;

/** ScreenHeader: den stora rubriken spacing.sm under toppbaren (brief 83, 84). */
export const screenHeader = {
  titleTop: spacing.sm,
} as const;

/** Flikarnas rubrikrad (brief 83): samma y-position och höjd på Hem, Följer,
 *  Hitta och Sparat. spacing.sm under safe area (som TopBar på skärmarna under),
 *  fast höjd 44, innehållet centreras. */
export const tabHeader = {
  top: spacing.sm,
  rowHeight: touchTarget,
} as const;

/** Sparat (brief 85): flikarnas understrykning → raden Sparade produkter. */
export const savedList = {
  tabsToSaved: spacing.xl,
} as const;

/** Delade önskelistor (brief 137, wireframes.md §11): mottagarnas avatar i
 *  Hantera delning, gränserna för önskemål och stegaren. */
export const wishlist = {
  memberAvatar: 40,
  quantityMax: 10,
  noteMax: 140,
} as const;

/** Siffra för väntande (CountDot, brief 144b): röd cirkel 18 som växer till pill vid två siffror. */
export const countDot = {
  size: 18,
  padding: 5,
} as const;
