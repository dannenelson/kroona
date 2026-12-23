// Profilvy (brief 37, wireframes.md §4): en person man kan följa. Personerna är
// påhittade användare med publik profil i Supabase (brief 87). Partnerdetaljens språk men liten:
// avatar, namn, @handle, följare, bio, Följ och hyllan Samlingar (personens
// publika samlingar). Samma hierarkirörelse som övriga detaljvyer: avataren
// är zoommålet (profileScreenOptions i components/product/productTransition.ts).
//
// Den egna profilen (brief 141, routen /profile/me från Min profil i panelen):
// byggs ur den egna profilen och de egna samlingarna, så att den syns även när
// profilen är privat. Samlingarna är de som är Publik, som andra skulle se dem
// (inga önskelistor eller privata samlingar). Följ ersätts av Redigera profil,
// som öppnar profilpanelen direkt på Inställningar › Profil (brief 142). Privat profil: raden "Din
// profil är privat. Bara du ser det här." under namnet.
//
// Toppen (brief 143, wireframes §4): samma uppbyggnad med och utan omslagsbild
// (brief 143b). Avataren till vänster och knappen till höger på samma rad,
// texten vänsterställd under: namn, @handle, följare och samlingar, bio
// (radbrytningar visas, inga länkar) och raden med sociala kanaler. Med
// omslagsbild ligger ProfileHero (cover, parallax, toning) ovanför, och
// avataren överlappar coverns nederkant med en ring i bakgrundsfärgen.
//
// Följa (brief 144b, wireframes §4): profilen läses med profile_view, så att
// toppen syns även för en privat profil. Knappen: Följ/Följer (publik), Be om
// att följa/Förfrågan skickad (privat, inte följd). En privat profil man inte
// följer visar raden "Profilen är privat …" i stället för samlingarna.
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { REQUIRE_ACCOUNT_TEXT, useRequireAccount } from '../../components/auth/useRequireAccount';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import Transition, { useScreenAnimation } from 'react-native-screen-transitions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  makeStyles,
  useTheme,
  typography,
  fonts,
  spacing,
  touchTarget,
  edgeBlur,
  motion,
  profileAvatar,
  profileHero,
  radius,
  iconSize,
} from '../../theme';
import { useParallaxHero } from '../../hooks/useParallaxHero';
import ProfileHero from '../../components/ProfileHero';
import ProductImage from '../../components/ProductImage';
import { brandIconRegistry } from '../../components/brandIconRegistry';
import { SOCIAL_INFO, socialEntries } from '../../lib/social';
import { getPersonCollections } from '../../lib/collections';
import { useCollections } from '../../lib/db/hooks';
import {
  followPerson as followPersonRpc,
  invalidateFollowData,
  useProfileView,
  withdrawFollowRequest,
} from '../../lib/db/personFollows';
import { useSnackbar } from '../../components/Snackbar';
import { usePausedSnackbar } from '../../components/usePausedSnackbar';
import { useCollectionSummaries } from '../../lib/db/home';
import { LoadError } from '../../components/LoadState';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { PROFILE_BOUNDARY_GROUP } from '../../components/product/productTransition';
import TopBar, { topBarRightAnchor } from '../../components/TopBar';
import { useAnchoredMenu } from '../../components/AnchoredMenu';
import { useModerationMenu, whoLabel } from '../../components/moderation/useModerationMenu';
import EdgeFade from '../../components/EdgeFade';
import SectionTitle from '../../components/SectionTitle';
import PartnerCard from '../../components/PartnerCard';
import Avatar from '../../components/Avatar';
import Pill from '../../components/Pill';
import { OWN_PROFILE_ID } from '../../lib/ownProfile';
import { useOwnProfile, type HiddenPart } from '../../lib/db/profile';
import { HIDDEN_TEXT } from '../../lib/moderationErrors';
import { openGuidelines } from '../../lib/guidelines';
import { useSession } from '../../lib/session';
import { useUserCollections } from '../../context/UserCollectionsContext';
import { useProductsBySlugs } from '../../lib/db/hooks';
import { cardImage } from '../../lib/catalog';
import { currentSlug } from '../../data/productSlugs';
import { openProfilePanel, PROFILE_SETTINGS_PATH } from '../../lib/profilePanel';
import type { Person } from '../../types/catalog';

