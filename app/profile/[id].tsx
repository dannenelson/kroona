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
import { ScrollView, Text, View } from 'react-native';
import { REQUIRE_ACCOUNT_TEXT, useRequireAccount } from '../../components/auth/useRequireAccount';
import Reanimated, { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import Transition, { useScreenAnimation } from 'react-native-screen-transitions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, fonts, spacing, touchTarget, edgeBlur, motion, profileAvatar } from '../../theme';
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
          bio: '',
          initial: ownProfile.name.charAt(0).toUpperCase(),
          userId,
          ...(ownProfile.avatarUrl ? { avatarUrl: ownProfile.avatarUrl } : {}),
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

  return (
    <View style={styles.container}>
      <Transition.ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: insets.top + barHeight, paddingBottom: insets.bottom + spacing.xxxl }}
      >
        <View style={styles.head}>
          {/* Avataren är målet för zoomen från raden/kortet. */}
          <Transition.Boundary id={b ?? person.id} group={PROFILE_BOUNDARY_GROUP}>
            <Avatar personId={person.userId ?? person.id} name={person.name} handle={person.handle} imageUrl={person.avatarUrl} size={profileAvatar} />
          </Transition.Boundary>
          <Reanimated.View style={[styles.headText, revealStyle]}>
            <Text style={styles.name}>{person.name}</Text>
            {own && ownProfile && !ownProfile.isPublic ? <Text style={styles.private}>{OWN_TEXT.private}</Text> : null}
            {person.handle ? <Text style={styles.handle}>@{person.handle}</Text> : null}
            <Text style={styles.meta}>
              {formatCount(person.followers)} följare · {collections.length}{' '}
              {collections.length === 1 ? 'samling' : 'samlingar'}
            </Text>
            {person.bio ? <Text style={styles.bio}>{person.bio}</Text> : <View style={styles.noBio} />}
            {own ? (
              // Redigera profil: profilpanelen öppnas direkt på Inställningar.
              <Pill variant="filled" selected={false} onPress={() => openProfilePanel({ pages: PROFILE_SETTINGS_PATH })}>
                {OWN_TEXT.edit}
              </Pill>
            ) : (
              <Pill
                variant="filled"
                selected={following}
                onPress={() =>
                  following
                    ? toggleFollowPerson(person.id)
                    : requireAccount(REQUIRE_ACCOUNT_TEXT.person, () => followPerson(person.id))
                }
              >
                {following ? 'Följer' : 'Följ'}
              </Pill>
            )}
          </Reanimated.View>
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
        <TopBar tone="theme" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
      </View>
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
    textAlign: 'center',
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
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  private: {
    ...typography.body,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
  // Utan bio: samma luft ovanför knappen som bions marginal ger.
  noBio: {
    height: spacing.sm,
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
