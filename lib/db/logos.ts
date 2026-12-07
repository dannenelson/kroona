// Logotyper (brief 87): adresser till SVG-filer i Storage. SVG-texten hämtas
// via TanStack Query (cachas) och ritas med SvgXml med filens egna färger.
// Logotyperna byter inte färg mellan ljust och mörkt läge: Kroonas
// samlingslogotyper är vita (ritas över foto), återförsäljarnas har fast färg
// och ritas på en mörk platta (overlay.logoPlate, samma i båda teman).
import type { FC } from 'react';
import type { SvgProps } from 'react-native-svg';

export type LogoComponent = FC<SvgProps>;

/**
 * Vit logotyp (brief 117): alla färger i SVG-filen är vita. Ritas på den mörka
 * plattan tills portalen ger mörka varianter; övriga på den ljusa.
 */
export function isWhiteLogo(xml: string | undefined): boolean {
  if (!xml) return false;
  const colors = [...xml.matchAll(/(?:fill|stroke)\s*[=:]\s*"?\s*([#a-zA-Z0-9]+)/g)]
    .map((m) => m[1].toLowerCase())
    .filter((c) => c !== 'none' && c !== 'currentcolor');
  return colors.length > 0 && colors.every((c) => c === 'white' || c === '#fff' || c === '#ffffff');
}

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

/**
 * DUMMY: publik adress till en produkts första bild i Storage, för statiska
 * demolistor som byggs på modulnivå (HeroRow, ContinueDialogRow, CardShowcase).
 * Följer seedens sökväg products/<data-id>/1.jpeg (mappen heter efter id:t i
 * data/products.ts, 1–20, även efter att slugen blev läsbar i brief 95).
 * Riktiga skärmar hämtar bilden från produkten via lib/db/hooks.
 */
export function productImageUrl(dataId: string): string {
  return `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/catalog/products/${dataId}/1.jpeg`;
}
