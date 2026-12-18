// Kräver ett riktigt konto (brief 91; fas05-datamodell, Del 2, beslut 3, ändrat
// 2026-12-02): egna samlingar och önskelistor, och att följa personer. Är man
// gäst öppnas inloggningsarket med en rad om varför, och efter inloggningen
// fullföljs det man försökte göra. Riktiga konton gör det direkt.
import { useSheet } from '../Sheet';
import { makeLoginStep } from './LoginStep';
import { supabase } from '../../lib/supabase';

/** Raderna om varför; går att byta här. */
export const REQUIRE_ACCOUNT_TEXT = {
  list: 'Du behöver ett konto för att skapa samlingar och önskelistor.',
  person: 'Du behöver ett konto för att följa personer.',
  avatar: 'Du behöver ett konto för att ha en profilbild.',
  /** Delad önskelista (brief 137, §11c.3). */
  wishlist: 'Du behöver ett konto för att reservera.',
};

/**
 * - `open`: inget ark är öppet; inloggningsarket öppnas, och `action` körs
 *   efteråt (öppnar `action` ett eget ark ersätter det inloggningsarket,
 *   annars stängs det med `closeAfter`).
 * - `push`: ett ark är redan öppet; inloggningssteget pushas och poppas efteråt.
 */
type Mode = { mode: 'open'; closeAfter: boolean } | { mode: 'push' };

export function useRequireAccount() {
  const sheet = useSheet();
  return async (reason: string, action: () => void, how: Mode = { mode: 'open', closeAfter: true }) => {
    const user = (await supabase.auth.getSession()).data.session?.user;
    if (user && !user.is_anonymous) {
      action();
      return;
    }
    const step = makeLoginStep({
      reason,
      onDone: () => {
        if (how.mode === 'push') sheet.pop();
        else if (how.closeAfter) sheet.close();
        action();
      },
    });
    if (how.mode === 'push') sheet.push(step);
    else sheet.open(step);
  };
}
