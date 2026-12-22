// Profilbildens fil (brief 133): från vald bild till en liten JPEG i bucketen
// `avatars`. Varje bild får en ny adress (`<user_id>/<tidsstämpel>.jpg`), så att
// en ny bild aldrig fastnar i cachen. Omslagsbilden (brief 143) ligger i samma
// mapp som `<user_id>/cover-<tidsstämpel>.jpg`; varje sort städar bara sina egna filer.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';
import { HIDDEN_BUCKET } from './hiddenImages';
import { profileHero } from '../theme';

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

/** Profilbild eller omslagsbild: filnamnets början och kolumnen i profiles. */
type Kind = 'avatar' | 'cover';
const COVER_PREFIX = 'cover-';
const COLUMN: Record<Kind, 'avatar_url' | 'cover_url'> = { avatar: 'avatar_url', cover: 'cover_url' };
const isKind = (kind: Kind, name: string) => (kind === 'cover') === name.startsWith(COVER_PREFIX);

/** Tar bort användarens filer av sorten utom `keep`. Misslyckas det ligger en gammal fil kvar till nästa gång. */
async function removeFiles(kind: Kind, userId: string, keep?: string) {
  const { data } = await supabase.storage.from(BUCKET).list(userId);
  const old = (data ?? [])
    .filter((f) => isKind(kind, f.name))
    .map((f) => `${userId}/${f.name}`)
    .filter((path) => path !== keep);
  if (old.length > 0) await supabase.storage.from(BUCKET).remove(old);
  await removeHiddenFiles(kind, userId);
}

/**
 * En bild som Kroona har dolt ligger i den privata bucketen moderation (brief
 * 145b). När ägaren byter eller tar bort bilden är den inte längre dold, och
 * filen tas bort som en vanlig gammal bild. Databasen tillåter bara att filer
 * som inte längre är dolda tas bort.
 */
async function removeHiddenFiles(kind: Kind, userId: string) {
  const { data } = await supabase.storage.from(HIDDEN_BUCKET).list(userId);
  const old = (data ?? []).filter((f) => isKind(kind, f.name)).map((f) => `${userId}/${f.name}`);
  if (old.length > 0) await supabase.storage.from(HIDDEN_BUCKET).remove(old);
}


async function setUrl(kind: Kind, userId: string, url: string | null) {
  // `select` ger fel när ingen rad ändrades (t.ex. utloggad under tiden).
  const { error } = await supabase.from('profiles').update({ [COLUMN[kind]]: url }).eq('id', userId).select('id').single();
  if (error) throw new Error(error.message);
}

/** Laddar upp bilden, sätter kolumnen och tar bort den gamla filen. Ger den nya adressen. */
async function upload(kind: Kind, userId: string, uri: string): Promise<string> {
  const path = `${userId}/${kind === 'cover' ? COVER_PREFIX : ''}${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, await new File(uri).arrayBuffer(), { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  try {
    await setUrl(kind, userId, url);
  } catch (e) {
    await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
    throw e;
  }
  await removeFiles(kind, userId, path).catch(() => undefined);
  return url;
}

/** Nollställer kolumnen och tar bort filen. */
async function remove(kind: Kind, userId: string): Promise<void> {
  await setUrl(kind, userId, null);
  await removeFiles(kind, userId).catch(() => undefined);
}

export const uploadAvatar = (userId: string, uri: string) => upload('avatar', userId, uri);
export const removeAvatar = (userId: string) => remove('avatar', userId);
export const uploadCover = (userId: string, uri: string) => upload('cover', userId, uri);
export const removeCover = (userId: string) => remove('cover', userId);

/** Omslagets bredd/höjd (4:3), ur `profileHero` så att bild och hero inte glider isär. */
export const COVER_ASPECT = profileHero.aspect / profileHero.heightShare;
/** Största bredd i px. */
const COVER_MAX_WIDTH = 1600;

/**
 * Omslagsbild (brief 143): beskuren till coverns format (mitten om väljaren gav
 * något annat) och högst 1 600 px bred, JPEG. Ritas om från pixlarna, så EXIF
 * följer inte med.
 */
export async function prepareCover(picked: { uri: string; width: number; height: number }): Promise<string> {
  const context = ImageManipulator.manipulate(picked.uri);
  let { width, height } = picked;
  if (width > 0 && height > 0 && Math.abs(width / height - COVER_ASPECT) > 0.01) {
    const cropWidth = Math.min(width, Math.round(height * COVER_ASPECT));
    const cropHeight = Math.min(height, Math.round(cropWidth / COVER_ASPECT));
    context.crop({
      originX: Math.floor((width - cropWidth) / 2),
      originY: Math.floor((height - cropHeight) / 2),
      width: cropWidth,
      height: cropHeight,
    });
    width = cropWidth;
    height = cropHeight;
  }
  if (width > COVER_MAX_WIDTH) context.resize({ width: COVER_MAX_WIDTH, height: Math.round(COVER_MAX_WIDTH / COVER_ASPECT) });
  const image = await context.renderAsync();
  const { uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY });
  context.release();
  image.release();
  return uri;
}
