// Profil (brief 64), första sidan i profilpanelen (brief 135): avatar, namn,
// @handle, räknare och rader. Brief 142: överdelen (avatar, namn, @handle,
// e-post och "Visa profil ›") är för riktiga konton en tryckyta som stänger
// panelen och öppnar den egna Profildetaljen. Rader: Inställningar · Hjälp ·
// Logga ut (brief 141 tog bort Sparade produkter och Mina listor). Längst ner
// versionen.
// Brief 89: en gäst ser en neutral personikon, "Gäst" och raden "Logga in"
// överst; ett riktigt konto ser sitt namn, @handle och sin e-post.
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { makeStyles, useTheme, typography, fonts, spacing, radius, iconSize, profilePanel } from '../../theme';
import Icon from '../Icon';
import { useSession } from '../../lib/session';
import { useProfileDisplay } from '../../lib/db/profile';
import { useSheet } from '../Sheet';
import { makeLoginStep } from '../auth/LoginStep';
import { useSnackbar } from '../Snackbar';
import PanelPage from './PanelPage';
import { usePanel } from './panelContext';
import { signOut } from '../../lib/auth';
import { useSavedProducts } from '../../context/SavedProductsContext';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import Avatar from '../Avatar';
import { GroupedRow, GroupedSection } from '../GroupedList';
import { useFollowRequests } from '../../lib/db/personFollows';
import { OWN_PROFILE_ID } from '../../lib/ownProfile';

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
  const { colors } = useTheme();
  /** Riktigt konto med hämtad profil: överdelen öppnar den egna profilen. */
  const own = !isAnonymous && !!profile;
  // Väntande följförfrågningar som siffra på Inställningar (brief 144b).
  const { requests } = useFollowRequests();
  // Egen profil i appens fulla bredd: panelen stängs först.
  const openOwnProfile = () =>
    panel.leave(() => router.push({ pathname: '/profile/[id]', params: { id: OWN_PROFILE_ID } }));
  const [signingOut, setSigningOut] = useState(false);
  const version = Constants.expoConfig?.version ?? '1.0.0';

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
    <PanelPage
      title={name}
      largeTitle={false}
      threshold={NAME_THRESHOLD}
      footer={<Text style={styles.version}>{`${PROFILE_TEXT.version} ${version}`}</Text>}
    >
      {/* Överdelen (brief 142): för ett riktigt konto en enda tryckyta som stänger
          panelen och öppnar den egna Profildetaljen. Bild och namn ändras i
          Inställningar › Profil. En gäst har ingen tryckyta här. */}
      <Pressable
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
        disabled={!own}
        // Gästen: ingen knapp, namnet läses som rubrik som förut.
        accessible={own}
        accessibilityRole={own ? 'button' : undefined}
        accessibilityLabel={own ? PROFILE_TEXT.viewProfileLabel : undefined}
        onPress={own ? openOwnProfile : undefined}
      >
        <Avatar {...avatar} anonymous={guest} size={profilePanel.avatar} />
        <View style={styles.names}>
          {loading ? (
            // Platshållare medan profilen hämtas (brief 91), i namnradens höjd.
            <View style={styles.namePlaceholder} accessibilityLabel="Laddar" accessible />
          ) : (
            <Text style={styles.name} accessibilityRole={own ? undefined : 'header'}>
              {name}
            </Text>
          )}
          {!guest && profile?.handle ? <Text style={styles.handle}>@{profile.handle}</Text> : null}
          {!guest && email ? <Text style={styles.handle}>{email}</Text> : null}
          {own ? (
            <View style={styles.viewProfile}>
              <Text style={styles.viewProfileText}>{PROFILE_TEXT.viewProfile}</Text>
              <Icon name="chevron-right" color={colors.textSecondary} size={iconSize.chevron} />
            </View>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.stats}>
        <Stat value={following} label="Följer" />
        <Stat value={savedProducts.length} label="Sparade" />
      </View>
      <View style={styles.divider} />

      <GroupedSection>
        {isAnonymous ? (
          <GroupedRow icon="user" label={PROFILE_TEXT.signIn} onPress={() => sheet.open(makeLoginStep())} />
        ) : null}
        <GroupedRow icon="settings" label="Inställningar" badge={own ? requests.length : 0} onPress={() => panel.push('settings')} />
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
  viewProfile: 'Visa profil',
  viewProfileLabel: 'Visa din profil',
  version: 'Version',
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
  pressed: {
    backgroundColor: t.colors.pressed,
  },
  names: {
    flex: 1,
  },
  viewProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  viewProfileText: {
    ...typography.body,
    color: t.colors.textSecondary,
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
  version: {
    ...typography.caption,
    color: t.colors.textTertiary,
    textAlign: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: spacing.screenMargin,
    marginBottom: spacing.sm,
    backgroundColor: t.colors.border,
  },
}));
