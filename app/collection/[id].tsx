// Samlingsdetalj (brief 28, wireframes.md §2): innehållet i en kuraterad
// samling (data/collections.ts: Kroona-teman och varumärkens kollektioner).
// Nås från temakorten på Hem (CollectionRow), Samlingar-hyllan på
// Partnerdetalj och Sparat ("Sparade produkter" med id `saved` och egna samlingar,
// brief 32). Ligger i rotens stack som Produktdetalj, med samma hierarkirörelse: kortets bild zoomar till covern, drag nedåt överst och
// kantswipe stänger (collectionScreenOptions i components/product/productTransition.ts).
// Filter (brief 77): filterraden ersätter text-flikarna och kommer direkt under
// hero; antalet står i resultatraden (brief 78). Egna listor sorteras Senast
// sparad. Inget filter i redigeringsläget.
import { useEffect, useMemo, useState } from 'react';
import { Image, Text, View, useWindowDimensions } from 'react-native';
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
import { makeStyles, typography, spacing, touchTarget, edgeBlur, motion, profileHero, listRow, radius, filterList } from '../../theme';
import { useProductFilters } from '../../hooks/useProductFilters';
import FilteredProducts from '../../components/FilteredProducts';
import { getCollectionProducts, getCurator } from '../../lib/collections';
import { useCollections, usePeople, useProducts, useProductsBySlugs, useRetailers } from '../../lib/db/hooks';
import type { ProductQuery } from '../../lib/db/queries';
import { LoadError, ProductGridPlaceholder, ScreenPlaceholder } from '../../components/LoadState';
import { logoFromUrl } from '../../components/RemoteLogo';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useSavedProducts } from '../../context/SavedProductsContext';
import { ALL_SAVED_ID, ALL_SAVED_NAME, useUserCollections } from '../../context/UserCollectionsContext';
import CollectionMosaic from '../../components/CollectionMosaic';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useParallaxHero } from '../../hooks/useParallaxHero';
import { COLLECTION_BOUNDARY_GROUP } from '../../components/product/productTransition';
import TopBar, { topBarRightAnchor } from '../../components/TopBar';
import { useAnchoredMenu } from '../../components/AnchoredMenu';
import type { ContextMenuItem } from '../../components/ProductContextMenu';
import { useFollowToggle } from '../../hooks/useFollowToggle';
import { useUserCollectionMenu } from '../../hooks/useUserCollectionMenu';
import EdgeFade from '../../components/EdgeFade';
import ProfileHero from '../../components/ProfileHero';
import { useSnackbar } from '../../components/Snackbar';
import Button from '../../components/Button';
import IconButton from '../../components/IconButton';
import type { Product } from '../../types/product';
import type { IconName } from '../../components/Icon';

/** Det skärmen visar, oavsett om samlingen är kuraterad, egen eller "Sparade produkter". */
type CollectionView = {
  id: string;
  name: string;
  products: Product[];
  /** Kuraterade samlingar har en bild; egna och "Sparade produkter" visar mosaik. */
  imageUrl?: string;
  /** Raden "vad av vem" i hero (brief 74), t.ex. "Kollektion av Filippa K". */
  byline: string;
  /** Ikon före raden: lås (egen privat samling) eller gåva (önskelista, brief 75). */
  bylineIcon?: IconName;
  /** Kuratorns sida: Partnerdetalj (varumärke) eller profil (person). Raden är tryckbar bara då. */
  curatorHref?: { pathname: '/partner/[id]' | '/profile/[id]'; id: string };
  /** Bara kuraterade samlingar kan följas (egna har ingen Följ-knapp). */
  followable: boolean;
  /** DUMMYDATA: följare exklusive användaren (kuraterade samlingar). */
  followers: number;
  byBrand: boolean;
  emptyTitle: string;
  emptyHint: string;
  /** Logotyp som ersätter titeln (Kroonas samlingar). */
  logoUrl?: string;
};

