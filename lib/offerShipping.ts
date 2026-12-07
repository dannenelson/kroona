// Frakt per erbjudande (brief 115). Datan har bara en fraktext (`offer.shipping`):
// inläsningen skriver "Fri frakt" eller "Frakt 49 kr" ur filens delivery_cost,
// seeden fritext. Beloppet läses bara ur de mönster som anger det uttryckligen;
// allt annat är okänt (ingen gissning).
import type { Offer } from '../types/catalog';

const FREE = /^fri frakt$/i;
const AMOUNT = /^frakt (\d+(?:,\d+)?) kr$/i;
const FREE_OVER = /^fri frakt över (\d+) kr\b/i;

/** Fraktens belopp i kronor (fri = 0), eller undefined när källan inte anger det. */
export function shippingCost(offer: Pick<Offer, 'shipping' | 'price'>): number | undefined {
  const text = offer.shipping?.trim() ?? '';
  if (FREE.test(text)) return 0;
  const amount = AMOUNT.exec(text);
  if (amount) return Number(amount[1].replace(',', '.'));
  // "Fri frakt över 500 kr …": fri när varan själv når gränsen, annars okänt.
  const over = FREE_OVER.exec(text);
  if (over && offer.price >= Number(over[1])) return 0;
  return undefined;
}

/** Kort fraktrad under priset ("Fri frakt", "Frakt 49 kr"), eller undefined. */
export function shippingLabel(offer: Pick<Offer, 'shipping' | 'price'>): string | undefined {
  const cost = shippingCost(offer);
  if (cost === undefined) return undefined;
  return cost === 0 ? 'Fri frakt' : `Frakt ${String(cost).replace('.', ',')} kr`;
}

/**
 * Priset som visas och sorteras på (brief 115, "Inkl. frakt"). På: varans pris
 * plus känd frakt (fri = 0); okänd frakt ger varans pris och `known: false`.
 */
export function offerTotal(offer: Pick<Offer, 'shipping' | 'price'>, includeShipping: boolean): { price: number; known: boolean } {
  if (!includeShipping) return { price: offer.price, known: true };
  const cost = shippingCost(offer);
  return cost === undefined ? { price: offer.price, known: false } : { price: offer.price + cost, known: true };
}

type Sortable = Pick<Offer, 'shipping' | 'price' | 'stock'>;

/**
 * Jämförelse: lägsta pris först; med frakt sorteras okänd frakt efter de kända.
 * Slut i lager sist oavsett pris (brief 116), inom slut-gruppen samma ordning.
 * Okänt lager räknas inte som slut.
 */
export function compareOffers(includeShipping: boolean) {
  return (a: Sortable, b: Sortable) => {
    const outA = a.stock === 'out_of_stock';
    const outB = b.stock === 'out_of_stock';
    if (outA !== outB) return outA ? 1 : -1;
    const x = offerTotal(a, includeShipping);
    const y = offerTotal(b, includeShipping);
    if (x.known !== y.known) return x.known ? -1 : 1;
    return x.price - y.price;
  };
}

/** Erbjudanden i neutral ordning; begagnat grupperat per tjänst sorteras inom och mellan grupperna. */
export function sortOffers<T extends Sortable>(offers: readonly T[], includeShipping: boolean): T[] {
  return [...offers].sort(compareOffers(includeShipping));
}

export function sortOfferGroups<T extends Sortable, G extends { offers: T[] }>(
  groups: readonly G[],
  includeShipping: boolean,
): G[] {
  const compare = compareOffers(includeShipping);
  return groups
    .map((g) => ({ ...g, offers: sortOffers(g.offers, includeShipping) }))
    .sort((a, b) => compare(a.offers[0], b.offers[0]));
}
