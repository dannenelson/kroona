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
import { makeStyles, useTheme, typography, fonts, spacing, radius, iconSize, profilePanel, touchTarget, motion } from '../../theme';
import Icon from '../Icon';
import { useSession } from '../../lib/session';
import { useProfileDisplay } from '../../lib/db/profile';
import { useSheet } from '../Sheet';
import { makeLoginStep } from '../auth/LoginStep';
import { useSnackbar } from '../Snackbar';
import PanelPage from './PanelPage';
import { usePanel } from './panelContext';
import { useLeaveToHome } from './useLeaveToHome';
import { signOut } from '../../lib/auth';
import { useSavedProducts } from '../../context/SavedProductsContext';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import Avatar from '../Avatar';
import { GroupedRow, GroupedSection } from '../GroupedList';
import { useFollowRequests } from '../../lib/db/personFollows';
import { OWN_PROFILE_ID } from '../../lib/ownProfile';
import { useAccountPause } from '../../lib/db/accountPause';
import { PAUSE_TEXT } from '../../lib/moderationErrors';
import { openGuidelines, openInAppBrowser } from '../../lib/guidelines';
import { GUIDELINES_URL, PRIVACY_URL, TERMS_URL } from '../../lib/policyLinks';
import { openContactMail } from '../../lib/contact';

/** Avataren och namnet bredvid har passerat toppen. */
const NAME_THRESHOLD = profilePanel.avatar;