/** Texterna på den egna profilen (brief 141). */
const OWN_TEXT = {
  edit: 'Redigera profil',
  private: 'Din profil är privat. Bara du och dina följare ser samlingarna.',
};

/** Följa (brief 144b, wireframes §4). */
const FOLLOW_TEXT = {
  follow: 'Följ',
  following: 'Följer',
  ask: 'Be om att följa',
  requested: 'Förfrågan skickad',
  privateNotice: 'Profilen är privat. Be om att följa för att se samlingarna.',
  unfollowTitle: (name: string) => `Sluta följa ${name}?`,
  unfollowPrivate: 'Profilen är privat. Du behöver be om att följa igen.',
  unfollow: 'Sluta följa',
  cancel: 'Avbryt',
  failed: 'Det gick inte. Kontrollera uppkopplingen och försök igen.',
};

const formatCount = (n: number) => n.toLocaleString('sv-SE');
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function ProfileScreen() {
  // `b` = boundary-id för avataren man öppnade från (zoomen går från/till den).
  const { id, b } = useLocalSearchParams<{ id: string; b?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { isFollowingPerson, toggleFollowPerson, followPerson } = useFollowedPeople();
  // Följa en person kräver ett riktigt konto (brief 91); sluta följa är fritt.
  const requireAccount = useRequireAccount();
  const collectionsQuery = useCollections();
  // Samlingskortens antal från databasen (collection_summaries, brief 96).
  const summaries = useCollectionSummaries().data;
  // Den egna profilen: ur den egna profilen och de egna publika samlingarna.
  const { userId } = useSession();
  const ownProfile = useOwnProfile();
  // Adressen är användarnamnet (brief 144a); de påhittade personernas gamla
  // slug (/profile/maja) leder också rätt. När personen hittats fästs sidan
  // vid användarens id, så att ett byte av användarnamn inte bryter den.
  // Profilen läses med profile_view (brief 144b): toppen även för en privat
  // profil, och tittarens läge (följer, har frågat, får se samlingarna).
  const target = (id ?? '').toLowerCase();
  const [pinnedUserId, setPinnedUserId] = useState<string | null>(null);
  // Det egna användarnamnet visar den egna profilen, även när den är privat.
  const ownByHandle = !!ownProfile?.handle && target === ownProfile.handle;
  const ownRoute = id === OWN_PROFILE_ID || ownByHandle;
  const viewQuery = useProfileView(ownRoute ? userId : (pinnedUserId ?? id ?? null));
  const view = viewQuery.data ?? null;
  const found = view?.person;
  const own = ownRoute || (!!userId && (pinnedUserId === userId || found?.userId === userId));
  const [requestedDraft, setRequestedDraft] = useState<boolean | null>(null);
  // Det nya läget från databasen ersätter det visade direkt.
  useEffect(() => setRequestedDraft(null), [view?.requested]);
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();
  const showPaused = usePausedSnackbar();
  useEffect(() => {
    if (pinnedUserId) return;
    const user = found?.userId ?? (ownByHandle ? userId : null);
    if (user) setPinnedUserId(user);
  }, [pinnedUserId, found?.userId, ownByHandle, userId]);
  const { userCollections } = useUserCollections();
  const ownPublic = own ? userCollections.filter((c) => c.kind === 'collection' && c.visibility === 'public') : [];
  const ownCovers = useProductsBySlugs(ownPublic.flatMap((c) => c.productIds.slice(0, 1)));
  const ownPerson: Person | undefined =
    own && ownProfile && userId
      ? {
          id: OWN_PROFILE_ID,
          kind: 'person',
          name: ownProfile.name,
          handle: ownProfile.handle ?? '',
          bio: ownProfile.bio ?? '',
          initial: ownProfile.name.charAt(0).toUpperCase(),
          userId,
          ...(ownProfile.avatarUrl ? { avatarUrl: ownProfile.avatarUrl } : {}),
          ...(ownProfile.coverUrl ? { coverUrl: ownProfile.coverUrl } : {}),
          social: socialEntries(ownProfile.social),
          // Riktig följarsiffra (brief 144b).
          followers: view?.person.followers ?? 0,
        }
      : undefined;
  const ownCollections = ownPublic.map((c) => ({
    id: c.id,
    name: c.name,
    tag: '',
    imageUrl: cardImage(ownCovers.products.find((p) => p.id === currentSlug(c.productIds[0] ?? ''))) ?? '',
    count: c.productIds.length,
  }));
  const person = own ? ownPerson : found;
  // Samlingarna: ägaren, publik profil eller följare (RLS avgör vad som kommer med).
  const following = !own && !!person && isFollowingPerson(person.id);
  const canSee = own || !!view?.canSee || following;
  const collections = own
    ? ownCollections
    : person && canSee && collectionsQuery.data
      ? getPersonCollections(person.id, collectionsQuery.data.allPeopleCollections).map((c) => ({
          id: c.id,
          name: c.name,
          tag: c.tag,
          imageUrl: c.imageUrl,
          count: summaries?.get(c.id)?.count ?? 0,
        }))
      : [];
  const barHeight = touchTarget + spacing.sm * 2;

  // Innehållet under avataren tonas in på slutet av övergången (som övriga detaljvyer).
  const reduceMotion = useReduceMotion();
  const screenAnimation = useScreenAnimation();
  const revealStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? 1
      : interpolate(
          screenAnimation.value.current.transitionProgress,
          [motion.detailRevealFrom, 1],
          [0, 1],
          Extrapolation.CLAMP,
        ),
  }));

  // Omslagsbildens hero (brief 143): samma höjd och parallax som Partnerdetalj.
  const { width } = useWindowDimensions();
  const coverHeight = (width / profileHero.aspect) * profileHero.heightShare;
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const parallaxStyle = useParallaxHero(scrollY, coverHeight);

  const back = () => router.back();
  // ⋯ på andras profiler (brief 145): Rapportera · Blockera. Efter en
  // blockering går man tillbaka (profilen finns inte längre för en).
  const moderationMenu = useModerationMenu();
  const { colors } = useTheme();
  const anchoredMenu = useAnchoredMenu();
  const reportUserId = !own ? person?.userId : undefined;
  const openMenu = () => {
    if (!person || !reportUserId) return;
    anchoredMenu.open({
      anchor: topBarRightAnchor(width, insets.top),
      items: [
        moderationMenu.report({ type: 'profile', id: reportUserId }),
        moderationMenu.blockItem(reportUserId, whoLabel(person), back),
      ],
    });
  };

  // Laddar: bara toppen (sidan är kort och tonar in). Fel: text och Försök igen.
  if (own ? !ownPerson : viewQuery.isPending) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
      </View>
    );
  }
  if (!own && viewQuery.isError) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <LoadError onRetry={() => viewQuery.refetch()} />
      </View>
    );
  }

  if (!person) {
    return (
      <View style={[styles.container, styles.empty, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <Text style={styles.emptyText}>Personen finns inte.</Text>
      </View>
    );
  }

  const hasCover = !!person.coverUrl;
  const isPrivate = own && ownProfile && !ownProfile.isPublic;
  // Andras privata profil (brief 144b): Be om att följa / Förfrågan skickad.
  const privateOther = !own && !!view && !view.isPublic;
  const requested = !following && (requestedDraft ?? view?.requested ?? false);
  const collectionCount = canSee ? collections.length : (view?.collectionCount ?? 0);

  const ask = () =>
    requireAccount(REQUIRE_ACCOUNT_TEXT.person, async () => {
      setRequestedDraft(true);
      try {
        const status = await followPersonRpc(person.userId ?? '');
        if (status !== 'requested' && status !== 'ok' && status !== 'already') throw new Error(status);
      } catch (e) {
        setRequestedDraft(null);
        // Pausat konto (brief 149): texten och Kontakta oss i stället för nätverksfelet.
        if (e instanceof Error && e.message === 'paused') showPaused();
        else snackbar.show({ icon: 'error', text: FOLLOW_TEXT.failed });
      } finally {
        invalidateFollowData(queryClient);
      }
    });
  const withdraw = async () => {
    setRequestedDraft(false);
    try {
      await withdrawFollowRequest(person.userId ?? '');
    } catch {
      setRequestedDraft(null);
      snackbar.show({ icon: 'error', text: FOLLOW_TEXT.failed });
    } finally {
      invalidateFollowData(queryClient);
    }
  };
  // Sluta följa en privat profil: man måste be om att följa igen.
  const unfollow = () => {
    if (!privateOther) return toggleFollowPerson(person.id);
    Alert.alert(FOLLOW_TEXT.unfollowTitle(person.handle ? `@${person.handle}` : person.name), FOLLOW_TEXT.unfollowPrivate, [
      { text: FOLLOW_TEXT.cancel, style: 'cancel' },
      { text: FOLLOW_TEXT.unfollow, style: 'destructive', onPress: () => toggleFollowPerson(person.id) },
    ]);
  };

  // Avataren är målet för zoomen från raden/kortet, med eller utan omslagsbild.
  const avatar = (
    <Transition.Boundary id={b ?? person.id} group={PROFILE_BOUNDARY_GROUP}>
      <Avatar
        personId={person.userId ?? person.id}
        name={person.name}
        handle={person.handle}
        imageUrl={person.avatarUrl}
        size={profileAvatar}
      />
    </Transition.Boundary>
  );
  const button = own ? (
    // Redigera profil: profilpanelen öppnas direkt på Inställningar › Profil.
    <Pill variant="filled" selected={false} onPress={() => openProfilePanel({ pages: PROFILE_SETTINGS_PATH })}>
      {OWN_TEXT.edit}
    </Pill>
  ) : (
    <Pill
      variant="filled"
      selected={following || requested}
      onPress={() =>
        following
          ? unfollow()
          : privateOther
            ? requested
              ? void withdraw()
              : ask()
            : requireAccount(REQUIRE_ACCOUNT_TEXT.person, () => followPerson(person.id))
      }
    >
      {following
        ? FOLLOW_TEXT.following
        : privateOther
          ? requested
            ? FOLLOW_TEXT.requested
            : FOLLOW_TEXT.ask
          : FOLLOW_TEXT.follow}
    </Pill>
  );
  const texts = (
    <>
      <Text style={styles.name}>{person.name}</Text>
      {isPrivate ? <Text style={styles.private}>{OWN_TEXT.private}</Text> : null}
      {person.handle ? <Text style={styles.handle}>@{person.handle}</Text> : null}
      <Text style={styles.meta}>
        {formatCount(person.followers)} följare · {collectionCount} {collectionCount === 1 ? 'samling' : 'samlingar'}
      </Text>
      {person.bio ? <Text style={styles.bio}>{person.bio}</Text> : null}
      <SocialRow entries={person.social ?? []} />
      {/* Det som Kroona har dolt (brief 145): bara ägaren ser det, med en rad per del. */}
      {own && ownProfile
        ? (Object.keys(ownProfile.hidden) as HiddenPart[]).map((part) => (
            <Text key={part} style={styles.hidden}>
              {`${capitalize(HIDDEN_TEXT.parts[part])}: ${HIDDEN_TEXT.line} `}
              <Text style={styles.hiddenLink} accessibilityRole="link" onPress={() => openGuidelines(colors)}>
                {HIDDEN_TEXT.link}
              </Text>
            </Text>
          ))
        : null}
    </>
  );

  return (
    <View style={styles.container}>
      <Transition.ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: hasCover ? 0 : insets.top + barHeight,
          paddingBottom: insets.bottom + spacing.xxxl,
        }}
      >
        {hasCover ? (
          <ProfileHero
            width={width}
            height={coverHeight}
            parallaxStyle={parallaxStyle}
            cover={<ProductImage uri={person.coverUrl} style={{ width, height: coverHeight }} />}
          />
        ) : null}
        {/* Samma topp med och utan omslagsbild (brief 143b); bara covern, ringen och överlappet skiljer. */}
        <View style={styles.topBody}>
          <View style={[styles.topRow, hasCover && styles.overlap]}>
            <View style={hasCover ? styles.ring : undefined}>{avatar}</View>
            <Reanimated.View style={[hasCover && styles.ringButton, revealStyle]}>{button}</Reanimated.View>
          </View>
          <Reanimated.View style={[styles.topText, revealStyle]}>{texts}</Reanimated.View>
        </View>

        {!canSee ? (
          <Reanimated.View style={revealStyle}>
            <Text style={styles.privateNotice}>{FOLLOW_TEXT.privateNotice}</Text>
          </Reanimated.View>
        ) : null}
        {collections.length > 0 && (
          <Reanimated.View style={revealStyle}>
            <SectionTitle title="Samlingar" style={styles.sectionTitle} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {collections.map((c) => (
                <PartnerCard
                  key={c.id}
                  id={c.id}
                  name={c.name}
                  tag={c.tag}
                  imageUrl={c.imageUrl}
                  itemCount={c.count}
                  variant="style"
                />
              ))}
            </ScrollView>
          </Reanimated.View>
        )}
      </Transition.ScrollView>

      <EdgeFade
        position="top"
        height={insets.top + barHeight + spacing.lg}
        blurHeight={insets.top + edgeBlur.topExtra}
      />
      <View style={[styles.topChrome, { paddingTop: insets.top }]} pointerEvents="box-none">
        <TopBar
          tone={hasCover ? 'photo' : 'theme'}
          left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }}
          right={
            reportUserId
              ? [{ name: 'more-horizontal', accessibilityLabel: 'Fler val', onPress: openMenu }]
              : undefined
          }
        />
      </View>
    </View>
  );
}

