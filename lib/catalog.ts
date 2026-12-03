// Urvalsfunktioner för datamodellen (brief 12). Rena funktioner: all data tas
// som argument med appens dummydata som standard, så att de går att testa med
// egna data. Produktlistor returneras i kortformatet (Product) som ProductCard läser.
import type { Offer, OfferCondition, Retailer } from '../types/catalog';

export { toCardProduct } from './cardProduct';

const byPrice = (a: Offer, b: Offer) => a.price - b.price;

/** Erbjudanden för en produkt, valfritt filtrerade på skick och sorterade på pris. */
export function getOffers(
  productId: string,
  opts: { condition?: OfferCondition; sort?: 'price' } = {},
  offers: readonly Offer[],
): Offer[] {
  const list = offers.filter(
    (o) => o.productId === productId && (!opts.condition || o.condition === opts.condition),
  );
  return opts.sort === 'price' ? [...list].sort(byPrice) : list;
}

/** "Köp hos": nya erbjudanden, sorterbara (default pris). */
export function getNewOffers(
  productId: string,
  sort: 'price' | 'none' = 'price',
  offers: readonly Offer[],
): Offer[] {
  return getOffers(productId, { condition: 'new', sort: sort === 'price' ? 'price' : undefined }, offers);
}

/**
 * "Finns begagnad hos": begagnade erbjudanden grupperade per tjänst, med fast
 * prissortering (billigast först inom gruppen, grupperna efter sitt lägsta pris).
 */
export function getUsedOffersByService(
  productId: string,
  offers: readonly Offer[],
  retailers: readonly Retailer[],
): { retailer: Retailer; offers: Offer[] }[] {
  const used = getOffers(productId, { condition: 'used', sort: 'price' }, offers);
  const groups = new Map<string, Offer[]>();
  for (const o of used) groups.set(o.retailerId, [...(groups.get(o.retailerId) ?? []), o]);
  return [...groups.entries()]
    .map(([retailerId, list]) => ({ retailer: retailers.find((r) => r.id === retailerId), offers: list }))
    .filter((g): g is { retailer: Retailer; offers: Offer[] } => g.retailer !== undefined)
    .sort((a, b) => a.offers[0].price - b.offers[0].price);
}

/** Alla bilder för en produkt: kanonisk bild först, sedan eventuella extra. */
export function getProductImages(product: { imageUrl: string; images?: string[] }): string[] {
  return [product.imageUrl, ...(product.images ?? [])];
}

/** Lägsta pris för en produkt, valfritt per skick. `undefined` om inget erbjudande finns. */

export function getLowestPrice(
  productId: string,
  condition: OfferCondition | undefined,
  offers: readonly Offer[],
): number | undefined {
  const prices = getOffers(productId, { condition }, offers).map((o) => o.price);
  return prices.length ? Math.min(...prices) : undefined;
}


/** Återförsäljare efter id. */
export function getRetailer(
  retailerId: string,
  retailers: readonly Retailer[],
): Retailer | undefined {
  return retailers.find((r) => r.id === retailerId);
}

/**
 * Varumärkets profil (brief 65, tillägg): återförsäljaren av typen varumärke
 * vars `brandName` är produktens märke. Undefined om märket saknar profil.
 */
export function getRetailerForBrand(
  brand: string,
  retailers: readonly Retailer[],
): Retailer | undefined {
  return retailers.find((r) => r.retailerType === 'brand' && r.brandName === brand);
}






/** Bilden för ett kort eller en miniatyr: tumnageln (brief 97), annars originalet. */
export function cardImage(product: { thumbUrl?: string; imageUrl: string } | undefined): string | undefined {
  if (!product) return undefined;
  return product.thumbUrl ?? (product.imageUrl || undefined);
}
