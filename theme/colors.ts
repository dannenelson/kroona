// Färgtokens enligt docs/design.md §0 och §2 (Apple-ren). Råa värden används
// bara här. Komponenter läser semantiska roller via useTheme().colors.
// Ingen märkesfärg: neutral gråskala, fotot är enda färgen.

const raw = {
  ink900: '#15171B',
  ink850: '#1F2227',
  ink800: '#24272D',
  ink700: '#2A2D33',
  ink600: '#353840',
  grey500: '#9298A2',
  slate500: '#686E78',
  paper50: '#F5F6F8',
  paper100: '#E9EBEE',
  paper150: '#E2E5E9',
  paper200: '#DCDFE3',
  white: '#FFFFFF',
  /** Fel och destruktiva val (brief 91): 5,2:1 mot bg i ljust tema. */
  redLight: '#C8231A',
  /** Fel och destruktiva val (brief 91, 130): 5,4:1 mot bg i mörkt tema, 3,3:1 mot vitt (snackbarens minus). */
  redDark: '#F5554D',
  grey300: '#C4C4C4',
  // `success` används av snackbarens plusmärke (brief 130). Resten bara av
  // system-states i Hitta och av CardShowcase/ClusterCard.
  // Hållbarhet visas neutralt (design.md §0). Städas när de filerna tas bort.
  green: '#4A9E5C',
  greenDeep: '#2F7D43',
  greenNight: '#0C1A0E',
  greenMist: '#E4F1E7',
  amber: '#C08A4A',
  amberDeep: '#8A5A1C',
} as const;

export type ColorRoles = {
  bg: string;
  surface: string;
  /** §0 `surface2`: pill, sekundär knapp, bubbla. */
  surfaceRaised: string;
  /** Nedtryckt yta. */
  pressed: string;
  /** §0 `line`: hårlinjer och kanter. */
  border: string;
  /** §0 `sep`: avdelare i grupperade listor och menyer. */
  sep: string;
  /** Bakgrund bakom bilder innan de laddat. */
  placeholder: string;
  /** Shimmerns band över skelettets block (brief 107): bara något ljusare än `placeholder`. */
  placeholderShimmer: string;
  /** §0 `text`. Används också som yta för vald (inverterad) state. */
  textPrimary: string;
  /** §0 `mute`: sekundär text, ej vald flik. */
  textSecondary: string;
  /** §0 har bara två textnivåer, tertiär = `mute`. */
  textTertiary: string;
  /** Kontextmenyns yta (över blur). */
  menu: string;
  /** Dämpning bakom en lyft meny. */
  scrim: string;
  /** Bakom Sheet (brief 34): kraftigare än `scrim`, skärmen under ska bara anas. */
  sheetScrim: string;
  /** Kort-sheetens yta (brief 40): `surface` nästan solid (0,96), släpper inte igenom innehållet bakom. */
  sheetCard: string;
  /** Mörk overlay bakom kort-sheeten (brief 40), mörk i båda teman som YouTube/Instagram. */
  sheetCardScrim: string;
  /** Den nedtonade appen bakom profilpanelen (brief 135). */
  panelScrim: string;
  /** Inre kantlinje på bildkort med text på bilden (brief 43): vit 12 % / mörk 10 %. */
  imageEdge: string;
  /** Växel (Switch) på: spåret i textfärg, som vald pill (inverterad). */
  switchTrackOn: string;
  /** Växel av: spåret i upphöjd yta. */
  switchTrackOff: string;
  /** Reglaget när växeln är på: motsatt färg mot spåret (bakgrunden). Av: `textPrimary`. */
  switchThumbOn: string;
  success: string;
  successSubtle: string;
  warning: string;
  /** Fel, destruktiva val och notispricken (brief 91). Klarar AA mot bg och surface i båda teman. */
  danger: string;
};

