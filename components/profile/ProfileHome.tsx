// Profil (brief 64), första sidan i profilpanelen (brief 135): avatar, namn,
// @handle, räknare och rader. Inställningar och Hjälp öppnas i panelen; Sparade
// produkter och Mina listor stänger den och öppnas i appen.
// Brief 89: en gäst ser en neutral personikon, "Gäst" och raden "Logga in"
// överst; ett riktigt konto ser sitt namn, @handle och sin e-post.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { makeStyles, typography, fonts, spacing, radius, profilePanel } from '../../theme';
import { useSession } from '../../lib/session';
import { useProfileDisplay } from '../../lib/db/profile';
import { useSheet } from '../Sheet';
import { makeLoginStep } from '../auth/LoginStep';
import { useSnackbar } from '../Snackbar';
import PanelPage from './PanelPage';
import { NAME_TEXT } from './NamePage';
import { usePanel } from './panelContext';
import { AVATAR_TEXT, useAvatarMenu } from '../auth/useAvatarMenu';
import { signOut } from '../../lib/auth';
import { useSavedProducts } from '../../context/SavedProductsContext';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import { ALL_SAVED_ID } from '../../context/UserCollectionsContext';
import Avatar from '../Avatar';
import { GroupedRow, GroupedSection } from '../GroupedList';

/** Avataren och namnet bredvid har passerat toppen. */
const NAME_THRESHOLD = profilePanel.avatar;

export default function ProfileHome() {
  const router = useRouter();
  const styles = useStyles();
  const { savedProducts } = useSavedProducts();
  const { followedCollectionIds } = useFollowedCollections();
  const { followedPeopleIds } = useFollowedPeople();
  const following = followedCollectionIds.length + followedPeopleIds.length;
  const { isAnonymous, email } = useSession();
  const { guest, loading, profile, name, avatar } = useProfileDisplay();
  const panel = usePanel();
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const avatarMenu = useAvatarMenu();
  const [signingOut, setSigningOut] = useState(false);

  // Logga ut (brief 90): bara riktiga konton, efter en kort bekräftelse.
  const confirmSignOut = () =>
    Alert.alert(PROFILE_TEXT.signOutTitle, PROFILE_TEXT.signOutMessage, [
      { text: PROFILE_TEXT.cancel, style: 'cancel' },
      {
        text: PROFILE_TEXT.signOut,
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          try {
            await signOut();
            snackbar.show({ icon: 'signedOut', text: PROFILE_TEXT.signedOut });
          } finally {
            setSigningOut(false);
          }
        },
      },
    ]);

  return (
    <PanelPage title={name} largeTitle={false} threshold={NAME_THRESHOLD}>
      <View style={styles.head}>
        {/* Egen profilbild (brief 133): menyn, eller inloggningen för en gäst. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={AVATAR_TEXT.change}
          accessibilityState={{ busy: avatarMenu.busy }}
          disabled={loading}
          onPress={avatarMenu.open}
        >
          <Avatar {...avatar} anonymous={guest} busy={avatarMenu.busy} size={profilePanel.avatar} />
        </Pressable>
        <View style={styles.names}>
          {loading ? (
            // Platshållare medan profilen hämtas (brief 91), i namnradens höjd.
            <View style={styles.namePlaceholder} accessibilityLabel="Laddar" accessible />
          ) : (
            // Tryck på namnet ändrar det (brief 134), bara riktiga konton.
            <Text
              style={styles.name}
              accessibilityRole="header"
              accessibilityHint={profile ? NAME_TEXT.title : undefined}
              onPress={profile ? () => panel.push('name') : undefined}
            >
              {name}
            </Text>
          )}
          {!guest && profile?.handle ? <Text style={styles.handle}>@{profile.handle}</Text> : null}
          {!guest && email ? <Text style={styles.handle}>{email}</Text> : null}
        </View>
      </View>
      <View style={styles.stats}>
        <Stat value={following} label="Följer" />
        <Stat value={savedProducts.length} label="Sparade" />
      </View>
      <View style={styles.divider} />

      <GroupedSection>
        {isAnonymous ? (
          <GroupedRow icon="user" label={PROFILE_TEXT.signIn} onPress={() => sheet.open(makeLoginStep())} />
        ) : null}
        {/* Behöver appens fulla bredd: panelen stängs först. */}
        <GroupedRow
          icon="bookmark"
          label="Sparade produkter"
          onPress={() =>
            panel.leave(() => router.push({ pathname: '/collection/[id]', params: { id: ALL_SAVED_ID } }))
          }
        />
        <GroupedRow icon="folders" label="Mina listor" onPress={() => panel.leave(() => router.navigate('/saved'))} />
        <GroupedRow icon="settings" label="Inställningar" onPress={() => panel.push('settings')} />
        <GroupedRow icon="info" label="Hjälp" onPress={() => panel.push('help')} />
        {!isAnonymous && profile ? (
          <GroupedRow icon="log-out" label={PROFILE_TEXT.signOut} onPress={signingOut ? undefined : confirmSignOut} />
        ) : null}
      </GroupedSection>
    </PanelPage>
  );
}

/** Texterna överst på Profil (brief 89); går att byta här. */
const PROFILE_TEXT = {
  signIn: 'Logga in eller skapa konto',
  signOut: 'Logga ut',
  signOutTitle: 'Logga ut?',
  signOutMessage: 'Det du sparat finns kvar i ditt konto. Dialoger och sökningar på den här enheten tas bort.',
  cancel: 'Avbryt',
  signedOut: 'Du är utloggad',
};

function Stat({ value, label }: { value: number; label: string }) {
  const styles = useStyles();
  return (
    <Text style={styles.stat} accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.statValue}>{value}</Text> {label}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
  },
  names: {
    flex: 1,
  },
  name: {
    ...typography.title2,
    color: t.colors.textPrimary,
  },
  namePlaceholder: {
    height: typography.title2.lineHeight,
    width: profilePanel.avatar * 2,
    borderRadius: radius.control,
    backgroundColor: t.colors.placeholder,
  },
  handle: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  stats: {
    flexDirection: 'row',
    gap: spacing.xl,
    paddingHorizontal: spacing.screenMargin,
    paddingBottom: spacing.lg,
  },
  stat: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  statValue: {
    fontFamily: fonts.ui600,
    color: t.colors.textPrimary,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: spacing.screenMargin,
    marginBottom: spacing.sm,
    backgroundColor: t.colors.border,
  },
}));
