// Publik kräver ett riktigt konto (brief 89; fas05-datamodell, Del 2, beslut 3
// och 5). Används av Skapa och Redigera samling:
// - `requestPublic`: en gäst som väljer Publik får inloggningsarket (med en rad
//   om varför). Efter inloggningen tillbaka till steget, och valet är Publik.
// - `beforeSavePublic`: sparar ett riktigt konto med privat profil något
//   publikt visas först "Gör profilen publik" (brief 91), som gör profilen
//   publik; sedan sparas det.
import { useQueryClient } from '@tanstack/react-query';
import { useSheet } from '../Sheet';
import { LOGIN_TEXT, makeLoginStep } from './LoginStep';
import { makePublishProfileStep } from './PublishProfileStep';
import { supabase } from '../../lib/supabase';
import { fetchOwnProfile } from '../../lib/db/profile';
import { userKeys } from '../../lib/db/userHooks';

export function usePublicGate() {
  const sheet = useSheet();
  const queryClient = useQueryClient();

  /** Sessionen just nu (inte renderingens: kontot kan ha bytts i inloggningsarket). */
  const currentUser = async () => (await supabase.auth.getSession()).data.session?.user ?? null;

  const requestPublic = async (onAllowed: () => void) => {
    const user = await currentUser();
    if (user && !user.is_anonymous) {
      onAllowed();
      return;
    }
    sheet.push(
      makeLoginStep({
        reason: LOGIN_TEXT.whyPublic,
        onDone: () => {
          onAllowed();
          sheet.pop();
        },
      }),
    );
  };

  const beforeSavePublic = async (save: () => void) => {
    const user = await currentUser();
    if (!user || user.is_anonymous) {
      save();
      return;
    }
    const profile = await queryClient
      .fetchQuery({ queryKey: userKeys.profile(user.id), queryFn: () => fetchOwnProfile(user.id) })
      .catch(() => null);
    if (!profile || profile.isPublic) {
      save();
      return;
    }
    sheet.push(makePublishProfileStep(profile, save));
  };

  return { requestPublic, beforeSavePublic };
}