export const darkColors: ColorRoles = {
  bg: raw.ink900,
  surface: raw.ink850,
  surfaceRaised: raw.ink700,
  pressed: raw.ink600,
  border: 'rgba(255,255,255,0.10)',
  sep: 'rgba(255,255,255,0.07)',
  placeholder: raw.ink800,
  placeholderShimmer: 'rgba(255,255,255,0.05)',
  textPrimary: raw.paper50,
  textSecondary: raw.grey500,
  textTertiary: raw.grey500,
  menu: 'rgba(44,46,52,0.80)',
  scrim: 'rgba(8,9,11,0.40)',
  sheetScrim: 'rgba(8,9,11,0.88)', // 0.72 före brief 80
  sheetCard: 'rgba(31,34,39,0.96)', // ink850 vid 0,96
  sheetCardScrim: 'rgba(8,9,11,0.60)',
  panelScrim: 'rgba(0,0,0,0.45)',
  imageEdge: 'rgba(255,255,255,0.12)',
  switchTrackOn: raw.paper50,
  switchTrackOff: raw.ink700,
  switchThumbOn: raw.ink900,
  success: raw.green,
  successSubtle: raw.greenNight,
  warning: raw.amber,
  danger: raw.redDark,
};

export const lightColors: ColorRoles = {
  bg: raw.paper50,
  surface: raw.white,
  surfaceRaised: raw.paper100,
  pressed: raw.paper200,
  border: 'rgba(21,23,27,0.10)',
  sep: 'rgba(21,23,27,0.07)',
  placeholder: raw.paper150,
  placeholderShimmer: 'rgba(255,255,255,0.55)',
  textPrimary: raw.ink900,
  textSecondary: raw.slate500,
  textTertiary: raw.slate500,
  menu: 'rgba(255,255,255,0.82)',
  scrim: 'rgba(21,23,27,0.12)',
  // Ljust tema: ljus slöja (paper50), så att mörk text och fält förblir läsbara.
  sheetScrim: 'rgba(245,246,248,0.90)', // 0.80 före brief 80
  sheetCard: 'rgba(255,255,255,0.96)', // white vid 0,96
  sheetCardScrim: 'rgba(21,23,27,0.40)',
  panelScrim: 'rgba(21,23,27,0.35)',
  imageEdge: 'rgba(21,23,27,0.10)',
  switchTrackOn: raw.ink900,
  switchTrackOff: raw.paper100,
  switchThumbOn: raw.paper50,
  success: raw.greenDeep,
  successSubtle: raw.greenMist,
  warning: raw.amberDeep,
  danger: raw.redLight,
};

/**
 * Personavatarer (brief 123, design.md §2): platta, dämpade färger för personer
 * utan egen bild, valda ur användarens id (`lib/avatar.ts`). Samma i båda
 * temana; alla bär vit text (AA för stor text, minst 3:1). Det enda stället med
 * färg utanför innehållet: användare är innehåll.
 */
export const avatarPalette = ['#5B7FA6', '#628E6E', '#B07A5A', '#8A6FA8', '#9E7C46', '#548C8C', '#A8687A', '#7A8794'] as const;
/** Initialen på en genererad avatar. */
export const avatarInk = raw.white;

