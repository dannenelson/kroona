// Vilka områden ett företag finns i (brief 65), till raden under namnet på
// Partnerdetaljens hero, t.ex. "Möbler · Hemmakontor". Datan har inga områden
// per företag, så de härleds ur företagets produkter:
// 1. Kategorierna Kläder, Möbler och Elektronik som någon produkt tillhör.
// 2. "Begagnat" för andrahandstjänster.
// 3. Områdena där minst en av företagets produkter ingår.
// Högst `limit` delar, i den ordningen. Datan tas som argument (brief 87).
import type { Area, Retailer } from '../types/catalog';
import type { Product, ProductCategory } from '../types/product';
import { getProductsForArea } from './catalog';
import { CATEGORY_LABEL } from './productFilters';

const CATEGORY_ORDER: ProductCategory[] = ['kläder', 'möbler', 'elektronik'];

export function getRetailerAreas(
  retailer: Retailer,
  products: readonly Product[],
  areas: readonly Area[],
  limit = 3,
): string[] {
  const categories = CATEGORY_ORDER.filter((c) => products.some((p) => p.category === c)).map((c) => CATEGORY_LABEL[c]);
  const used = retailer.retailerType === 'secondhand' ? ['Begagnat'] : [];
  const areaNames = areas.filter((a) => getProductsForArea(a, products).length > 0).map((a) => a.name);
  return [...categories, ...used, ...areaNames].slice(0, limit);
}
