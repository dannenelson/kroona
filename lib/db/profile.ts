// Den egna profilen (brief 89): namn, handle och om den är publik. Namn och
// handle fylls av databasen när kontot blir riktigt; handle bekräftas av
// användaren första gången något görs publikt (då blir profilen publik).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { invalidateFollowData } from './personFollows';
import { isAccountPaused, isBannedWords, isGuidelinesRequired } from '../moderationErrors';
import { GUIDELINES_VERSION } from '../guidelinesConfig';
import { hiddenImageUrl } from '../hiddenImages';
import { supabase } from '../supabase';
import { useSession } from '../session';
import { userKeys } from './userHooks';
import { queryKeys } from './hooks';
import { checkDisplayName, normalizeDisplayName } from '../displayName';
import { checkBio, normalizeBio, socialEntries, type SocialLinks } from '../social';

export type OwnProfile = {
  name: string;
  handle: string | null;
  isPublic: boolean;
  avatarUrl: string | null;
  /** Omslagsbild, bio och sociala kanaler (brief 143). */
  coverUrl: string | null;
  bio: string | null;
  social: SocialLinks;
  /** Har godkänt den aktuella versionen av riktlinjerna (brief 145). */
  guidelinesOk: boolean;
  /**
   * Delar som Kroona har dolt (brief 145), med det dolda innehållet. Bara
   * ägaren ser det; kolumnen själv är tömd (namnet är "Användare").
   */
  hidden: Partial<Record<HiddenPart, string | null>>;
};

export type HiddenPart = 'name' | 'bio' | 'avatar' | 'cover';

/** Resultatet när en text sparas (brief 145: ordfiltret och riktlinjerna; brief 149: pausat konto). */
export type SaveResult = 'ok' | 'banned' | 'guidelines' | 'paused' | 'failed';

const saveError = (error: { message?: string } | null): SaveResult =>
  isAccountPaused(error) ? 'paused' : isBannedWords(error) ? 'banned' : isGuidelinesRequired(error) ? 'guidelines' : 'failed';

/** Giltigt handle: 3–30 tecken, a–z och 0–9 (samma regel som i databasen, brief 144a). */
export const HANDLE_PATTERN = /^[a-z0-9]{3,30}$/;

export async function fetchOwnProfile(userId: string): Promise<OwnProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('name, handle, is_public, avatar_url, cover_url, bio, social, guidelines_accepted_at, guidelines_version, name_hidden_at, bio_hidden_at, avatar_hidden_at, cover_hidden_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const flags = data as Record<string, unknown>;
  const anyHidden = ['name', 'bio', 'avatar', 'cover'].some((p) => flags[`${p}_hidden_at`]);
  type HiddenRow = { part: HiddenPart; value: string | null; storage_path: string | null };
  const hiddenRows = anyHidden
    ? ((await supabase.rpc('own_hidden_content')).data as HiddenRow[] | null) ?? []
    : [];
  // En dold bild ligger i den privata bucketen (brief 145b): ägaren ser den via
  // en signerad adress. Bilder som dolts före 145b har ingen sökväg och visas
  // med den gamla adressen.
  const hiddenValue = async (h: HiddenRow) => (h.storage_path ? await hiddenImageUrl(h.storage_path) : h.value);
  const hidden: OwnProfile['hidden'] = Object.fromEntries(
    await Promise.all(
      hiddenRows.filter((h) => flags[`${h.part}_hidden_at`]).map(async (h) => [h.part, await hiddenValue(h)] as const),
    ),
  );
  const row = data as {
    name: string;
    handle: string | null;
    is_public: boolean;
    avatar_url: string | null;
    cover_url: string | null;
    bio: string | null;
    social: unknown;
  };
  // Ägaren ser sitt dolda innehåll (brief 145), med raden "Dold av Kroona".
  return {
    name: hidden.name ?? row.name,
    handle: row.handle,
    isPublic: row.is_public,
    avatarUrl: hidden.avatar !== undefined ? hidden.avatar : row.avatar_url,
    coverUrl: hidden.cover !== undefined ? hidden.cover : row.cover_url,
    bio: hidden.bio !== undefined ? hidden.bio : row.bio,
    social: Object.fromEntries(socialEntries(row.social).map((e) => [e.service, e.username])),
    guidelinesOk: !!flags.guidelines_accepted_at && flags.guidelines_version === GUIDELINES_VERSION,
    hidden,
  };
}

/** Den inloggades profil (null för gäster och tills den hämtats). */
export function useOwnProfile() {
  const { userId, isAnonymous } = useSession();
  const query = useQuery({
    queryKey: userKeys.profile(userId),
    queryFn: () => fetchOwnProfile(userId!),
    enabled: !!userId && !isAnonymous,
  });
  return isAnonymous ? null : (query.data ?? null);
}

/** Svaret från kontrollen av handle (databasfunktionen handle_available). */
export type HandleCheck = 'ok' | 'taken' | 'invalid' | 'length';

/** Är handle ledigt för den inloggade? Fel eller inget nät ger null. */
export async function checkHandle(handle: string): Promise<HandleCheck | null> {
  const { data, error } = await supabase.rpc('handle_available', { p_handle: handle });
  return error ? null : (data as HandleCheck);
}