/**
 * Sociala kanaler (brief 143): ikon och @användarnamn per kanal, i ordningen
 * Instagram · TikTok · Pinterest · YouTube, radbrytning när de inte ryms. Ett
 * tryck öppnar tjänstens app eller webb; adressen byggs bara ur det validerade
 * namnet (lib/social.ts).
 */
function SocialRow({ entries }: { entries: NonNullable<Person['social']> }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (entries.length === 0) return null;
  return (
    <View style={styles.social}>
      {entries.map(({ service, username }) => {
        const info = SOCIAL_INFO[service];
        const Brand = brandIconRegistry[info.icon];
        return (
          <Pressable
            key={service}
            accessibilityRole="link"
            accessibilityLabel={`${info.label}, @${username}`}
            hitSlop={spacing.sm}
            onPress={() => void Linking.openURL(info.url(username)).catch(() => undefined)}
            style={({ pressed }) => [styles.socialItem, pressed && styles.pressed]}
          >
            <Brand width={iconSize.md} height={iconSize.md} color={colors.textPrimary} />
            <Text style={styles.socialText} numberOfLines={1}>
              @{username}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  empty: {
    gap: spacing.lg,
  },
  // Andras privata profil (brief 144b): raden i stället för hyllan.
  privateNotice: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xl,
  },
  emptyText: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
  name: {
    ...typography.title1,
    color: t.colors.textPrimary,
  },
  handle: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  meta: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  bio: {
    ...typography.body,
    color: t.colors.textPrimary,
    marginTop: spacing.sm,
  },
  // Toppen under covern (eller under tillbakapilen): på temats bakgrund, så att
  // covern glider in bakom vid parallax.
  topBody: {
    backgroundColor: t.colors.bg,
    paddingHorizontal: spacing.screenMargin,
  },
  // Avatar vänster, knapp höger, nederkanterna i linje.
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  // Med omslagsbild: avataren överlappar coverns nederkant med halva sin höjd.
  overlap: {
    marginTop: -(profileAvatar / 2 + spacing.xs),
  },
  // Ringen i bakgrundsfärgen; den negativa marginalen håller avataren vid
  // sidmarginalen, som utan omslagsbild.
  ring: {
    padding: spacing.xs,
    marginLeft: -spacing.xs,
    borderRadius: radius.full,
    backgroundColor: t.colors.bg,
  },
  // Knappens nederkant i linje med avatarens, inte ringens.
  ringButton: {
    paddingBottom: spacing.xs,
  },
  topText: {
    alignItems: 'flex-start',
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
  social: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.lg,
    rowGap: spacing.sm,
    marginTop: spacing.sm,
  },
  socialItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  socialText: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  pressed: {
    opacity: motion.pressedOpacity,
  },
  private: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  hidden: {
    ...typography.label,
    color: t.colors.textSecondary,
    marginTop: spacing.sm,
  },
  hiddenLink: {
    color: t.colors.textPrimary,
    textDecorationLine: 'underline',
  },
  sectionTitle: {
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.sm,
  },
  shelf: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.gutter,
  },
  topChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
}));
