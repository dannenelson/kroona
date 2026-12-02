// Den egna profilen (brief 89): namn, handle och om den är publik. Namn och
// handle fylls av databasen när kontot blir riktigt; handle bekräftas av
// användaren första gången något görs publikt (då blir profilen publik).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { useSession } from '../session';
import { userKeys } from './userHooks';

export type OwnProfile = { name: string; handle: string | null; isPublic: boolean };

/** Giltigt handle: 2–30 tecken, a–z och 0–9 (samma regel som i databasen). */
export const HANDLE_PATTERN = /^[a-z0-9]{2,30}$/;

export async function fetchOwnProfile(userId: string): Promise<OwnProfile | null> {
  const { data, error } = await supabase.from('profiles').select('name, handle, is_public').eq('id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as { name: string; handle: string | null; is_public: boolean };
  return { name: row.name, handle: row.handle, isPublic: row.is_public };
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

export type ConfirmHandleResult = 'ok' | 'taken' | 'invalid' | 'failed';

/** Bekräftar handle och gör profilen publik (handle-arket, brief 89). */
export function useConfirmHandle() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  return async (handle: string): Promise<ConfirmHandleResult> => {
    if (!userId) return 'failed';
    if (!HANDLE_PATTERN.test(handle)) return 'invalid';
    const { error } = await supabase.from('profiles').update({ handle, is_public: true }).eq('id', userId);
    if (error) {
      if (error.code === '23505') return 'taken'; // unique
      if (error.code === '23514') return 'invalid'; // check
      return 'failed';
    }
    await queryClient.invalidateQueries({ queryKey: userKeys.profile(userId) });
    return 'ok';
  };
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
  const { isAnonymous } = useSession();
  const profile = useOwnProfile();
  const guest = isAnonymous || !profile;
  const realName = guest ? '' : profile.name.trim();
  const name = guest ? PROFILE_NAME_TEXT.guest : realName || PROFILE_NAME_TEXT.noName;
  return {
    guest,
    profile,
    name,
    initial: name.charAt(0).toUpperCase(),
    firstName: realName ? realName.split(/\s+/)[0] : null,
  };
}
