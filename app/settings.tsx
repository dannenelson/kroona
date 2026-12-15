// Inställningar (brief 64), öppnas från Profil. Utseende har en riktig växel
// Ljust / Mörkt / System (sparas lokalt, gäller direkt i hela appen, se
// theme/ThemeProvider). Notiser är dummyväxlar (inget sparas, inga riktiga
// notiser i Fas 0). Om visar versionen. Utvecklare har dev-sidan
// "Komponenter (dev)", som bara nås härifrån.
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, spacing, type ThemePreference } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../components/ScreenTop';
import Reanimated from 'react-native-reanimated';
import SegmentedIcons from '../components/SegmentedIcons';
import Toggle from '../components/Toggle';
import { GroupedRow, GroupedSection } from '../components/GroupedList';
import { useSnackbar } from '../components/Snackbar';
import { useSession } from '../lib/session';
import { deleteAccount } from '../lib/auth';
import { useOwnProfile, useProfileActions, useProfileDisplay } from '../lib/db/profile';
import { useSheet } from '../components/Sheet';
import Avatar from '../components/Avatar';
import { AVATAR_TEXT, useAvatarMenu } from '../components/auth/useAvatarMenu';
import { NAME_TEXT, makeNameEditStep } from '../components/auth/NameEditStep';
import { makeHandleEditStep } from '../components/auth/HandleEditStep';

const APPEARANCE: { value: ThemePreference; label: string; icon?: 'sun' | 'moon'; text?: string }[] = [
  { value: 'light', label: 'Ljust', icon: 'sun' },
  { value: 'dark', label: 'Mörkt', icon: 'moon' },
  { value: 'system', label: 'System', text: 'System' },
];

/** Konto (brief 90): radera med bekräftelse. Texterna går att byta här. */
const ACCOUNT_TEXT = {
  section: 'Konto',
  /** Publik profil och användarnamn (brief 91), bara riktiga konton. */
  publicProfile: 'Publik profil',
  publicHint: 'Andra kan se ditt namn, ditt användarnamn och dina publika samlingar.',
  privateHint: 'Bara du ser dina samlingar, även de som är märkta Publik.',
  handle: 'Användarnamn',
  nowPublic: 'Din profil är publik',
  nowPrivate: 'Din profil är privat',
  toggleFailed: 'Det gick inte att ändra. Kontrollera uppkopplingen och försök igen.',
  cancel: 'Avbryt',
  confirm: 'Radera',
  failed: 'Det gick inte att radera. Kontrollera uppkopplingen och försök igen.',
  account: {
    row: 'Radera konto',
    title: 'Radera kontot?',
    message:
      'Det du sparat, dina listor och önskelistor, det du följer och din profil tas bort. Dialoger och sökningar på den här enheten tas också bort. Det går inte att ångra.',
    done: 'Ditt konto är raderat',
  },
  guest: {
    row: 'Radera mina data',
    title: 'Radera din data?',
    message:
      'Det du sparat, dina listor och önskelistor och det du följer tas bort. Dialoger och sökningar på den här enheten tas också bort. Det går inte att ångra.',
    done: 'Din data är raderad',
  },
};

// Dummyväxlar (Fas 0): bara lokalt läge medan skärmen är öppen.
const NOTIFICATION_SETTINGS = [
  { key: 'news', label: 'Nytt från det du följer', initial: true },
  { key: 'price', label: 'Lägre pris på sparat', initial: true },
  { key: 'collections', label: 'Uppdaterade samlingar', initial: false },
] as const;

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  const { preference, setPreference } = useTheme();
  const [toggles, setToggles] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NOTIFICATION_SETTINGS.map((s) => [s.key, s.initial])),
  );
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const snackbar = useSnackbar();
  const { isAnonymous } = useSession();
  const [deleting, setDeleting] = useState(false);
  const account = isAnonymous ? ACCOUNT_TEXT.guest : ACCOUNT_TEXT.account;
  const profile = useOwnProfile();
  const { setPublic } = useProfileActions();
  const sheet = useSheet();
  const { avatar } = useProfileDisplay();
  const avatarMenu = useAvatarMenu();
  const [publicDraft, setPublicDraft] = useState<boolean | null>(null);
  const isPublic = publicDraft ?? profile?.isPublic ?? false;

  // Publik eller privat profil (brief 91): visas direkt, återställs om det inte sparades.
  const togglePublic = async (on: boolean) => {
    setPublicDraft(on);
    const ok = await setPublic(on);
    setPublicDraft(null);
    snackbar.show(
      ok
        ? { icon: on ? 'public' : 'private', text: on ? ACCOUNT_TEXT.nowPublic : ACCOUNT_TEXT.nowPrivate }
        : { icon: 'error', text: ACCOUNT_TEXT.toggleFailed },
    );
  };

  // Radera konto (brief 90): på riktigt, efter en tydlig bekräftelse.
  const confirmDelete = () => {
    const texts = account;
    Alert.alert(texts.title, texts.message, [
      { text: ACCOUNT_TEXT.cancel, style: 'cancel' },
      {
        text: ACCOUNT_TEXT.confirm,
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await deleteAccount();
            snackbar.show({ icon: 'deleted', text: texts.done });
          } catch {
            snackbar.show({ icon: 'error', text: ACCOUNT_TEXT.failed });
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84, som Produktdetalj). */}
      <Reanimated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT, paddingBottom: insets.bottom + spacing.xxl }}
      >
        <ScreenHeader title="Inställningar" />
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
            <GroupedSection
              title={ACCOUNT_TEXT.section}
              footer={isPublic ? ACCOUNT_TEXT.publicHint : ACCOUNT_TEXT.privateHint}
            >
              <GroupedRow
                label={AVATAR_TEXT.title}
                trailing={<Avatar {...avatar} busy={avatarMenu.busy} size={spacing.xxl} />}
                onPress={avatarMenu.open}
              />
              <GroupedRow
                label={ACCOUNT_TEXT.publicProfile}
                trailing={<Toggle accessibilityLabel={ACCOUNT_TEXT.publicProfile} value={isPublic} onValueChange={togglePublic} />}
              />
              <GroupedRow
                label={NAME_TEXT.title}
                value={profile.name || undefined}
                onPress={() => sheet.open(makeNameEditStep(profile.name))}
              />
              <GroupedRow
                label={ACCOUNT_TEXT.handle}
                value={profile.handle ? `@${profile.handle}` : undefined}
                onPress={() => sheet.open(makeHandleEditStep(profile.handle ?? ''))}
              />
            </GroupedSection>
          ) : null}
          <GroupedSection title={!isAnonymous && profile ? undefined : ACCOUNT_TEXT.section}>
            <GroupedRow icon="trash" label={account.row} onPress={deleting ? undefined : confirmDelete} />
          </GroupedSection>

          {__DEV__ ? (
            <GroupedSection title="Utvecklare">
              <GroupedRow icon="grid" label="Komponenter (dev)" onPress={() => router.push('/components')} />
            </GroupedSection>
          ) : null}
        </View>
      </Reanimated.ScrollView>
      <ScreenTop title={'Inställningar'} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  sections: {
    paddingTop: spacing.xl,
    gap: spacing.xl,
  },
}));