export default function CollectionScreen() {
  // `b` = boundary-id för det kort man öppnade från (zoomen går från/till det).
  const { id, b, edit } = useLocalSearchParams<{ id: string; b?: string; edit?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  const { isFollowed, toggleFollowed } = useFollowedCollections();
  const { savedProductsInOrder: savedProducts } = useSavedProducts();
  const { getUserCollection, markCollectionOpened, removeProductFromCollection } = useUserCollections();
  const userCollection = getUserCollection(id);
  // Katalogdata från Supabase (brief 87). Egna samlingar slås upp via slug
  // (saknade hoppas över); kuraterade hämtar sitt urval i frågan.
  const userProducts = useProductsBySlugs(userCollection?.productIds ?? []);
  const collectionsQuery = useCollections();
  const retailers = useRetailers().data ?? [];
  const people = usePeople().data ?? [];
  const curated = id === ALL_SAVED_ID || userCollection ? undefined : collectionsQuery.data?.all.find((x) => x.id === id);
  const curatedQuery: ProductQuery | undefined = curated
    ? curated.filter.type === 'brand'
      ? { brand: curated.filter.value }
      : curated.filter.type === 'style'
        ? { style: curated.filter.value }
        : { slugs: curated.filter.ids }
    : undefined;
  const curatedProducts = useProducts(curatedQuery ?? {}, !!curatedQuery);
  // "Fortsätt där du var" på Hem visar senast öppnade egna samling (brief 43).
  const isUserCollection = !!userCollection;
  // Redigera innehåll (egna samlingar, från menyn i Sparat): ta bort produkter, Klar avslutar.
  const [editing, setEditing] = useState(edit === '1');
  const snackbar = useSnackbar();
  const anchoredMenu = useAnchoredMenu();
  const followToggle = useFollowToggle();
  const userCollectionMenu = useUserCollectionMenu();
  useEffect(() => {
    if (isUserCollection) markCollectionOpened(id);
  }, [id, isUserCollection, markCollectionOpened]);

  // "Sparade produkter" (id `saved`, ingen samling men samma vy), en egen samling eller en kuraterad.
  const collection = useMemo<CollectionView | undefined>(() => {
    if (id === ALL_SAVED_ID) {
      return {
        id,
        name: ALL_SAVED_NAME,
        products: savedProducts,
        byline: 'Privat samling av dig',
        bylineIcon: 'lock',
        followable: false,
        followers: 0,
        byBrand: false,
        emptyTitle: 'Inga sparade produkter än',
        emptyHint: 'Tryck på Spara på en produkt för att spara den här.',
      };
    }
    if (userCollection) {
      return {
        id,
        name: userCollection.name,
        products: userProducts.products,
        // Önskelista (brief 75): alltid privat, gåva i stället för lås.
        byline:
          userCollection.kind === 'wishlist'
            ? 'Önskelista av dig'
            : userCollection.visibility === 'public'
              ? 'Publik samling av dig'
              : 'Privat samling av dig',
        bylineIcon:
          userCollection.kind === 'wishlist' ? 'gift' : userCollection.visibility === 'public' ? undefined : 'lock',
        followable: false,
        followers: 0,
        byBrand: false,
        emptyTitle: userCollection.kind === 'wishlist' ? 'Önskelistan är tom' : 'Samlingen är tom',
        emptyHint:
          userCollection.kind === 'wishlist'
            ? 'Produkter du lägger här visas i den här önskelistan.'
            : 'Produkter du lägger här visas i den här samlingen.',
      };
    }
    const c = curated;
    if (!c) return undefined;
    // Kurator (brief 29, 37): Kroona, ett varumärke (→ Partnerdetalj) eller en person (→ profil).
    const curator = getCurator(c, { retailers, people });
    return {
      id,
      name: c.name,
      products: getCollectionProducts(c, curatedProducts.data?.products ?? []),
      logoUrl: c.logoUrl,
      imageUrl: c.imageUrl,
      // Kroona = tema, företag = kollektion, person = samling (brief 74).
      byline: curator.retailerId
        ? `Kollektion av ${curator.name}`
        : curator.personId
          ? `Samling av ${curator.name}`
          : 'Tema av Kroona',
      curatorHref: curator.retailerId
        ? { pathname: '/partner/[id]', id: curator.retailerId }
        : curator.personId
          ? { pathname: '/profile/[id]', id: curator.personId }
          : undefined,
      followable: true,
      followers: c.followers,
      byBrand: c.filter.type === 'brand',
      emptyTitle: 'Samlingen är tom',
      emptyHint: '',
    };
  }, [id, savedProducts, userCollection, userProducts.products, curated, curatedProducts.data, retailers, people]);
  const products = useMemo(() => collection?.products ?? [], [collection]);
  const allOffers = useProducts().data?.offers;
  // Företagets samlingar (kollektioner och varumärkets alla): Varumärke och Butik visas inte.
  const company = !!collection && (collection.byBrand || collection.curatorHref?.pathname === '/partner/[id]');
  const filters = useProductFilters(products, {
    screen: 'collection',
    hideBrandAndStore: company,
    // Sparade produkter och egna listor ligger i tilläggsordning.
    ownList: id === ALL_SAVED_ID || !!userCollection,
    // Erbjudandena från lib/db (hela katalogens, delad cache); filtren slår upp per produkt.
    offers: allOffers,
  });

  // Lägre cover (brief 65): `profileHero`, samma som företagsprofilen.
  const coverHeight = (width / profileHero.aspect) * profileHero.heightShare;
  // Toppen visar namnet när covern har passerat under toppbaren (som Produktdetalj).
  const barHeight = touchTarget + spacing.sm * 2;
  const threshold = coverHeight - insets.top - barHeight;
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const parallaxStyle = useParallaxHero(scrollY, coverHeight);
  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [threshold - spacing.xl, threshold], [0, 1], Extrapolation.CLAMP),
  }));

  // Innehållet under covern tonas in på slutet av övergången (som Produktdetalj).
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

  // Kuraterad samling: väntar på samlingarna. Fel: text och Försök igen.
  const waitingForCurated = id !== ALL_SAVED_ID && !userCollection && collectionsQuery.isLoading;
  if (waitingForCurated) {
    return (
      <View style={styles.container}>
        <ScreenPlaceholder />
        <View style={[styles.topChrome, { paddingTop: insets.top }]}>
          <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        </View>
      </View>
    );
  }
  if (!collection && collectionsQuery.isError) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <LoadError onRetry={() => collectionsQuery.refetch()} />
      </View>
    );
  }

  if (!collection) {
    return (
      <View style={[styles.container, styles.empty, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <Text style={styles.emptyText}>Samlingen finns inte.</Text>
      </View>
    );
  }

  // Produktlistan: hämtas den första gången visas platshållare, inte "tom".
  const productsLoading = curated ? curatedProducts.isLoading : !!userCollection && userProducts.isLoading;
  const productsError = curated ? curatedProducts.isError : !!userCollection && userProducts.isError && !userProducts.data;
  const followed = isFollowed(collection.id);
  const { curatorHref } = collection;

  // ⋯-meny uppe till höger (brief 74), förankrad vid knappen. Egen samling: samma
  // val och flöden som i Sparat (Redigera innehåll växlar läge här, Ta bort går
  // tillbaka). Andras samlingar: Följ/Sluta följa <namn> (med följ-snackbaren)
  // och Dela (platshållare). "Sparade produkter" har ingen meny (som i Sparat).
  const thumbUri = collection.imageUrl ?? products[0]?.imageUrl;
  const menuItems: ContextMenuItem[] = userCollection
    ? userCollectionMenu(userCollection, {
        thumbUri,
        onEditContent: () => setEditing(true),
        onDeleted: back,
      })
    : collection.followable
      ? [
          {
            label: followed ? `Sluta följa ${collection.name}` : `Följ ${collection.name}`,
            icon: 'user-add',
            onPress: () =>
              followToggle({ followed, name: collection.name, toggle: () => toggleFollowed(collection.id), thumbUri }),
          },
          { label: 'Dela', icon: 'share', onPress: () => snackbar.show({ icon: 'share', text: 'Delning kommer senare', thumbUri }) },
        ]
      : [];
  const openMenu = () => anchoredMenu.open({ anchor: topBarRightAnchor(width, insets.top), items: menuItems });

  return (
    <View style={styles.container}>
      {/* Transition.ScrollView samordnar scrollen med stängningsgesten:
          drag nedåt tar bara över när innehållet är överst. */}
      <Transition.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}
        onScroll={onScroll}
      >
        {/* Profil-hero (brief 65, 74; gemensam med företagsprofilen): covern är målet
            för zoomen från samlingskortet. Logotyp (om samlingen har en) eller
            titeln, raden "vad av vem" (tryckbar till kuratorn) och Följ. */}
        <ProfileHero
          boundary={{ id: b ?? collection.id, group: COLLECTION_BOUNDARY_GROUP }}
          width={width}
          height={coverHeight}
          parallaxStyle={parallaxStyle}
          cover={
            collection.imageUrl ? (
              <Image source={{ uri: collection.imageUrl }} style={{ width, height: coverHeight }} resizeMode="cover" />
            ) : (
              <CollectionMosaic
                images={products.slice(0, 4).map((p) => p.imageUrl)}
                style={{ width, height: coverHeight }}
              />
            )
          }
          title={collection.name}
          logo={logoFromUrl(collection.logoUrl)}
          subtitle={collection.byline}
          subtitleIcon={collection.bylineIcon}
          onSubtitlePress={
            curatorHref
              ? () => router.push({ pathname: curatorHref.pathname, params: { id: curatorHref.id } })
              : undefined
          }
          follow={
            collection.followable
              ? {
                  followed,
                  onPress: () => toggleFollowed(collection.id),
                  // Dummyantalet + 1 när användaren följer (brief 74).
                  count: collection.followers + (followed ? 1 : 0),
                }
              : undefined
          }
        />

        <Reanimated.View style={[styles.body, revealStyle]}>
          {editing && isUserCollection ? (
            <View style={styles.editList}>
              <View style={styles.editHeader}>
                <Text style={styles.editHint}>Ta bort produkter ur samlingen.</Text>
                <Button size="compact" onPress={() => setEditing(false)}>
                  Klar
                </Button>
              </View>
              {products.length === 0 ? (
                <Text style={styles.emptyHint}>Samlingen är tom.</Text>
              ) : (
                products.map((p) => (
                  <View key={p.id} style={styles.editRow}>
                    <Image source={{ uri: p.imageUrl }} style={styles.editThumb} />
                    <View style={styles.editText}>
                      <Text style={styles.editBrand} numberOfLines={1}>
                        {p.brand}
                      </Text>
                      <Text style={styles.editName} numberOfLines={1}>
                        {p.name}
                      </Text>
                    </View>
                    <IconButton
                      name="trash"
                      variant="bare"
                      accessibilityLabel={`Ta bort ${p.name} ur samlingen`}
                      onPress={() => {
                        removeProductFromCollection(collection.id, p.id);
                        snackbar.show({
                          icon: 'removed',
                          subject: p.name,
                          text: 'togs bort från',
                          object: collection.name,
                          thumbUri: p.imageUrl,
                          badge: 'remove',
                        });
                      }}
                    />
                  </View>
                ))
              )}
            </View>
          ) : null}

          {editing && isUserCollection ? null : productsLoading ? (
            <ProductGridPlaceholder />
          ) : productsError ? (
            <LoadError onRetry={() => (curated ? curatedProducts.refetch() : userProducts.refetch())} />
          ) : products.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>{collection.emptyTitle}</Text>
              {collection.emptyHint ? <Text style={styles.emptyHint}>{collection.emptyHint}</Text> : null}
            </View>
          ) : (
            <FilteredProducts filters={filters} />
          )}
        </Reanimated.View>
      </Transition.ScrollView>

      <EdgeFade
        // Bara blur, ingen mörk toning över bilden överst (samma blurlager och styrka).
        variant="clear"
        statusTint
        position="top"
        height={insets.top + barHeight + spacing.lg}
        blurHeight={insets.top + edgeBlur.topExtra}
      />
      <View style={[styles.topChrome, { paddingTop: insets.top }]} pointerEvents="box-none">
        <Reanimated.Text numberOfLines={1} style={[styles.topTitle, { top: insets.top }, titleStyle]}>
          {collection.name}
        </Reanimated.Text>
        <TopBar
          tone="photo"
          left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }}
          right={
            menuItems.length > 0
              ? [{ name: 'more-horizontal', accessibilityLabel: 'Fler val', onPress: openMenu }]
              : []
          }
        />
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
  // Temats bakgrund: hero-bilden glider in bakom innehållet (parallax).
  // Hero → filterraden (brief 79).
  body: {
    paddingTop: filterList.rowTop,
    gap: spacing.md,
    backgroundColor: t.colors.bg,
  },
  editList: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.sm,
  },
  editHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  editHint: {
    ...typography.label,
    color: t.colors.textSecondary,
    flexShrink: 1,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  editThumb: {
    width: listRow.compactThumb,
    height: listRow.compactThumb,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    backgroundColor: t.colors.placeholder,
  },
  editText: {
    flex: 1,
  },
  editBrand: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  editName: {
    ...typography.body,
    color: t.colors.textPrimary,
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxl,
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.body,
    color: t.colors.textPrimary,
    textAlign: 'center',
  },
  emptyHint: {
    ...typography.label,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
  topChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topTitle: {
    ...typography.body,
    fontFamily: typography.headline.fontFamily,
    position: 'absolute',
    left: spacing.screenMargin + touchTarget + spacing.sm,
    right: spacing.screenMargin + touchTarget + spacing.sm,
    height: touchTarget + spacing.sm * 2,
    lineHeight: touchTarget + spacing.sm * 2,
    textAlign: 'center',
    color: t.colors.textPrimary,
  },
}));
