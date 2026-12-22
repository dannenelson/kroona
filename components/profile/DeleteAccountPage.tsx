// Radera konto, eller en gästs data (brief 90), ett steg i Inställningar i
// profilpanelen (brief 135). Sidan säger vad som tas bort; knappen frågar en
// sista gång innan något raderas.
import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { makeStyles, typography, spacing } from '../../theme';
import { useSession } from '../../lib/session';
import { deleteAccount } from '../../lib/auth';
import { useSnackbar } from '../Snackbar';
import Button from '../Button';
import PanelPage from './PanelPage';
import { useLeaveToHome } from './useLeaveToHome';

/** Texterna; går att byta här. */
export const DELETE_TEXT = {
  cancel: 'Avbryt',
  confirm: 'Radera',
  final: 'Det går inte att ångra.',
  failed: 'Det gick inte att radera. Kontrollera uppkopplingen och försök igen.',
  account: {
    row: 'Radera konto',
    title: 'Radera kontot?',
    message:
      'Det du sparat, dina listor och önskelistor, det du följer och din profil tas bort. Dialoger och sökningar på den här enheten tas också bort. Det går inte att ångra.',
    done: 'Ditt konto är raderat',
  },
  // Apple gick inte att nå, eller token saknas (brief 147): i systemets dialogruta efter raderingen.
  apple: {
    title: 'Ditt konto är raderat',
    message: 'Ta också bort Kroona hos Apple: öppna Inställningar på telefonen, tryck på ditt namn och välj Logga in med Apple.',
    ok: 'OK',
  },
  guest: {
    row: 'Radera mina data',
    title: 'Radera din data?',
    message:
      'Det du sparat, dina listor och önskelistor och det du följer tas bort. Dialoger och sökningar på den här enheten tas också bort. Det går inte att ångra.',
    done: 'Din data är raderad',
  },
};

export default function DeleteAccountPage() {
  const styles = useStyles();
  const leaveToHome = useLeaveToHome();
  const snackbar = useSnackbar();
  const { isAnonymous } = useSession();
  // Texterna från när sidan öppnades: kontot blir en gäst när det raderas.
  const [texts] = useState(isAnonymous ? DELETE_TEXT.guest : DELETE_TEXT.account);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    try {
      // Lyckas det står man på Hem utan panel (brief 148); knappen förblir
      // avstängd och sidan, med sina låsta texter, glider ut med panelen.
      await leaveToHome(deleteAccount, (apple) => {
        if (apple === 'not_revoked') Alert.alert(DELETE_TEXT.apple.title, DELETE_TEXT.apple.message, [{ text: DELETE_TEXT.apple.ok }]);
        else snackbar.show({ icon: 'deleted', text: texts.done });
      });
    } catch {
      snackbar.show({ icon: 'error', text: DELETE_TEXT.failed });
      setDeleting(false);
    }
  };

  const confirm = () =>
    Alert.alert(texts.title, DELETE_TEXT.final, [
      { text: DELETE_TEXT.cancel, style: 'cancel' },
      { text: DELETE_TEXT.confirm, style: 'destructive', onPress: () => void remove() },
    ]);

  return (
    <PanelPage
      title={texts.row}
      footer={
        <Button disabled={deleting} onPress={confirm}>
          {texts.row}
        </Button>
      }
    >
      <Text style={styles.message}>{texts.message}</Text>
    </PanelPage>
  );
}

const useStyles = makeStyles((t) => ({
  message: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.lg,
  },
}));
