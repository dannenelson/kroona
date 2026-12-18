// Delningslänken till en önskelista (brief 137, wireframes.md §11a, §11c).
//
// Det som delas är alltid webbadressen https://kroona.com/o/<token>. Den
// öppnar appen när universal links och App Links finns (brief 139), annars
// webbsidan (brief 138). I appen leder routen app/o/[token].tsx till listan.
//
// Utvecklingsläget: innan 139 finns öppnas länken med appens egen adress.
// I en byggd app är det kroona://o/<token>; i Expo Go
// exp://<dator>:<port>/--/o/<token>, eftersom Expo Go inte tar emot
// adresser med schemat kroona://. expo-linking ger rätt adress i båda.
import * as Linking from 'expo-linking';

/** Webbadressen till listan, den som delas. */
export function wishlistShareUrl(token: string): string {
  return `https://kroona.com/o/${encodeURIComponent(token)}`;
}

/** Appens egen adress till listan (bara för utvecklingsläget, se ovan). */
export function wishlistAppUrl(token: string): string {
  return Linking.createURL(`o/${encodeURIComponent(token)}`);
}
