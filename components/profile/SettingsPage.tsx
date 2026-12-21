// Inställningar (brief 64), undersida i profilpanelen (brief 135). Ordning från
// brief 141: Profil (riktiga konton) · Utseende · Notiser (rad till undersidan) ·
// Konto · Utvecklare. Utseende har en riktig växel Ljust / Mörkt / System (sparas
// lokalt, gäller direkt i hela appen, se theme/ThemeProvider). Versionen står
// längst ner på panelens första sida (Om är borttaget). Utvecklare har dev-sidan
// "Komponenter (dev)", som bara nås härifrån.
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { makeStyles, useTheme, spacing, type ThemePreference } from '../../theme';
import SegmentedIcons from '../SegmentedIcons';
import { GroupedRow, GroupedSection } from '../GroupedList';
import { useSession } from '../../lib/session';
import { useOwnProfile, useProfileDisplay } from '../../lib/db/profile';
import Avatar from '../Avatar';
import { AVATAR_TEXT, useAvatarMenu } from '../auth/useAvatarMenu';
import PanelPage from './PanelPage';
import { NAME_TEXT } from './NamePage';
import { HANDLE_TEXT } from './HandlePage';
import { PUBLIC_PROFILE_TEXT } from './PublicProfilePage';
import { DELETE_TEXT } from './DeleteAccountPage';
import { NOTIFICATION_SETTINGS_TEXT } from './NotificationsSettingsPage';
import { usePanel } from './panelContext';

const APPEARANCE: { value: ThemePreference; label: string; icon?: 'sun' | 'moon'; text?: string }[] = [
  { value: 'light', label: 'Ljust', icon: 'sun' },
  { value: 'dark', label: 'Mörkt', icon: 'moon' },
  { value: 'system', label: 'System', text: 'System' },
];

/** Texterna; går att byta här. */
const SETTINGS_TEXT = {
  profile: 'Profil',
  appearance: 'Utseende',
  theme: 'Tema',
  account: 'Konto',
  signedInWith: 'Inloggad med',
  apple: 'Apple',
  developer: 'Utvecklare',
};

export default function SettingsPage() {
  const router = useRouter();
  const styles = useStyles();
  const { preference, setPreference } = useTheme();
  const { isAnonymous, email, signInWith } = useSession();
  const account = isAnonymous ? DELETE_TEXT.guest : DELETE_TEXT.account;
  const profile = useOwnProfile();
  const real = !isAnonymous && !!profile;
  const panel = usePanel();
  const { avatar } = useProfileDisplay();
  const avatarMenu = useAvatarMenu();
  // Apple om kontot har en Apple-identitet (även om e-post också finns), annars e-postadressen.
  const signedInWith = signInWith === 'apple' ? SETTINGS_TEXT.apple : email ?? undefined;

  return (
    <PanelPage title="Inställningar">
      <View style={styles.sections}>
        {real ? (
          <GroupedSection title={SETTINGS_TEXT.profile}>
            <GroupedRow
              label={AVATAR_TEXT.title}
              trailing={<Avatar {...avatar} busy={avatarMenu.busy} size={spacing.xxl} />}
              onPress={avatarMenu.open}
            />
            <GroupedRow label={NAME_TEXT.title} value={profile.name || undefined} onPress={() => panel.push('name')} />
            <GroupedRow
              label={HANDLE_TEXT.title}
              value={profile.handle ? `@${profile.handle}` : undefined}
              onPress={() => panel.push('handle')}
            />
            <GroupedRow
              label={PUBLIC_PROFILE_TEXT.title}
              value={profile.isPublic ? PUBLIC_PROFILE_TEXT.on : PUBLIC_PROFILE_TEXT.off}
              onPress={() => panel.push('publicProfile')}
            />
          </GroupedSection>
        ) : null}

        <GroupedSection title={SETTINGS_TEXT.appearance}>
          <GroupedRow
            label={SETTINGS_TEXT.theme}
            trailing={<SegmentedIcons items={APPEARANCE} selected={preference} onSelect={setPreference} />}
          />
        </GroupedSection>

        <GroupedSection title={NOTIFICATION_SETTINGS_TEXT.title}>
          <GroupedRow label={NOTIFICATION_SETTINGS_TEXT.title} onPress={() => panel.push('notifications')} />
        </GroupedSection>

        {/* Gästen: Radera mina data på samma plats, utan rubriken Konto (bara riktiga konton har Konto). */}
        <GroupedSection title={real ? SETTINGS_TEXT.account : undefined}>
          {real && signedInWith ? <GroupedRow label={SETTINGS_TEXT.signedInWith} value={signedInWith} /> : null}
          <GroupedRow icon="trash" label={account.row} onPress={() => panel.push('deleteAccount')} />
        </GroupedSection>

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
