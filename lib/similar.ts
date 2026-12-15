// Urvalet "Liknande" (brief 131): samma för sektionen på Produktdetalj och
// listvyn "Liknande <namn>" (app/similar/[id].tsx).
import { categorySlugOf } from './db/map';
import type { ListSelection } from './db/list';
import type { Product } from '../types/product';

/**
 * Produkten finns inte i listmotorn när den inte säljs (brief 111): då samma
 * kategori, utan likhetsordningen som kräver produkten i listmotorn.
 */
export function similarSelection(product: Product): ListSelection {
  const category = categorySlugOf(product);
  return product.unavailable ? { category, exclude_product: product.id } : { similar_to: product.id, category };
}
