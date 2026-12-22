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
import { useEffect, useState } from 'react';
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
  const { userId } = useSession();
  const ownProfile = useOwnProfile();
  // Adressen är användarnamnet (brief 144a); de påhittade personernas gamla
  // slug (/profile/maja) leder också rätt. När personen hittats fästs sidan
  // vid användarens id, så att ett byte av användarnamn inte bryter den.
  const target = (id ?? '').toLowerCase();
  const [pinnedUserId, setPinnedUserId] = useState<string | null>(null);
  const people = peopleQuery.data;
  const found =
    people?.find((p) => (pinnedUserId ? p.userId === pinnedUserId : p.handle === target)) ??
    (pinnedUserId ? undefined : people?.find((p) => p.id === target));
  // Det egna användarnamnet visar den egna profilen, även när den är privat.
  const ownByHandle = !!ownProfile?.handle && target === ownProfile.handle;
  const own =
    id === OWN_PROFILE_ID || (!!userId && (ownByHandle || pinnedUserId === userId || found?.userId === userId));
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
  const person = own ? ownPerson : found;
  const collections = own
    ? ownCollections
    : person && collectionsQuery.data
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
  const texts = (
    <>
      <Text style={styles.name}>{person.name}</Text>
      {isPrivate ? <Text style={styles.private}>{OWN_TEXT.private}</Text> : null}
      {person.handle ? <Text style={styles.handle}>@{person.handle}</Text> : null}
      <Text style={styles.meta}>
        {formatCount(person.followers)} följare · {collections.length} {collections.length === 1 ? 'samling' : 'samlingar'}
      </Text>
      {person.bio ? <Text style={styles.bio}>{person.bio}</Text> : null}
      <SocialRow entries={person.social ?? []} />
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