/** Byter handle och gör profilen publik/privat. Hålls ihop med cachen för profilen. */
export function useProfileActions() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: userKeys.profile(userId) });

  /** 'ok', 'taken' (unik krock i databasen), 'invalid' eller 'failed'. */
  const updateHandle = async (handle: string): Promise<'ok' | 'taken' | 'invalid' | 'guidelines' | 'paused' | 'failed'> => {
    if (!userId) return 'failed';
    if (!HANDLE_PATTERN.test(handle)) return 'invalid';
    const { error } = await supabase.from('profiles').update({ handle }).eq('id', userId);
    // Reserverat namn (brief 144a) räknas som upptaget.
    if (error) {
      if (error.code === '23505' || error.message.includes('handle_reserved')) return 'taken';
      if (isAccountPaused(error)) return 'paused';
      if (isGuidelinesRequired(error)) return 'guidelines';
      return error.code === '23514' ? 'invalid' : 'failed';
    }
    await refresh();
    // Profiler nås på handle (brief 144a): personlistan och ägarraden läses om.
    void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    void queryClient.invalidateQueries({ queryKey: ['ownerProfile'] });
    return 'ok';
  };

  /** Visningsnamnet (brief 134). Syns direkt i hälsningen, på Profil och i avatarens initial. */
  const updateName = async (text: string): Promise<SaveResult> => {
    const name = normalizeDisplayName(text);
    if (!userId || checkDisplayName(name) !== 'ok') return 'failed';
    // `select` ger fel när ingen rad ändrades.
    const { error } = await supabase.from('profiles').update({ name }).eq('id', userId).select('id').single();
    if (error) return saveError(error);
    queryClient.setQueryData<OwnProfile | null>(userKeys.profile(userId), (old) => (old ? { ...old, name } : old));
    void refresh();
    // Profildetalj och "Samling av <namn>" läser namnet ur personlistan.
    void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    return 'ok';
  };

  /** Bion (brief 143). Tomt tar bort den. */
  const updateBio = async (text: string): Promise<SaveResult> => {
    const bio = normalizeBio(text);
    if (!userId || checkBio(bio) !== 'ok') return 'failed';
    const { error } = await supabase
      .from('profiles')
      .update({ bio: bio || null })
      .eq('id', userId)
      .select('id')
      .single();
    if (error) return saveError(error);
    queryClient.setQueryData<OwnProfile | null>(userKeys.profile(userId), (old) => (old ? { ...old, bio: bio || null } : old));
    void refresh();
    void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    return 'ok';
  };

  /** Alla sociala kanaler på en gång (brief 143). 'invalid' om databasen säger nej. */
  const updateSocial = async (social: SocialLinks): Promise<'ok' | 'invalid' | 'guidelines' | 'paused' | 'failed'> => {
    if (!userId) return 'failed';
    const { error } = await supabase.from('profiles').update({ social }).eq('id', userId).select('id').single();
    if (error) return isAccountPaused(error) ? 'paused' : isGuidelinesRequired(error) ? 'guidelines' : error.code === '23514' ? 'invalid' : 'failed';
    queryClient.setQueryData<OwnProfile | null>(userKeys.profile(userId), (old) => (old ? { ...old, social } : old));
    void refresh();
    void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    return 'ok';
  };

  /** 'guidelines' när riktlinjerna inte är godkända (brief 145b), 'paused' när kontot är pausat (brief 149). */
  const setPublic = async (isPublic: boolean): Promise<'ok' | 'guidelines' | 'paused' | 'failed'> => {
    if (!userId) return 'failed';
    const { error } = await supabase.from('profiles').update({ is_public: isPublic }).eq('id', userId);
    if (error) return isAccountPaused(error) ? 'paused' : isGuidelinesRequired(error) ? 'guidelines' : 'failed';
    await refresh();
    // Privat → publik gör väntande förfrågningar till följningar (brief 144b).
    invalidateFollowData(queryClient);
    return 'ok';
  };

  return { updateHandle, updateName, updateBio, updateSocial, setPublic };
}

/** Texterna för namnet överst på Profil och på Hem (brief 89–90); går att byta här. */
export const PROFILE_NAME_TEXT = {
  guest: 'Gäst',
  /** Riktigt konto utan namn (Apple med dold e-post och utan namn). */
  noName: 'Kroona-användare',
};

/**
 * Det som visas om den inloggade på Profil och Hem (brief 90): gäst eller
 * riktigt konto, namnet, initialen och förnamnet (för hälsningen, null utan namn).
 */
export function useProfileDisplay() {
  const { isAnonymous, ready, userId } = useSession();
  const profile = useOwnProfile();
  // Riktigt konto vars profil inte hämtats än (brief 91): varken gäst eller namn,
  // så att "Gäst" inte blinkar förbi. Visas som en lugn platshållare.
  const loading = !ready || (!isAnonymous && !profile);
  const guest = ready && isAnonymous;
  const realName = profile && !isAnonymous ? profile.name.trim() : '';
  const name = loading ? '' : guest ? PROFILE_NAME_TEXT.guest : realName || PROFILE_NAME_TEXT.noName;
  return {
    guest,
    loading,
    profile: isAnonymous ? null : profile,
    name,
    initial: name.charAt(0).toUpperCase(),
    firstName: realName ? realName.split(/\s+/)[0] : null,
    /** Personavatarens underlag (brief 123): färg ur id, initial ur namnet eller handle, egen bild. */
    avatar: {
      personId: userId ?? undefined,
      name: realName,
      handle: profile && !isAnonymous ? profile.handle : null,
      imageUrl: profile && !isAnonymous ? profile.avatarUrl : null,
    },
  };
}
