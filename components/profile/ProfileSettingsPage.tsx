// Inställningar › Profil (brief 142): Profilbild (menyn från brief 133) ·
// Visningsnamn (brief 134) · Användarnamn. Raderna låg tidigare direkt i
// Inställningar (brief 141); stegen är desamma.
import { View } from 'react-native';
import { makeStyles, spacing } from '../../theme';
import { GroupedRow, GroupedSection } from '../GroupedList';
import { useOwnProfile, useProfileDisplay } from '../../lib/db/profile';
import Avatar from '../Avatar';
import { AVATAR_TEXT, useAvatarMenu } from '../auth/useAvatarMenu';
import PanelPage from './PanelPage';
import { NAME_TEXT } from './NamePage';
import { HANDLE_TEXT } from './HandlePage';
import { usePanel } from './panelContext';

/** Texterna; går att byta här. */
export const PROFILE_SETTINGS_TEXT = { title: 'Profil' };

export default function ProfileSettingsPage() {
  const styles = useStyles();
  const panel = usePanel();
  const profile = useOwnProfile();
  const { avatar } = useProfileDisplay();
  const avatarMenu = useAvatarMenu();

  return (
    <PanelPage title={PROFILE_SETTINGS_TEXT.title}>
      <View style={styles.content}>
        <GroupedSection>
          <GroupedRow
            label={AVATAR_TEXT.title}
            trailing={<Avatar {...avatar} busy={avatarMenu.busy} size={spacing.xxl} />}
            onPress={avatarMenu.open}
          />
          <GroupedRow label={NAME_TEXT.title} value={profile?.name || undefined} onPress={() => panel.push('name')} />
          <GroupedRow
            label={HANDLE_TEXT.title}
            value={profile?.handle ? `@${profile.handle}` : undefined}
            onPress={() => panel.push('handle')}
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
