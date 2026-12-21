// Publik profil (brief 91), ett steg i Inställningar i profilpanelen (brief 135).
// Brief 142: sidan Integritet på Inställningars indexsida (rubriken Integritet,
// raden heter fortfarande Publik profil).
// Växeln visas direkt och återställs om ändringen inte sparades.
import { useState } from 'react';
import { View } from 'react-native';
import { makeStyles, spacing } from '../../theme';
import { useOwnProfile, useProfileActions } from '../../lib/db/profile';
import { useSnackbar } from '../Snackbar';
import Toggle from '../Toggle';
import { GroupedRow, GroupedSection } from '../GroupedList';
import PanelPage from './PanelPage';

/** Texterna; går att byta här. */
export const PUBLIC_PROFILE_TEXT = {
  title: 'Publik profil',
  page: 'Integritet',
  public: 'Publik',
  private: 'Privat',
  on: 'På',
  off: 'Av',
  publicHint: 'Andra kan se ditt namn, ditt användarnamn och dina publika samlingar.',
  privateHint: 'Bara du ser dina samlingar, även de som är märkta Publik.',
  nowPublic: 'Din profil är publik',
  nowPrivate: 'Din profil är privat',
  failed: 'Det gick inte att ändra. Kontrollera uppkopplingen och försök igen.',
};

export default function PublicProfilePage() {
  const styles = useStyles();
  const snackbar = useSnackbar();
  const profile = useOwnProfile();
  const { setPublic } = useProfileActions();
  const [draft, setDraft] = useState<boolean | null>(null);
  const isPublic = draft ?? profile?.isPublic ?? false;

  const toggle = async (on: boolean) => {
    setDraft(on);
    const ok = await setPublic(on);
    setDraft(null);
    snackbar.show(
      ok
        ? { icon: on ? 'public' : 'private', text: on ? PUBLIC_PROFILE_TEXT.nowPublic : PUBLIC_PROFILE_TEXT.nowPrivate }
        : { icon: 'error', text: PUBLIC_PROFILE_TEXT.failed },
    );
  };

  return (
    <PanelPage title={PUBLIC_PROFILE_TEXT.page}>
      <View style={styles.content}>
        <GroupedSection footer={isPublic ? PUBLIC_PROFILE_TEXT.publicHint : PUBLIC_PROFILE_TEXT.privateHint}>
          <GroupedRow
            label={PUBLIC_PROFILE_TEXT.title}
            trailing={<Toggle accessibilityLabel={PUBLIC_PROFILE_TEXT.title} value={isPublic} onValueChange={toggle} />}
          />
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