// Foto-overlayer: fasta och identiska i båda teman (design.md §2).
// Innehåll på foto är alltid vitt (onPhoto).
export const overlay = {
  onPhoto: raw.white,
  /** Lightboxens bakgrund: alltid mörk, oavsett tema (brief 19). */
  lightboxBg: raw.ink900,
  onPhotoSecondary: raw.grey300,
  /** Dämpning över profilbilden medan den sparas (brief 133), så att den vita indikatorn syns. */
  avatarBusy: 'rgba(14,16,20,0.32)',
  scrimSoft: 'rgba(14,16,20,0.6)',
  // TODO(design): scrimen slutar i solid rgba(14,16,20,1). I ljust tema
  // möter den bg med en tydlig mörk kant (öppen designfråga).
  scrimStops: {
    colors: [
      'rgba(14,16,20,0)',
      'rgba(14,16,20,0.56)',
      'rgba(14,16,20,0.75)',
      'rgba(14,16,20,1)',
    ] as [string, string, ...string[]],
    locations: [0, 0.4, 0.65, 1] as [number, number, ...number[]],
  },
  /** Toningar för kort utan bild i "Fortsätt där du var" (uppföljning brief 66).
   *  Fasta i båda teman (som foto), mörka nog för vit text och ikon, låg mättnad. Väljs
   *  stabilt per post (samma id ger samma toning). Diagonal, ljusare uppe till vänster. */
  continueGradients: [
    // Mindre mättade (uppföljning brief 66): gråtoner med en svag färgton, så
    // att de skiljer sig åt men inte drar blicken från bildkorten.
    ['#3E4554', '#181B21'],
    ['#4F4349', '#1D1A1C'],
    ['#3D4B47', '#171C1B'],
    ['#4E473E', '#1D1B18'],
    ['#464350', '#1A191E'],
    ['#3C4951', '#16191C'],
    ['#49493D', '#1B1B17'],
  ] as [string, string][],
  /** Mörk tint bakom statusfältet över bilder, BARA i mörkt läge (vit statustext).
   *  `alpha` är toppvärdet (överst); den fasas ut enligt edgeBlur.statusTint. */
  statusBarTint: { color: raw.ink900, alpha: 0.32 },
  /** Svagare toning på Partnerdetaljens lägre hero (brief 65): kortare och
   *  mjukare än scrimStops, slutar på 70 % (text på den är fortfarande vit). */
  heroScrimSoft: {
    colors: ['rgba(14,16,20,0)', 'rgba(14,16,20,0.35)', 'rgba(14,16,20,0.7)'] as [string, string, ...string[]],
    locations: [0, 0.45, 1] as [number, number, ...number[]],
  },
  /** Platta bakom återförsäljarlogotyper (brief 47): samma mörka yta i båda
   *  teman (ink850), eftersom flera logotyper är vita. Kant vit 12 %. */
  logoPlate: raw.ink850,
  logoPlateEdge: 'rgba(255,255,255,0.12)',
  /** Ljus platta på butikskortet (brief 117): nära vit i båda teman, för
   *  logotyper i mörk variant; text på den i `logoPlateInk`. Vita logotyper
   *  står kvar på den mörka plattan (`logoPlate`) tills portalen ger varianter. */
  logoPlateLight: raw.paper50,
  logoPlateInk: raw.ink900,
  /** Undertext på foto (redaktionella kort, brief 43): vit 76 %. */
  onPhotoMuted: 'rgba(255,255,255,0.76)',
  /** Toning i botten av redaktionella kort (brief 43), mörk #0E1014. */
  editorialFade: {
    colors: ['rgba(14,16,20,0)', 'rgba(14,16,20,0.56)', 'rgba(14,16,20,0.78)'] as [string, string, ...string[]],
    colorsSmall: ['rgba(14,16,20,0)', 'rgba(14,16,20,0.5)', 'rgba(14,16,20,0.76)'] as [string, string, ...string[]],
    locations: [0, 0.5, 1] as [number, number, ...number[]],
  },
  // Kantblurens toning över foto (överst på Produktdetalj).
  photoFade: ['rgba(0,0,0,0.4)', 'rgba(0,0,0,0)'] as [string, string],
} as const;

// Kantblurens toning mot bakgrunden (EdgeFade). Alfa på bg vid stoppen.
export const edgeFadeStops = {
  top: { alphas: [0.8, 0.5, 0], locations: [0, 0.45, 1] },
  /** Vågig toppkant (brief 11): glesare toning så den inte känns som ett lock
   *  över ljusa foton. Vit statusfälttext över helt vitt foto i mörkt tema: ca 4,7:1. */
  topWave: { alphas: [0.6, 0.3, 0], locations: [0, 0.45, 1] },
  bottom: { alphas: [0.96, 0.8, 0], locations: [0, 0.45, 1] },
} as const;

/** Lägger alfa på en #RRGGBB-färg, t.ex. för gradienter mot bakgrundstoken. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
