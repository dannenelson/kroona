// Delningslänken till en önskelista (brief 137, wireframes.md §11a, §11c).
//
// Det som delas är alltid webbadressen https://kroona.com/o/<token>. På iOS
// öppnar den appen med universal links (brief 140), annars webbsidan
// (brief 139). I appen leder routen app/o/[token].tsx till listan.
//
// Filen drar inte in Expo: scripts/verify-wishlist-link.ts testar den i Node
// (brief 145b). Utvecklarlänken (appens egen adress) ligger därför i
// components/wishlist/ShareWishlistStep.tsx.

/** Webbadressen till listan, den som delas. */
export function wishlistShareUrl(token: string): string {
  return `https://kroona.com/o/${encodeURIComponent(token)}`;
}

/**
 * Token ur en länk till en önskelista, eller null. Godtar bara
 * https://kroona.com/o/<token> och kroona://o/<token>, med 16–64 tecken ur
 * A–Z a–z 0–9 _ - (samma regel som webbsidan, som också godtar ett
 * snedstreck sist). Annan domän, http, andra sökvägar, frågetecken, # och
 * fler delar ger null.
 */
const WISHLIST_LINK = /^(?:https:\/\/kroona\.com\/o\/|kroona:\/\/o\/)([A-Za-z0-9_-]{16,64})\/?$/;

export function parseWishlistToken(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null;
  return WISHLIST_LINK.exec(url)?.[1] ?? null;
}
