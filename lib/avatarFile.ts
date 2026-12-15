// Profilbildens fil (brief 133): från vald bild till en liten JPEG i bucketen
// `avatars`. Varje bild får en ny adress (`<user_id>/<tidsstämpel>.jpg`), så att
// en ny bild aldrig fastnar i cachen.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';

const BUCKET = 'avatars';
/** Sidan i px; räcker för den största avataren (96 pt) på en 3x-skärm. */
const SIZE = 512;
const QUALITY = 0.8;

/**
 * Kvadratisk 512 × 512 JPEG. Bilden ritas om från pixlarna, så EXIF (även plats)
 * följer inte med. Beskärningen i väljaren är redan 1:1; skiljer sidorna sig
 * ändå tas mitten, så att bilden aldrig trycks ihop.
 */
export async function prepareAvatar(picked: { uri: string; width: number; height: number }): Promise<string> {
  const context = ImageManipulator.manipulate(picked.uri);
  const side = Math.min(picked.width, picked.height);
  if (side > 0 && picked.width !== picked.height) {
    context.crop({
      originX: Math.floor((picked.width - side) / 2),
      originY: Math.floor((picked.height - side) / 2),
      width: side,
      height: side,
    });
  }
  context.resize({ width: SIZE, height: SIZE });
  const image = await context.renderAsync();
  const { uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY });
  context.release();
  image.release();
  return uri;
}

/** Tar bort användarens filer utom `keep`. Misslyckas det ligger en gammal fil kvar till nästa gång. */
async function removeFiles(userId: string, keep?: string) {
  const { data } = await supabase.storage.from(BUCKET).list(userId);
  const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((path) => path !== keep);
  if (old.length > 0) await supabase.storage.from(BUCKET).remove(old);
}

async function setAvatarUrl(userId: string, url: string | null) {
  // `select` ger fel när ingen rad ändrades (t.ex. utloggad under tiden).
  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId).select('id').single();
  if (error) throw new Error(error.message);
}

/** Laddar upp bilden, sätter `avatar_url` och tar bort den gamla filen. Ger den nya adressen. */
export async function uploadAvatar(userId: string, uri: string): Promise<string> {
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, await new File(uri).arrayBuffer(), { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  try {
    await setAvatarUrl(userId, url);
  } catch (e) {
    await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
    throw e;
  }
  await removeFiles(userId, path).catch(() => undefined);
  return url;
}

/** Nollställer `avatar_url` och tar bort filen. */
export async function removeAvatar(userId: string): Promise<void> {
  await setAvatarUrl(userId, null);
  await removeFiles(userId).catch(() => undefined);
}
