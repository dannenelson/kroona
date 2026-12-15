// Profil (brief 64): den egna sidan, öppnas från avataren på Hem och glider in
// från vänster (slideFromLeftScreenOptions). Avatar, namn, @handle, räknare
// och en lista. Raderna öppnar det som finns (Sparade produkter, Sparat,
// Inställningar); Hjälp har ingen sida än och visar en platshållare.
// Brief 89: en gäst ser en neutral personikon, "Gäst" och raden "Logga in"
// överst; ett riktigt konto ser sitt namn, @handle och sin e-post.
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing, radius, profileAvatar } from '../theme';
import { useSession } from '../lib/session';
import { useProfileDisplay } from '../lib/db/profile';
import { useSheet } from '../components/Sheet';
import { makeLoginStep } from '../components/auth/LoginStep';
import { useSnackbar } from '../components/Snackbar';
import { NAME_TEXT, makeNameEditStep } from '../components/auth/NameEditStep';
import { AVATAR_TEXT, useAvatarMenu } from '../components/auth/useAvatarMenu';
import { signOut } from '../lib/auth';
import { useSavedProducts } from '../context/SavedProductsContext';
import { useFollowedCollections } from '../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../context/FollowedPeopleContext';
import { ALL_SAVED_ID } from '../context/UserCollectionsContext';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../components/ScreenTop';
import Reanimated from 'react-native-reanimated';
import Avatar from '../components/Avatar';
import { GroupedRow, GroupedSection } from '../components/GroupedList';

/** Namnet har passerat under toppen: innehållets luft, avataren, avstånd och namnraden. */
const NAME_THRESHOLD = spacing.lg + profileAvatar + spacing.lg + typography.title1.lineHeight;

export default function MeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  const { savedProducts } = useSavedProducts();
  const { followedCollectionIds } = useFollowedCollections();
  const { followedPeopleIds } = useFollowedPeople();
  const following = followedCollectionIds.length + followedPeopleIds.length;
  const { isAnonymous, email } = useSession();
  const { guest, loading, profile, name, avatar } = useProfileDisplay();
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
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen; namnet tonar in där (brief 84, som Produktdetalj). */}
      <Reanimated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT, paddingBottom: insets.bottom + spacing.xxl }}
      >
        <View style={styles.content}>
          <View style={styles.head}>
            {/* Egen profilbild (brief 133): menyn, eller inloggningen för en gäst. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={AVATAR_TEXT.change}
              accessibilityState={{ busy: avatarMenu.busy }}
              disabled={loading}
              onPress={avatarMenu.open}
            >
              <Avatar {...avatar} anonymous={guest} busy={avatarMenu.busy} size={profileAvatar} />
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
                  onPress={profile ? () => sheet.open(makeNameEditStep(profile.name)) : undefined}
                >
                  {name}
                </Text>
              )}
              {!guest && profile?.handle ? <Text style={styles.handle}>@{profile.handle}</Text> : null}
              {!guest && email ? <Text style={styles.handle}>{email}</Text> : null}
            </View>
            <View style={styles.stats}>
              <Stat value={following} label="Följer" />
              <Stat value={savedProducts.length} label="Sparade" />
            </View>
          </View>

          {isAnonymous ? (
            <GroupedSection>
              <GroupedRow icon="user" label={PROFILE_TEXT.signIn} onPress={() => sheet.open(makeLoginStep())} />
            </GroupedSection>
          ) : null}
          <GroupedSection>
            <GroupedRow
              icon="bookmark"
              label="Sparade produkter"
              onPress={() => router.push({ pathname: '/collection/[id]', params: { id: ALL_SAVED_ID } })}
            />
            <GroupedRow icon="folders" label="Mina listor" onPress={() => router.navigate('/saved')} />
            <GroupedRow icon="settings" label="Inställningar" onPress={() => router.push('/settings')} />
            <GroupedRow
              icon="info"
              label="Hjälp"
              onPress={() => router.push({ pathname: '/placeholder', params: { title: 'Hjälp' } })}
            />
          </GroupedSection>
          {!isAnonymous && profile ? (
            <GroupedSection>
              <GroupedRow icon="log-out" label={PROFILE_TEXT.signOut} onPress={signingOut ? undefined : confirmSignOut} />
            </GroupedSection>
          ) : null}
        </View>
      </Reanimated.ScrollView>
      <ScreenTop title={name} scrollY={scrollY} threshold={NAME_THRESHOLD} />
    </View>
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
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  content: {
    gap: spacing.xxl,
    paddingTop: spacing.lg,
  },
  head: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
  },
  names: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  name: {
    ...typography.title1,
    textAlign: 'center',
    color: t.colors.textPrimary,
  },
  namePlaceholder: {
    height: typography.title1.lineHeight,
    width: profileAvatar * 1.5,
    borderRadius: radius.control,
    backgroundColor: t.colors.placeholder,
  },
  handle: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  stats: {
    flexDirection: 'row',
    gap: spacing.xxl,
  },
  stat: {
    alignItems: 'center',
  },
  statValue: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  statLabel: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
}));
