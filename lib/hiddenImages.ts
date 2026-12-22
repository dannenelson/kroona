// Dolda bilder (brief 145b): en profil- eller omslagsbild som Kroona har dolt
// ligger i den privata bucketen moderation under samma sökväg som förut. Bara
// ägaren och Kroona-admin får läsa den, via en signerad adress.
import { supabase } from './supabase';

export const HIDDEN_BUCKET = 'moderation';
/** Den signerade adressens giltighet (en timme). Profilen läses om oftare än så. */
export const HIDDEN_URL_SECONDS = 60 * 60;

/** Signerad adress till en dold bild; null om det inte går (t.ex. inte ens egen). */
export async function hiddenImageUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(HIDDEN_BUCKET).createSignedUrl(path, HIDDEN_URL_SECONDS);
  return data?.signedUrl ?? null;
}
