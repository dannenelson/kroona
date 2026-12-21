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
// Toppen (brief 143, wireframes §4): med omslagsbild ProfileHero (cover,
// parallax, toning) och avataren som överlappar coverns nederkant till vänster
// med en ring i bakgrundsfärgen, knappen till höger i samma höjd, texten
// vänsterställd under. Utan omslagsbild den centrerade toppen som förut. Under
// namnet: bio (radbrytningar visas, inga länkar) och raden med sociala kanaler.
import { Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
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
import { useCollections, usePeople } from '../../lib/db/hooks';
import { useCollectionSummaries } from '../../lib/db/home';
import { LoadError } from '../../components/LoadState';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { PROFILE_BOUNDARY_GROUP } from '../../components/product/productTransition';
import TopBar from '../../components/TopBar';
import EdgeFade from '../../components/EdgeFade';
import SectionTitle from '../../components/SectionTitle';
import PartnerCard from '../../components/PartnerCard';
import Avatar from '../../components/Avatar';
import Pill from '../../components/Pill';
import { OWN_PROFILE_ID } from '../../lib/ownProfile';
import { useOwnProfile } from '../../lib/db/profile';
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
  private: 'Din profil är privat. Bara du ser det här.',
};

const formatCount = (n: number) => n.toLocaleString('sv-SE');

export default function ProfileScreen() {
  // `b` = boundary-id för avataren man öppnade från (zoomen går från/till den).
  const { id, b } = useLocalSearchParams<{ id: string; b?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { isFollowingPerson, toggleFollowPerson, followPerson } = useFollowedPeople();
  // Följa en person kräver ett riktigt konto (brief 91); sluta följa är fritt.
  const requireAccount = useRequireAccount();
  const peopleQuery = usePeople();
  const collectionsQuery = useCollections();
  // Samlingskortens antal från databasen (collection_summaries, brief 96).
  const summaries = useCollectionSummaries().data;
  // Den egna profilen: ur den egna profilen och de egna publika samlingarna.
  const own = id === OWN_PROFILE_ID;
  const { userId } = useSession();
  const ownProfile = useOwnProfile();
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
          // DUMMY som för övriga personer (riktiga siffror Fas 1).
          followers: 0,
        }
      : undefined;
  const ownCollections = ownPublic.map((c) => ({
    id: c.id,
    name: c.name,
    tag: '',
    imageUrl: cardImage(ownCovers.products.find((p) => p.id === currentSlug(c.productIds[0] ?? ''))) ?? '',
    count: c.productIds.length,
  }));
  const person = own ? ownPerson : peopleQuery.data?.find((p) => p.id === id);
  const collections = own
    ? ownCollections
    : person && collectionsQuery.data
      ? getPersonCollections(person.id, collectionsQuery.data.peopleCollections).map((c) => ({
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

  // Laddar: bara toppen (sidan är kort och tonar in). Fel: text och Försök igen.
  if (own ? !ownPerson : peopleQuery.isLoading) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
      </View>
    );
  }
  if (!own && peopleQuery.isError) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <LoadError onRetry={() => peopleQuery.refetch()} />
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

  const following = isFollowingPerson(person.id);
  const hasCover = !!person.coverUrl;
  const isPrivate = own && ownProfile && !ownProfile.isPublic;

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
      selected={following}
      onPress={() =>
        following ? toggleFollowPerson(person.id) : requireAccount(REQUIRE_ACCOUNT_TEXT.person, () => followPerson(person.id))
      }
    >
      {following ? 'Följer' : 'Följ'}
    </Pill>
  );
  const align = hasCover ? styles.start : styles.center;
  const texts = (
    <>
      <Text style={[styles.name, align]}>{person.name}</Text>
      {isPrivate ? <Text style={[styles.private, align]}>{OWN_TEXT.private}</Text> : null}
      {person.handle ? <Text style={styles.handle}>@{person.handle}</Text> : null}
      <Text style={styles.meta}>
        {formatCount(person.followers)} följare · {collections.length} {collections.length === 1 ? 'samling' : 'samlingar'}
      </Text>
      {person.bio ? <Text style={[styles.bio, align]}>{person.bio}</Text> : null}
      <SocialRow entries={person.social ?? []} centered={!hasCover} />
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
          <>
            <ProfileHero
              width={width}
              height={coverHeight}
              parallaxStyle={parallaxStyle}
              cover={<ProductImage uri={person.coverUrl} style={{ width, height: coverHeight }} />}
            />
            <View style={styles.coverBody}>
              <View style={styles.coverRow}>
                <View style={styles.ring}>{avatar}</View>
                <Reanimated.View style={[styles.coverButton, revealStyle]}>{button}</Reanimated.View>
              </View>
              <Reanimated.View style={[styles.coverText, revealStyle]}>{texts}</Reanimated.View>
            </View>
          </>
        ) : (
          <View style={styles.head}>
            {avatar}
            <Reanimated.View style={[styles.headText, revealStyle]}>
              {texts}
              <View style={styles.buttonGap}>{button}</View>
            </Reanimated.View>
          </View>
        )}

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
function SocialRow({ entries, centered }: { entries: NonNullable<Person['social']>; centered: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (entries.length === 0) return null;
  return (
    <View style={[styles.social, centered && styles.socialCentered]}>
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
  emptyText: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
  head: {
    alignItems: 'center',
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  headText: {
    alignItems: 'center',
    gap: spacing.xs,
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
  center: {
    textAlign: 'center',
  },
  start: {
    textAlign: 'left',
  },
  // Utan omslagsbild: luft mellan texten och knappen (förut bions marginal).
  buttonGap: {
    marginTop: spacing.md,
  },
  // Med omslagsbild: innehållet ligger på temats bakgrund ovanpå heroens nederkant.
  coverBody: {
    backgroundColor: t.colors.bg,
    paddingHorizontal: spacing.screenMargin,
  },
  // Avataren överlappar coverns nederkant med halva sin höjd (och ringen).
  coverRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -(profileAvatar / 2 + spacing.xs),
  },
  ring: {
    padding: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: t.colors.bg,
  },
  coverButton: {
    paddingBottom: spacing.xs,
  },
  coverText: {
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
  socialCentered: {
    justifyContent: 'center',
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
