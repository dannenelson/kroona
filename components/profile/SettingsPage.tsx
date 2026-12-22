// Inställningar (brief 64), undersida i profilpanelen (brief 135). Brief 142:
// en indexsida med en rad per område, varje rad öppnar en egen sida. Bara
// chevron och ett kort värde till höger, inga växlar eller steg här. Ordning:
// Profil · Integritet · Notiser · Utseende · Konto · Utvecklare (dev). Gästen
// ser Notiser, Utseende och Radera mina data direkt här. Inga sektionsrubriker:
// raderna är själva rubrikerna; Radera mina data och Utvecklare står i egna
// grupper med luft emellan.
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { makeStyles, useTheme, spacing } from '../../theme';
import { GroupedRow, GroupedSection } from '../GroupedList';
import { useSession } from '../../lib/session';
import { useOwnProfile } from '../../lib/db/profile';
import PanelPage from './PanelPage';
import { PUBLIC_PROFILE_TEXT } from './PublicProfilePage';
import { DELETE_TEXT } from './DeleteAccountPage';
import { NOTIFICATION_SETTINGS_TEXT } from './NotificationsSettingsPage';
import { PROFILE_SETTINGS_TEXT } from './ProfileSettingsPage';
import { APPEARANCE_TEXT } from './AppearancePage';
import { ACCOUNT_TEXT } from './AccountPage';
import { usePanel } from './panelContext';
import { useFollowRequests } from '../../lib/db/personFollows';

/** Texterna; går att byta här. */
const SETTINGS_TEXT = {
  title: 'Inställningar',
  developer: 'Utvecklare',
};

export default function SettingsPage() {
  const router = useRouter();
  const styles = useStyles();
  const { preference } = useTheme();
  const { isAnonymous } = useSession();
  const profile = useOwnProfile();
  const real = !isAnonymous && !!profile;
  const panel = usePanel();
  const { requests } = useFollowRequests();
  const appearance = APPEARANCE_TEXT.options.find((o) => o.value === preference)?.label;

  return (
    <PanelPage title={SETTINGS_TEXT.title}>
      <View style={styles.sections}>
        <GroupedSection>
          {real ? (
            <>
              <GroupedRow label={PROFILE_SETTINGS_TEXT.title} onPress={() => panel.push('profileSettings')} />
              <GroupedRow
                label={PUBLIC_PROFILE_TEXT.page}
                value={profile.isPublic ? PUBLIC_PROFILE_TEXT.public : PUBLIC_PROFILE_TEXT.private}
                badge={requests.length}
                onPress={() => panel.push('publicProfile')}
              />
            </>
          ) : null}
          <GroupedRow label={NOTIFICATION_SETTINGS_TEXT.title} onPress={() => panel.push('notifications')} />
          <GroupedRow label={APPEARANCE_TEXT.title} value={appearance} onPress={() => panel.push('appearance')} />
          {real ? <GroupedRow label={ACCOUNT_TEXT.title} onPress={() => panel.push('account')} /> : null}
        </GroupedSection>

        {/* Gästen: Radera mina data direkt på indexsidan, som tidigare. */}
        {!real ? (
          <GroupedSection>
            <GroupedRow icon="trash" label={DELETE_TEXT.guest.row} onPress={() => panel.push('deleteAccount')} />
          </GroupedSection>
        ) : null}

        {__DEV__ ? (
          <GroupedSection title={SETTINGS_TEXT.developer}>
            <GroupedRow icon="grid" label="Komponenter (dev)" onPress={() => panel.leave(() => router.push('/components'))} />
          </GroupedSection>
        ) : null}
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles(() => ({
  sections: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
}));
