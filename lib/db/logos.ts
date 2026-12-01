// Logotyper (brief 87): adresser till SVG-filer i Storage. SVG-texten hämtas
// via TanStack Query (cachas) och ritas med SvgXml med filens egna färger.
// Logotyperna byter inte färg mellan ljust och mörkt läge: Kroonas
// samlingslogotyper är vita (ritas över foto), återförsäljarnas har fast färg
// och ritas på en mörk platta (overlay.logoPlate, samma i båda teman).
import type { FC } from 'react';
import type { SvgProps } from 'react-native-svg';

export type LogoComponent = FC<SvgProps>;

/** Logotypfilernas proportion (90 × 45). */
export const LOGO_ASPECT = 2;

/**
 * DUMMY: uppmätt ur demologotyperna (brief 65). Hur stor del av 90 × 45-ramen
 * logotypens längsta synliga sida tar, per återförsäljare (slug). Ersätts när
 * företagen laddar upp egna logotyper (Fas 1).
 */
export const RETAILER_LOGO_FILL: Record<string, number> = {
  'brand-filippa-k': 0.59,
  'brand-hm': 0.5,
  'brand-lindex': 0.89,
  'store-nordic-nest': 0.72,
  'store-royal-design': 0.98,
};
