// Inställningar (brief 64), undersida i profilpanelen (brief 135). Utseende har en riktig växel
// Ljust / Mörkt / System (sparas lokalt, gäller direkt i hela appen, se
// theme/ThemeProvider). Notiser är dummyväxlar (inget sparas, inga riktiga
// notiser i Fas 0). Om visar versionen. Utvecklare har dev-sidan
// "Komponenter (dev)", som bara nås härifrån.
import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { makeStyles, useTheme, spacing, type ThemePreference } from '../../theme';
import SegmentedIcons from '../SegmentedIcons';
import Toggle from '../Toggle';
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
import { usePanel } from './panelContext';

const APPEARANCE: { value: ThemePreference; label: string; icon?: 'sun' | 'moon'; text?: string }[] = [
  { value: 'light', label: 'Ljust', icon: 'sun' },
  { value: 'dark', label: 'Mörkt', icon: 'moon' },
  { value: 'system', label: 'System', text: 'System' },
];

/** Texterna; går att byta här. */
const ACCOUNT_TEXT = { section: 'Konto' };

// Dummyväxlar (Fas 0): bara lokalt läge medan skärmen är öppen.
const NOTIFICATION_SETTINGS = [
  { key: 'news', label: 'Nytt från det du följer', initial: true },
  { key: 'price', label: 'Lägre pris på sparat', initial: true },
  { key: 'collections', label: 'Uppdaterade samlingar', initial: false },
] as const;

export default function SettingsPage() {
  const router = useRouter();
  const styles = useStyles();
  const { preference, setPreference } = useTheme();
  const [toggles, setToggles] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NOTIFICATION_SETTINGS.map((s) => [s.key, s.initial])),
  );
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const { isAnonymous } = useSession();
  const account = isAnonymous ? DELETE_TEXT.guest : DELETE_TEXT.account;
  const profile = useOwnProfile();
  const panel = usePanel();
  const { avatar } = useProfileDisplay();
  const avatarMenu = useAvatarMenu();

  return (
    <PanelPage title="Inställningar">
      <View style={styles.sections}>
        <GroupedSection title="Utseende">
          <GroupedRow
            label="Tema"
            trailing={<SegmentedIcons items={APPEARANCE} selected={preference} onSelect={setPreference} />}
          />
        </GroupedSection>

        <GroupedSection title="Notiser">
          {NOTIFICATION_SETTINGS.map((s) => (
            <GroupedRow
              key={s.key}
              label={s.label}
              trailing={
                <Toggle
                  accessibilityLabel={s.label}
                  value={toggles[s.key]}
                  onValueChange={(on) => setToggles((prev) => ({ ...prev, [s.key]: on }))}
                />
              }
            />
          ))}
        </GroupedSection>

        <GroupedSection title="Om">
          <GroupedRow label="Version" value={version} />
        </GroupedSection>
        {!isAnonymous && profile ? (
          <GroupedSection title={ACCOUNT_TEXT.section}>
            <GroupedRow
              label={AVATAR_TEXT.title}
              trailing={<Avatar {...avatar} busy={avatarMenu.busy} size={spacing.xxl} />}
              onPress={avatarMenu.open}
            />
            <GroupedRow
              label={NAME_TEXT.title}
              value={profile.name || undefined}
              onPress={() => panel.push('name')}
            />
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
        <GroupedSection title={!isAnonymous && profile ? undefined : ACCOUNT_TEXT.section}>
          <GroupedRow icon="trash" label={account.row} onPress={() => panel.push('deleteAccount')} />
        </GroupedSection>

        {__DEV__ ? (
          <GroupedSection title="Utvecklare">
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
