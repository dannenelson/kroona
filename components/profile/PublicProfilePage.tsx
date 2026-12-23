// Publik profil (brief 91), ett steg i Inställningar i profilpanelen (brief 135).
// Brief 142: sidan Integritet på Inställningars indexsida (rubriken Integritet,
// raden heter fortfarande Publik profil).
// Växeln visas direkt och återställs om ändringen inte sparades.
// Brief 144b: under växeln raderna Följförfrågningar (antal väntande, bara när
// profilen är privat eller det finns väntande) och Följare (antal).
import { useState } from 'react';
import { View } from 'react-native';
import { makeStyles, spacing } from '../../theme';
import { useOwnProfile, useProfileActions } from '../../lib/db/profile';
import { useSnackbar } from '../Snackbar';
import Toggle from '../Toggle';
import { GroupedRow, GroupedSection } from '../GroupedList';
import PanelPage from './PanelPage';
import { usePanel } from './panelContext';
import { useFollowers, useFollowRequests } from '../../lib/db/personFollows';
import { FOLLOW_REQUESTS_TEXT } from './FollowRequestsPage';
import { FOLLOWERS_TEXT } from './FollowersPage';
import { useBlocked } from '../../lib/db/moderation';
import { BLOCKED_TEXT } from './BlockedPage';
import { useGuidelinesPrompt } from '../auth/GuidelinesGate';
import { usePausedSnackbar } from '../usePausedSnackbar';

/** Texterna; går att byta här. */
export const PUBLIC_PROFILE_TEXT = {
  title: 'Publik profil',
  page: 'Integritet',
  public: 'Publik',
  private: 'Privat',
  on: 'På',
  off: 'Av',
  publicHint: 'Andra kan se ditt namn, ditt användarnamn och dina publika samlingar.',
  privateHint: 'Bara du och dina följare ser dina samlingar märkta Publik. Andra ser namn, bild och bio och kan be om att följa dig.',
  nowPublic: 'Din profil är publik',
  nowPrivate: 'Din profil är privat',
  failed: 'Det gick inte att ändra. Kontrollera uppkopplingen och försök igen.',
};

export default function PublicProfilePage() {
  const styles = useStyles();
  const snackbar = useSnackbar();
  const guidelines = useGuidelinesPrompt();
  const showPaused = usePausedSnackbar();
  const profile = useOwnProfile();
  const { setPublic } = useProfileActions();
  const [draft, setDraft] = useState<boolean | null>(null);
  const isPublic = draft ?? profile?.isPublic ?? false;
  const panel = usePanel();
  const { requests } = useFollowRequests();
  const { followers } = useFollowers();
  const { blocked } = useBlocked();

  const toggle = async (on: boolean) => {
    setDraft(on);
    const result = await setPublic(on);
    setDraft(null);
    // Riktlinjerna (brief 145b): texten och knappen till arket i stället för nätverksfelet.
    if (result === 'guidelines') {
      guidelines.show();
      return;
    }
    // Pausat konto (brief 149): texten och Kontakta oss i stället för nätverksfelet.
    if (result === 'paused') {
      showPaused();
      return;
    }
    snackbar.show(
      result === 'ok'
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
        <GroupedSection>
          {!isPublic || requests.length > 0 ? (
            <GroupedRow
              label={FOLLOW_REQUESTS_TEXT.title}
              value={String(requests.length)}
              onPress={() => panel.push('followRequests')}
            />
          ) : null}
          <GroupedRow
            label={FOLLOWERS_TEXT.title}
            value={String(followers.length)}
            onPress={() => panel.push('followers')}
          />
          {/* Blockerade (brief 145): antalet som värde, bara när det finns några. */}
          <GroupedRow
            label={BLOCKED_TEXT.title}
            value={blocked.length > 0 ? String(blocked.length) : undefined}
            onPress={() => panel.push('blocked')}
          />
        </GroupedSection>
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles(() => ({
  content: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
}));
