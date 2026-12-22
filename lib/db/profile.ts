// Den egna profilen (brief 89): namn, handle och om den är publik. Namn och
// handle fylls av databasen när kontot blir riktigt; handle bekräftas av
// användaren första gången något görs publikt (då blir profilen publik).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { invalidateFollowData } from './personFollows';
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
};

/** Giltigt handle: 3–30 tecken, a–z och 0–9 (samma regel som i databasen, brief 144a). */
export const HANDLE_PATTERN = /^[a-z0-9]{3,30}$/;

export async function fetchOwnProfile(userId: string): Promise<OwnProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('name, handle, is_public, avatar_url, cover_url, bio, social')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as {
    name: string;
    handle: string | null;
    is_public: boolean;
    avatar_url: string | null;
    cover_url: string | null;
    bio: string | null;
    social: unknown;
  };
  return {
    name: row.name,
    handle: row.handle,
    isPublic: row.is_public,
    avatarUrl: row.avatar_url,
    coverUrl: row.cover_url,
    bio: row.bio,
    social: Object.fromEntries(socialEntries(row.social).map((e) => [e.service, e.username])),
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
  const updateHandle = async (handle: string): Promise<'ok' | 'taken' | 'invalid' | 'failed'> => {
    if (!userId) return 'failed';
    if (!HANDLE_PATTERN.test(handle)) return 'invalid';
    const { error } = await supabase.from('profiles').update({ handle }).eq('id', userId);
    // Reserverat namn (brief 144a) räknas som upptaget.
    if (error) {
      if (error.code === '23505' || error.message.includes('handle_reserved')) return 'taken';
      return error.code === '23514' ? 'invalid' : 'failed';
    }
    await refresh();
    // Profiler nås på handle (brief 144a): personlistan och ägarraden läses om.
    void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    void queryClient.invalidateQueries({ queryKey: ['ownerProfile'] });
    return 'ok';
  };

  /** Visningsnamnet (brief 134). Syns direkt i hälsningen, på Profil och i avatarens initial. */
  const updateName = async (text: string): Promise<boolean> => {
    const name = normalizeDisplayName(text);
    if (!userId || checkDisplayName(name) !== 'ok') return false;
    // `select` ger fel när ingen rad ändrades.
    const { error } = await supabase.from('profiles').update({ name }).eq('id', userId).select('id').single();
    if (error) return false;
    queryClient.setQueryData<OwnProfile | null>(userKeys.profile(userId), (old) => (old ? { ...old, name } : old));
    void refresh();
    // Profildetalj och "Samling av <namn>" läser namnet ur personlistan.
    void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    return true;
  };

  /** Bion (brief 143). Tomt tar bort den. */
  const updateBio = async (text: string): Promise<boolean> => {
    const bio = normalizeBio(text);
    if (!userId || checkBio(bio) !== 'ok') return false;
    const { error } = await supabase
      .from('profiles')
      .update({ bio: bio || null })
      .eq('id', userId)
      .select('id')
      .single();
    if (error) return false;
    queryClient.setQueryData<OwnProfile | null>(userKeys.profile(userId), (old) => (old ? { ...old, bio: bio || null } : old));
    void refresh();
    void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    return true;
  };

  /** Alla sociala kanaler på en gång (brief 143). 'invalid' om databasen säger nej. */
  const updateSocial = async (social: SocialLinks): Promise<'ok' | 'invalid' | 'failed'> => {
    if (!userId) return 'failed';
    const { error } = await supabase.from('profiles').update({ social }).eq('id', userId).select('id').single();
    if (error) return error.code === '23514' ? 'invalid' : 'failed';
    queryClient.setQueryData<OwnProfile | null>(userKeys.profile(userId), (old) => (old ? { ...old, social } : old));
    void refresh();
    void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    return 'ok';
  };

  const setPublic = async (isPublic: boolean): Promise<boolean> => {
    if (!userId) return false;
    const { error } = await supabase.from('profiles').update({ is_public: isPublic }).eq('id', userId);
    if (!error) {
      await refresh();
      // Privat → publik gör väntande förfrågningar till följningar (brief 144b).
      invalidateFollowData(queryClient);
    }
    return !error;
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
