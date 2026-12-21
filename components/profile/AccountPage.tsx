// Inställningar › Konto (brief 142), bara riktiga konton: Inloggad med (Apple om
// kontot har en Apple-identitet, annars e-postadressen; ingen tryckyta) ·
// Radera konto (stegen från brief 90). Gästens Radera mina data ligger kvar
// direkt på indexsidan.
import { View } from 'react-native';
import { makeStyles, spacing } from '../../theme';
import { GroupedRow, GroupedSection } from '../GroupedList';
import { useSession } from '../../lib/session';
import PanelPage from './PanelPage';
import { DELETE_TEXT } from './DeleteAccountPage';
import { usePanel } from './panelContext';

/** Texterna; går att byta här. */
export const ACCOUNT_TEXT = {
  title: 'Konto',
  signedInWith: 'Inloggad med',
  apple: 'Apple',
};

export default function AccountPage() {
  const styles = useStyles();
  const panel = usePanel();
  const { email, signInWith } = useSession();
  const signedInWith = signInWith === 'apple' ? ACCOUNT_TEXT.apple : (email ?? undefined);

  return (
    <PanelPage title={ACCOUNT_TEXT.title}>
      <View style={styles.content}>
        <GroupedSection>
          {signedInWith ? <GroupedRow label={ACCOUNT_TEXT.signedInWith} value={signedInWith} /> : null}
          <GroupedRow icon="trash" label={DELETE_TEXT.account.row} onPress={() => panel.push('deleteAccount')} />
        </GroupedSection>
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles(() => ({
  content: {
    paddingTop: spacing.lg,
  },
}));
