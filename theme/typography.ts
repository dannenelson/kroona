// Typografi enligt docs/design.md §4. Ett fontfamilj-namn per vikt.
// Bara Google Sans Flex (brief 120, Daniel 2026-12-09): hierarkin bärs av
// storlek, inte vikt. Rubriker 500, aldrig bold eller heavy som standard;
// stora steg har tät spärrning.
import type { TextStyle } from 'react-native';

export const fonts = {
  ui400: 'GoogleSansFlex_400Regular',
  ui500: 'GoogleSansFlex_500Medium',
  ui600: 'GoogleSansFlex_600SemiBold',
} as const;

/** Vikten bakom varje fontfamilj-namn (för webben, t.ex. portalen). */
export const fontWeights: Record<(typeof fonts)[keyof typeof fonts], number> = {
  GoogleSansFlex_400Regular: 400,
  GoogleSansFlex_500Medium: 500,
  GoogleSansFlex_600SemiBold: 600,
};

type TypeStyle = Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight' | 'letterSpacing'>;

export const typography = {
  display: { fontFamily: fonts.ui500, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  title1: { fontFamily: fonts.ui500, fontSize: 26, lineHeight: 30, letterSpacing: -0.5 },
  title2: { fontFamily: fonts.ui500, fontSize: 20, lineHeight: 24, letterSpacing: -0.3 },
  headline: { fontFamily: fonts.ui500, fontSize: 17, lineHeight: 22, letterSpacing: 0 },
  body: { fontFamily: fonts.ui400, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.ui500, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.ui400, fontSize: 12, lineHeight: 16 },
  /** Butikskortets utfällda lista (brief 117): 14/20. */
  bodySmall: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20 },
  micro: { fontFamily: fonts.ui500, fontSize: 10, lineHeight: 14 },
  /** Pris: 600, eftersom det är data att skanna och inte en rubrik (brief 122; 500 i brief 120). "kr" ärver vikten. */
  price: { fontFamily: fonts.ui600 },
  /** Produktnamn på produktkort (brief 122): tätare radhöjd än `body`. Små kort 15/19, stora 17/21. */
  productName: { fontFamily: fonts.ui400, fontSize: 15, lineHeight: 19 },
  productNameLarge: { fontFamily: fonts.ui400, fontSize: 17, lineHeight: 21 },
  /** Titel under bilden på flerbildskort (kollage, brief 52): 14/500. */
  cardTitle: { fontFamily: fonts.ui500, fontSize: 14, lineHeight: 18 },
  /** Hälsningen på Hem (brief 46). */
  greeting: { fontFamily: fonts.ui500, fontSize: 28, lineHeight: 32, letterSpacing: -0.6 },
  /** Rubrik i list- och filtervyer utan bild (kategori, område, listor; brief 54): 28/32. */
  screenTitle: { fontFamily: fonts.ui500, fontSize: 28, lineHeight: 32, letterSpacing: -0.6 },
  /** Redaktionella kort (brief 43): titel på bild, stor stående / liggande / liten. Används bara
   *  på foto, därför 600 (brief 122: uttalat undantag för läsbarheten, ingen ny standard). */
  editorialLarge: { fontFamily: fonts.ui600, fontSize: 20, lineHeight: 24 }, // 22/26 före brief 51
  editorialMedium: { fontFamily: fonts.ui600, fontSize: 18, lineHeight: 22 },
  editorialSmall: { fontFamily: fonts.ui600, fontSize: 16, lineHeight: 20 },
  /** `display` på foto (stora samlingskort utan logotyp): samma mått och spärrning, 600 (brief 122). */
  displayOnPhoto: { fontFamily: fonts.ui600, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
} satisfies Record<string, TypeStyle>;

export const letterSpacing = {
  wide: 0.5,
  caps: 1.5,
} as const;
