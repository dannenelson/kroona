import type { CatalogProduct, Offer } from '../types/catalog';
import type { Product } from '../types/product';

/**
 * "Från" före priset (brief 131): bara när erbjudandena har olika priser, nya
 * eller begagnade, och priset som visas är det lägsta. Varianternas priser
 * räknas (`maxPrice`). Skick F säljs inte och räknas aldrig. Samma regel som
 * private.price_is_from i databasen.
 */
export function isFromPrice(price: number, offers: readonly Offer[]): boolean {
  const sold = offers.filter((o) => o.conditionGrade !== 'F');
  return sold.some((o) => (o.maxPrice ?? o.price) > price) && !sold.some((o) => o.price < price);
}

/**
 * Adapter (brief 12): härleder det gamla kortformatet från produkt + erbjudanden,
 * så att befintliga komponenter och skärmar fungerar oförändrade.
 *  - price  = lägsta nya pris, annars lägsta begagnade
 *  - isUsed = inga nya erbjudanden (bara begagnat)
 *  - isNew  = isNewArrival (märket "Nyhet")
 *  - unavailable = inget aktivt erbjudande alls (brief 111)
 * Ingen import av data här, så att data/products.ts kan använda den utan cykel.
 */
export function toCardProduct(product: CatalogProduct, offers: readonly Offer[]): Product {
  const own = offers.filter((o) => o.productId === product.id);
  const newPrices = own.filter((o) => o.condition === 'new').map((o) => o.price);
  const usedPrices = own.filter((o) => o.condition === 'used').map((o) => o.price);
  const price = newPrices.length ? Math.min(...newPrices) : usedPrices.length ? Math.min(...usedPrices) : 0;
  const card: Product = { ...product, price };
  if (isFromPrice(price, own)) card.priceIsFrom = true;
  if (product.isNewArrival) card.isNew = true;
  if (newPrices.length === 0 && usedPrices.length > 0) card.isUsed = true;
  if (product.facts?.material) card.material = product.facts.material;
  // Ingen butik säljer den (brief 111): utgångna erbjudanden räknas inte.
  if (own.length === 0) card.unavailable = true;
  return card;
}
