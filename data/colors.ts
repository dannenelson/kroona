// Färgtabell för filtrets färgprov (brief 77): färgnamn → hex. Färgerna är
// innehåll (produktens färg), inte UI-färger, och används bara som färgprov i
// Filter-sheeten. DUMMYDATA (Fas 0): namnen hör till produkternas påhittade
// färger och ersätts av varianternas färger i Fas 0.5.
export const PRODUCT_COLORS: Record<string, string> = {
  Svart: '#1c1c1c',
  Vit: '#f4f2ee',
  Grå: '#8e8e8e',
  Beige: '#d8c7a8',
  Brun: '#7a5236',
  Blå: '#2f4a7a',
  Grön: '#4f6b45',
  Röd: '#b3322b',
};

/** Färgerna i den ordning filtret visar dem. */
export const COLOR_ORDER = Object.keys(PRODUCT_COLORS);
