// Varumärkessidor (brief 112): alla varumärken har en sida på Partnerdetalj.
// Ett varumärke med ägare visas som förut via organisationen (`Retailer` av
// typen brand). Ett varumärke utan ägare (skapat från ett flöde, t.ex. de från
// HomeRoom) får en sida byggd ur varumärket: id = varumärkets slug, ingen
// beskrivning, logotyp, certifikat eller initiativ. Samma nyckel används för
// Följ (follows: target_type 'brand').
import type { Retailer } from '../types/catalog';

/** Ett aktivt varumärke (public.brands). `owned` = har en ägande organisation. */
export type Brand = { slug: string; name: string; owned: boolean };

/** Initialer som avatar: första bokstaven i de två första orden ("AC Design" → "AD"). */
export function brandInitials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s&]/gu, ' ').split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((w) => w[0]).join('');
  return (letters || name.slice(0, 1)).toUpperCase();
}

/** DUMMYDATA (som RETAILER_FOLLOWERS): ett stabilt antal följare ur sluggen. Riktig räkning är Fas 1+. */
export function dummyBrandFollowers(slug: string): number {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 12 + (h % 480);
}

/** Sidan för ett varumärke utan ägare. */
export function unownedBrandPage(brand: Brand): Retailer {
  return {
    id: brand.slug,
    kind: 'retailer',
    name: brand.name,
    retailerType: 'brand',
    brandName: brand.name,
    description: '',
    values: '',
    presence: { online: false, stores: [] },
    initial: brandInitials(brand.name),
    followers: dummyBrandFollowers(brand.slug),
    unowned: true,
  };
}

/**
 * Sidan för ett id (organisationens slug eller, för ett varumärke utan ägare,
 * varumärkets slug). Organisationen går först.
 */
export function getBrandOrRetailerPage(
  id: string,
  retailers: readonly Retailer[],
  brands: readonly Brand[],
): Retailer | undefined {
  const retailer = retailers.find((r) => r.id === id);
  if (retailer) return retailer;
  const brand = brands.find((b) => b.slug === id && !b.owned);
  return brand ? unownedBrandPage(brand) : undefined;
}

/**
 * Sidan för produktens märke (namnet på produkten): ägarens profil om
 * varumärket har en, annars varumärkets egen sida. Undefined bara om märket
 * inte finns bland de aktiva varumärkena.
 */
export function getBrandPage(
  brandName: string,
  retailers: readonly Retailer[],
  brands: readonly Brand[],
): Retailer | undefined {
  const owner = retailers.find((r) => r.retailerType === 'brand' && r.brandName === brandName);
  if (owner) return owner;
  const brand = brands.find((b) => b.name === brandName && !b.owned);
  return brand ? unownedBrandPage(brand) : undefined;
}
