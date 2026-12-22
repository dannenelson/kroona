// ⋯ på andras profiler och samlingar (brief 145, wireframes §4): Rapportera
// öppnar arket, Blockera frågar först. Kräver ett riktigt konto; en gäst får
// inloggningsarket. Aldrig på egna, Kroonas eller företagens.
import { Alert } from 'react-native';
import { useSheet } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import { useRequireAccount } from '../auth/useRequireAccount';
import type { ContextMenuItem } from '../ProductContextMenu';
import { makeReportStep, REPORT_TEXT } from './ReportStep';
import { useBlockActions } from '../../lib/db/moderation';
import type { ReportTarget } from '../../lib/db/moderation';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';

/** Texterna för blockera; går att byta här. "@x" är användarnamnet eller namnet. */
export const BLOCK_TEXT = {
  menu: 'Blockera',
  title: (who: string) => `Blockera ${who}?`,
  body: (who: string) =>
    `Ni slutar följa varandra, och ${who} kan inte se din profil eller be om att följa dig. ${who} får inte veta det.`,
  confirm: 'Blockera',
  cancel: 'Avbryt',
  done: (who: string) => `${who} är blockerad`,
  unblock: 'Häv blockering',
  unblockTitle: (who: string) => `Häva blockeringen av ${who}?`,
  unblockBody: 'Ni följer inte varandra igen av er själva.',
  unblocked: (who: string) => `Blockeringen av ${who} är hävd`,
  reasonLogin: 'Du behöver ett konto för att rapportera eller blockera.',
};

/** "@handle" när det finns, annars namnet. */
export const whoLabel = (p: { handle?: string | null; name: string }) => (p.handle ? `@${p.handle}` : p.name);

export function useModerationMenu() {
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const requireAccount = useRequireAccount();
  const { block } = useBlockActions();

  const report = (target: ReportTarget): ContextMenuItem => ({
    label: REPORT_TEXT.menu,
    icon: 'flag',
    onPress: () =>
      void requireAccount(BLOCK_TEXT.reasonLogin, () => sheet.open(makeReportStep(target)), {
        mode: 'open',
        closeAfter: false,
      }),
  });

  const confirmBlock = (userId: string, who: string, onBlocked?: () => void) =>
    Alert.alert(BLOCK_TEXT.title(who), BLOCK_TEXT.body(who), [
      { text: BLOCK_TEXT.cancel, style: 'cancel' },
      {
        text: BLOCK_TEXT.confirm,
        style: 'destructive',
        onPress: async () => {
          const ok = await block(userId);
          if (!ok) {
            snackbar.show({ icon: 'error', text: LOGIN_ERROR_TEXT.network });
            return;
          }
          snackbar.show({ icon: 'blocked', text: BLOCK_TEXT.done(who) });
          onBlocked?.();
        },
      },
    ]);

  const blockItem = (userId: string, who: string, onBlocked?: () => void): ContextMenuItem => ({
    label: BLOCK_TEXT.menu,
    icon: 'slash',
    onPress: () => void requireAccount(BLOCK_TEXT.reasonLogin, () => confirmBlock(userId, who, onBlocked)),
  });

  return { report, blockItem };
}
