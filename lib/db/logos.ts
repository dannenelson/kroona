// Logotyper (brief 87): adresser till SVG-filer i Storage. SVG-texten hämtas
// via TanStack Query (cachas) och ritas med SvgXml med filens egna färger.
// Logotyperna byter inte färg mellan ljust och mörkt läge: Kroonas
// samlingslogotyper är vita (ritas över foto). Butikernas följer regelverket
// i brief 118 (lib/logoLayout.ts): ljus platta, beskurna, samma optiska yta.
import type { FC } from 'react';
import type { SvgProps } from 'react-native-svg';

export type LogoComponent = FC<SvgProps>;

/** Samlingslogotypernas proportion (90 × 45). Butikslogotyperna är beskurna och läser sin proportion ur filen (brief 118). */
export const LOGO_ASPECT = 2;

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
