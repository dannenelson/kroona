// Vilka områden ett företag finns i (brief 65), till raden under namnet på
// Partnerdetaljens hero, t.ex. "Möbler · Hemmakontor". Datan har inga områden
// per företag, så de härleds ur företagets produkter:
// 1. Kategorierna Kläder, Möbler och Elektronik som någon produkt tillhör.
// 2. "Begagnat" för andrahandstjänster.
// 3. Områdena där minst en av företagets produkter ingår.
// Högst `limit` delar, i den ordningen. Antalen räknas av listmotorn (brief 95).
import type { Retailer } from '../types/catalog';
import type { ProductCategory } from '../types/product';
import { CATEGORY_LABEL } from './productFilters';

const CATEGORY_ORDER: ProductCategory[] = ['kläder', 'möbler', 'elektronik'];

export function getRetailerAreas(
  retailer: Retailer,
  /** Antal av företagets produkter per kategori (Kläder, Möbler, Elektronik). */
  categoryCounts: Partial<Record<string, number>>,
  /** Områdena där minst en av företagets produkter ingår, i områdenas ordning. */
  areaNames: readonly string[],
  limit = 3,
): string[] {
  const categories = CATEGORY_ORDER.filter((c) => (categoryCounts[c] ?? 0) > 0).map((c) => CATEGORY_LABEL[c]);
  const used = retailer.retailerType === 'secondhand' ? ['Begagnat'] : [];
  return [...categories, ...used, ...areaNames].slice(0, limit);
}