export default function ProfileHome() {
  const router = useRouter();
  const styles = useStyles();
  const { savedProducts } = useSavedProducts();
  const { followedCollectionIds } = useFollowedCollections();
  const { followedPeopleIds } = useFollowedPeople();
  const session = useSession();
  const display = useProfileDisplay();
  const panel = usePanel();
  const leaveToHome = useLeaveToHome();
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const { colors } = useTheme();
  // Väntande följförfrågningar som siffra på Inställningar (brief 144b).
  const { requests } = useFollowRequests();
  // Pausat konto (brief 149): raden under överdelen.
  const pause = useAccountPause();
  const live = {
    isAnonymous: session.isAnonymous,
    email: session.email,
    guest: display.guest,
    loading: display.loading,
    profile: display.profile,
    name: display.name,
    avatar: display.avatar,
    following: followedCollectionIds.length + followedPeopleIds.length,
    saved: savedProducts.length,
    requests: requests.length,
    paused: pause.paused,
  };
  // Under utloggningen visas sidan som när den bekräftades, så att den inte
  // hinner ritas om som gäst innan panelen stängs (brief 148).
  const [frozen, setFrozen] = useState<typeof live | null>(null);
  const { isAnonymous, email, guest, loading, profile, name, avatar, following, saved, requests: requestCount, paused } = frozen ?? live;
  /** Riktigt konto med hämtad profil: överdelen öppnar den egna profilen. */
  const own = !isAnonymous && !!profile;
  // Egen profil i appens fulla bredd: panelen stängs först.
  const openOwnProfile = () =>
    panel.leave(() => router.push({ pathname: '/profile/[id]', params: { id: OWN_PROFILE_ID } }));
  const signingOut = frozen !== null;
  const version = Constants.expoConfig?.version ?? '1.0.0';

  // Logga in från panelen (brief 148): arket och panelen stängs i samma rörelse;
  // LoginStep visar snackbaren.
  const openLogin = () =>
    sheet.open(
      makeLoginStep({
        onDone: () => {
          sheet.close();
          panel.close();
        },
      }),
    );

  // Logga ut (brief 90): bara riktiga konton, efter en kort bekräftelse.
  const confirmSignOut = () =>
    Alert.alert(PROFILE_TEXT.signOutTitle, PROFILE_TEXT.signOutMessage, [
      { text: PROFILE_TEXT.cancel, style: 'cancel' },
      {
        text: PROFILE_TEXT.signOut,
        style: 'destructive',
        onPress: async () => {
          setFrozen(live);
          try {
            // Hem utan panel, med snackbaren (brief 148); sidan förblir fryst tills panelen är borta.
            await leaveToHome(signOut, () => snackbar.show({ icon: 'signedOut', text: PROFILE_TEXT.signedOut }));
          } catch {
            // Misslyckas utloggningen ligger panelen kvar och sidan visar läget som det är.
            setFrozen(null);
          }
        },
      },
    ]);

  return (
    <PanelPage
      title={name}
      largeTitle={false}
      threshold={NAME_THRESHOLD}
      footer={
        <View style={styles.footer}>
          {/* Policylänkarna (brief 149), för gäster och konton. */}
          <InlineLinks
            small
            centered
            links={[
              { label: PROFILE_TEXT.privacy, onPress: () => openInAppBrowser(PRIVACY_URL, colors) },
              { label: PROFILE_TEXT.terms, onPress: () => openInAppBrowser(TERMS_URL, colors) },
              { label: PROFILE_TEXT.guidelines, onPress: () => openInAppBrowser(GUIDELINES_URL, colors) },
            ]}
          />
          <Text style={styles.version}>{`${PROFILE_TEXT.version} ${version}`}</Text>
        </View>
      }
    >
      {/* Överdelen (brief 142): för ett riktigt konto en enda tryckyta som stänger
          panelen och öppnar den egna Profildetaljen. Bild och namn ändras i
          Inställningar › Profil. En gäst har ingen tryckyta här. */}
      <Pressable
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
        disabled={!own || signingOut}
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
      {paused ? (
        <View style={styles.paused}>
          <View style={styles.pausedLine}>
            <Icon name="warning" color={colors.textSecondary} size={iconSize.sm} />
            <Text style={styles.pausedText}>{PAUSE_TEXT.line}</Text>
          </View>
          <InlineLinks
            links={[
              { label: PAUSE_TEXT.guidelines, onPress: () => openGuidelines(colors) },
              { label: PAUSE_TEXT.contact, onPress: openContactMail },
            ]}
          />
        </View>
      ) : null}
      <View style={styles.stats}>
        <Stat value={following} label="Följer" />
        <Stat value={saved} label="Sparade" />
      </View>
      <View style={styles.divider} />

      <GroupedSection>
        {isAnonymous ? (
          <GroupedRow icon="user" label={PROFILE_TEXT.signIn} onPress={openLogin} />
        ) : null}
        <GroupedRow icon="settings" label="Inställningar" badge={own ? requestCount : 0} onPress={() => panel.push('settings')} />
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
  privacy: 'Integritet',
  terms: 'Villkor',
  guidelines: 'Riktlinjer',
};

/**
 * Textlänkar på en rad med " · " emellan (brief 149). Varje länk är en egen
 * knapp med träffytan 44. `small`: policylänkarna i foten (`caption`,
 * `textSecondary`, utan understrykning).
 */
function InlineLinks({
  links,
  centered = false,
  small = false,
}: {
  links: { label: string; onPress: () => void }[];
  centered?: boolean;
  small?: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.links, centered && styles.linksCentered]}>
      {links.map((link, i) => (
        <View key={link.label} style={styles.linkItem}>
          {i > 0 ? (
            <Text style={[styles.linkSeparator, small && styles.linkSmall]} importantForAccessibility="no" accessibilityElementsHidden>
              {' · '}
            </Text>
          ) : null}
          <Pressable
            onPress={link.onPress}
            accessibilityRole="link"
            style={({ pressed }) => [styles.link, pressed && styles.linkPressed]}
          >
            <Text style={[styles.linkText, small && styles.linkSmall]}>{link.label}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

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
  // Pausat konto (brief 149): label i textSecondary, varningsikonen före.
  paused: {
    paddingHorizontal: spacing.screenMargin,
    paddingBottom: spacing.md,
  },
  pausedLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  pausedText: {
    ...typography.label,
    flex: 1,
    color: t.colors.textSecondary,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  linksCentered: {
    justifyContent: 'center',
  },
  linkItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  link: {
    minHeight: touchTarget,
    justifyContent: 'center',
  },
  linkPressed: {
    opacity: motion.pressedOpacity,
  },
  linkText: {
    ...typography.label,
    color: t.colors.textPrimary,
    textDecorationLine: 'underline',
  },
  linkSeparator: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  linkSmall: {
    ...typography.caption,
    color: t.colors.textSecondary,
    textDecorationLine: 'none',
  },
  footer: {
    alignItems: 'center',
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
