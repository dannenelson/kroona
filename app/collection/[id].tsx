// Samlingsdetalj (brief 28, wireframes.md §2): innehållet i en kuraterad
// samling (data/collections.ts: Kroona-teman och varumärkens kollektioner).
// Nås från temakorten på Hem (CollectionRow), Samlingar-hyllan på
// Partnerdetalj och Sparat ("Sparade produkter" med id `saved` och egna samlingar,
// brief 32). Ligger i rotens stack som Produktdetalj, med samma hierarkirörelse: kortets bild zoomar till covern, drag nedåt överst och
// kantswipe stänger (collectionScreenOptions i components/product/productTransition.ts).
// Filter (brief 77): filterraden ersätter text-flikarna och kommer direkt under
// hero; antalet står i resultatraden (brief 78). Egna listor sorteras Senast
// sparad. Inget filter i redigeringsläget.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, Text, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ProductImage from '../../components/ProductImage';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useScreenAnimation } from 'react-native-screen-transitions';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing, touchTarget, edgeBlur, motion, profileHero, listRow, radius, filterList, useTheme } from '../../theme';
import { useListFilters, useProductFilters } from '../../hooks/useProductFilters';
import FilteredProducts from '../../components/FilteredProducts';
import { getCurator } from '../../lib/collections';
import { useCollections, usePeople, useProductsBySlugs, useRetailers } from '../../lib/db/hooks';
import { useProductList } from '../../lib/db/list';
import { EMPTY_FILTER_STATE } from '../../lib/productFilters';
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
import Pill from '../../components/Pill';
import IconButton from '../../components/IconButton';
import type { Product } from '../../types/product';
import type { IconName } from '../../components/Icon';
import {
  isFree,
  isShared,
  useOwnerProfileHandle,
  useSharedWishlists,
  useWishlistSharing,
  useWishlistState,
} from '../../lib/db/wishlists';
import ReservationState, { ReservationOverlay } from '../../components/wishlist/ReservationState';
import { firstName, useReservationActions } from '../../components/wishlist/ReserveStep';
import { useSharedWishlistMenu } from '../../hooks/useSharedWishlistMenu';
import { makeShareWishlistStep } from '../../components/wishlist/ShareWishlistStep';
import { useSheet } from '../../components/Sheet';
import { WISH_TEXT, formatWish, makeWishStep, wishActionLabel } from '../../components/wishlist/WishStep';
import type { CardExtras } from '../../components/ProductList';
import { useModerationMenu } from '../../components/moderation/useModerationMenu';
import { HIDDEN_TEXT } from '../../lib/moderationErrors';
import { openGuidelines } from '../../lib/guidelines';
import { useSession } from '../../lib/session';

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
  const { savedProductsInOrder: savedProducts, toggleSaved, isSaved } = useSavedProducts();
  const { getUserCollection, markCollectionOpened, markSharedOpened, removeProductFromCollection } = useUserCollections();
  const userCollection = getUserCollection(id);
  // Delad önskelista hos mottagaren (brief 137, §11d): listan ur Delat med mig.
  const sharedLists = useSharedWishlists();
  const sharedList = userCollection ? undefined : sharedLists.lists.find((l) => l.slug === id);
  // Katalogdata från Supabase (brief 87). Egna samlingar slås upp via slug
  // (saknade hoppas över); kuraterade hämtas sida för sida ur listmotorn (brief 95).
  // Egen lista: även produkter som inte längre säljs (brief 111).
  const userProducts = useProductsBySlugs(userCollection?.productIds ?? sharedList?.productIds ?? [], { includeUnavailable: true });
  const collectionsQuery = useCollections();
  const retailers = useRetailers().data ?? [];
  const people = usePeople().data ?? [];
  const curated =
    id === ALL_SAVED_ID || userCollection || sharedList ? undefined : collectionsQuery.data?.all.find((x) => x.id === id);
  const selection = useMemo(() => ({ collection: id }), [id]);
  // Covern (mosaik) och menyns bild: första sidan utan filter.
  const curatedFirstPage = useProductList(selection, EMPTY_FILTER_STATE, 'recommended', !!curated);
  // "Fortsätt där du var" på Hem visar senast öppnade egna samling (brief 43).
  const isUserCollection = !!userCollection;
  // Redigera innehåll (egna samlingar, från menyn i Sparat): ta bort produkter, Klar avslutar.
  const [editing, setEditing] = useState(edit === '1');
  const snackbar = useSnackbar();
  const anchoredMenu = useAnchoredMenu();
  const followToggle = useFollowToggle();
  const userCollectionMenu = useUserCollectionMenu();
  const sharedMenu = useSharedWishlistMenu();
  const sheet = useSheet();
  const moderationMenu = useModerationMenu();
  const { colors } = useTheme();
  const { userId } = useSession();
  // Egen önskelista (brief 137): delningsläget till heroraden. Aldrig något om reservationer.
  const sharing = useWishlistSharing().get(id);
  useEffect(() => {
    if (isUserCollection) markCollectionOpened(id);
  }, [id, isUserCollection, markCollectionOpened]);
  // En delad önskelista räknas som använd varje gång den öppnas (Fortsätt där du var).
  const sharedUuid = sharedList?.uuid;
  useEffect(() => {
    if (sharedUuid) markSharedOpened(sharedUuid);
  }, [sharedUuid, markSharedOpened]);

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
        // Delad (brief 137, §11a.3): "Önskelista av dig · delad med N", eller
        // "· delad" när listan har en länk men ingen mottagare än (siffran från 1).
        // Dold av Kroona (brief 145): raden ersätter bylinen och leder till riktlinjerna.
        byline: userCollection.hiddenByKroona
          ? HIDDEN_TEXT.line
          : userCollection.kind === 'wishlist'
            ? isShared(sharing)
              ? sharing?.memberCount
                ? `Önskelista av dig · delad med ${sharing.memberCount}`
                : 'Önskelista av dig · delad'
              : 'Önskelista av dig'
            : userCollection.visibility === 'public'
              ? 'Publik samling av dig'
              : 'Privat samling av dig',
        bylineIcon: userCollection.hiddenByKroona
          ? 'warning'
          : userCollection.kind === 'wishlist'
            ? 'gift'
            : userCollection.visibility === 'public'
              ? undefined
              : 'lock',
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
    if (sharedList) {
      return {
        id,
        name: sharedList.name,
        products: userProducts.products,
        byline: `Önskelista av ${sharedList.ownerName}`,
        bylineIcon: 'gift',
        followable: false,
        followers: 0,
        byBrand: false,
        emptyTitle: 'Önskelistan är tom',
        emptyHint: '',
      };
    }
    const c = curated;
    if (!c) return undefined;
    // Kurator (brief 29, 37): Kroona, ett varumärke (→ Partnerdetalj) eller en person (→ profil).
    const curator = getCurator(c, { retailers, people });
    return {
      id,
      name: c.name,
      // Kuraterade samlingar: listan hämtas av listmotorn (filters nedan).
      products: [],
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
        : curator.profileId
          ? { pathname: '/profile/[id]', id: curator.profileId }
          : undefined,
      followable: true,
      followers: c.followers,
      byBrand: c.filter.type === 'brand',
      emptyTitle: 'Samlingen är tom',
      emptyHint: '',
    };
  }, [id, savedProducts, userCollection, sharedList, userProducts.products, curated, retailers, people, sharing]);
  const products = useMemo(() => collection?.products ?? [], [collection]);
  // Erbjudandena till Sparade produkter (samma fråga som SavedProductsContext, delad cache).
  const savedOffers = useProductsBySlugs(id === ALL_SAVED_ID ? savedProducts.map((p) => p.id) : []).offers;
  // Företagets samlingar (kollektioner och varumärkets alla): Varumärke och Butik visas inte.
  const company = !!collection && (collection.byBrand || collection.curatorHref?.pathname === '/partner/[id]');
  // Egna listor filtreras i telefonen; kuraterade i listmotorn (brief 95).
  const ownFilters = useProductFilters(products, {
    screen: 'collection',
    hideBrandAndStore: company,
    // Sparade produkter, egna listor och delade önskelistor ligger i tilläggsordning.
    ownList: id === ALL_SAVED_ID || !!userCollection || !!sharedList,
    offers: id === ALL_SAVED_ID ? savedOffers : userProducts.offers,
  });
  const curatedFilters = useListFilters(selection, { screen: 'collection', hideBrandAndStore: company }, !!curated);
  // Delad önskelista (brief 137, §11d): läget per produkt (aldrig för ägaren:
  // sharedList finns bara för listor som delats med mig) och snabbvalet Ledig.
  const sharedState = useWishlistState(sharedList?.uuid);
  const [onlyFree, setOnlyFree] = useState(false);
  const unfilteredFilters = curated ? curatedFilters : ownFilters;
  const filters = useMemo(() => {
    if (!sharedList || !onlyFree) return unfilteredFilters;
    const items = unfilteredFilters.items.filter((i) => !i.unavailable && isFree(sharedState.states.get(i.id)));
    return { ...unfilteredFilters, items, total: items.length };
  }, [unfilteredFilters, sharedList, onlyFree, sharedState.states]);
  const freePill = sharedList
    ? [{ key: 'free', label: 'Ledig', selected: onlyFree, onPress: () => setOnlyFree((v) => !v) }]
    : undefined;
  const ownerProfile = useOwnerProfileHandle(sharedList?.ownerId);
  const reservation = useReservationActions(sharedList);
  const refetchShared = sharedLists.refetch;
  const refetchState = sharedState.refetch;
  // Läses om när skärmen får fokus och med pull-to-refresh (ingen realtid).
  useFocusEffect(
    useCallback(() => {
      if (!sharedList) return;
      void refetchShared();
      void refetchState();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sharedList?.uuid]),
  );
  const [pulling, setPulling] = useState(false);
  const onPull = async () => {
    setPulling(true);
    await Promise.all([refetchShared(), refetchState()]).catch(() => {});
    setPulling(false);
  };
  // Raden om vem som ser reservationer: en gång per lista (lagras lokalt).
  const [showNote, setShowNote] = useState(false);
  useEffect(() => {
    if (!sharedList) return;
    const key = `@kroona/sharedNoteSeen/${sharedList.uuid}`;
    AsyncStorage.getItem(key)
      .then((seen) => {
        if (seen) return;
        setShowNote(true);
        void AsyncStorage.setItem(key, '1');
      })
      .catch(() => {});
  }, [sharedList?.uuid]);
  // Egen lista (brief 111): "Ta bort ur listan" på ett kort som inte längre säljs.
  // I Sparade produkter samma som att avmarkera bokmärket.
  const removeItem = (productId: string) => {
    if (!collection) return;
    const p = products.find((x) => x.id === productId);
    if (id === ALL_SAVED_ID) {
      if (isSaved(productId)) toggleSaved(productId);
    } else {
      removeProductFromCollection(collection.id, productId);
    }
    snackbar.show({
      icon: 'removed',
      subject: p?.name ?? '',
      text: 'togs bort från',
      object: collection.name,
      thumbUri: p?.imageUrl,
      badge: 'remove',
    });
  };
  // Egen önskelista (brief 137, §11b): önskemålen under priset, "Välj storlek"
  // när produkten har flera storlekar och ingen är vald, och Önskemål i menyn.
  const ownWishlist = userCollection?.kind === 'wishlist' ? userCollection : undefined;
  const ownCardExtras = useMemo<CardExtras | undefined>(() => {
    if (!ownWishlist) return undefined;
    const openWish = (productId: string) => {
      const p = products.find((x) => x.id === productId);
      sheet.open(makeWishStep(ownWishlist, productId, p?.name ?? ''));
    };
    return {
      wish: (item) => {
        const w = ownWishlist.wishes?.[item.id];
        const p = products.find((x) => x.id === item.id);
        const text = formatWish(w);
        // Säljs den inte längre: bara detaljerna, inget att trycka på.
        if (item.unavailable) return { text };
        // En rad (2026-12-21): Välj storlek (flera storlekar, ingen vald),
        // annars Lägg till detaljer utan detaljer; detaljerna själva går att trycka på.
        const needsSize = !w?.variantId && (p?.sizes?.length ?? 0) > 1;
        return {
          text,
          action: needsSize ? WISH_TEXT.chooseSize : text ? undefined : WISH_TEXT.add,
          onPress: () => openWish(item.id),
        };
      },
      menuItems: (item) => [{ label: wishActionLabel(ownWishlist.wishes?.[item.id]), icon: 'gift', onPress: () => openWish(item.id) }],
      // Produktdetalj visar ägarens ram med detaljerna (OwnWishlistProductRow).
      wishlist: ownWishlist.id,
    };
  }, [ownWishlist, products, sheet]);
  // Delad önskelista (brief 137, §11b.2, §11d.3): ägarens önskemål under
  // priset, knapparna under dem och läget på bilden (ReservationOverlay).
  const sharedCardExtras = useMemo<CardExtras | undefined>(() => {
    if (!sharedList) return undefined;
    const states = sharedState.states;
    return {
      wish: (item) => ({ text: formatWish(sharedList.wishes[item.id]) }),
      footer: (item) => {
        const state = states.get(item.id);
        return (
          <ReservationState
            state={state}
            unavailable={item.unavailable}
            onReserve={() => state && reservation.openReserve(item.id, item.name, state, item.imageUrl)}
            onUndo={() => void reservation.undo(item.id)}
            onImage
          />
        );
      },
      // Läget på bilden (ersätter nedtoningen); kortet går fortfarande att trycka på.
      imageOverlay: (item) => <ReservationOverlay state={states.get(item.id)} unavailable={item.unavailable} />,
      wishlist: sharedList.slug,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedList, sharedState.states]);
  const coverImages = curated
    ? (curatedFirstPage.items ?? []).slice(0, 4).map((p) => p.imageUrl)
    : products.slice(0, 4).map((p) => p.thumbUrl ?? p.imageUrl);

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
  const waitingForCurated =
    id !== ALL_SAVED_ID && !userCollection && !sharedList && (collectionsQuery.isLoading || sharedLists.isLoading);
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

  // Egen lista: hämtas den första gången visas platshållare, inte "tom" (kuraterade: listan själv).
  const ownOrShared = !!userCollection || !!sharedList;
  const productsLoading = !curated && ownOrShared && userProducts.isLoading;
  const productsError = !curated && ownOrShared && userProducts.isError && !userProducts.data;
  const isEmpty = curated ? filters.baseTotal === 0 : products.length === 0;
  const followed = isFollowed(collection.id);
  const { curatorHref } = collection;

  // ⋯-meny uppe till höger (brief 74), förankrad vid knappen. Egen samling: samma
  // val och flöden som i Sparat (Redigera innehåll växlar läge här, Ta bort går
  // tillbaka). Andras samlingar: Följ/Sluta följa <namn> (med följ-snackbaren)
  // och Dela (platshållare). "Sparade produkter" har ingen meny (som i Sparat).
  const thumbUri = collection.imageUrl ?? coverImages[0];
  const menuItems: ContextMenuItem[] = sharedList
    ? sharedMenu(sharedList, { onLeft: back })
    : userCollection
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
          // Andras samlingar (brief 145): Rapportera. Aldrig Kroonas, företagens eller egna.
          ...(curated?.dbId && curated.ownerUserId && curated.ownerUserId !== userId
            ? [moderationMenu.report({ type: 'collection', id: curated.dbId })]
            : []),
        ]
      : [];
  const openMenu = () => anchoredMenu.open({ anchor: topBarRightAnchor(width, insets.top), items: menuItems });

  return (
    <View style={styles.container}>
      {/* Listan är skärmens skrollvy (brief 95) och samordnar scrollen med
          stängningsgesten: drag nedåt tar bara över när innehållet är överst. */}
      <FilteredProducts
        filters={filters}
        transitionAware
        onScroll={onScroll}
        onRemoveItem={curated || sharedList ? undefined : removeItem}
        cardExtras={ownCardExtras ?? sharedCardExtras}
        leadingPills={freePill}
        refreshControl={
          sharedList ? <RefreshControl refreshing={pulling} onRefresh={() => void onPull()} progressViewOffset={insets.top} /> : undefined
        }
        contentBottom={insets.bottom + spacing.xxxl}
        headerGap={0}
        replaceList={
          editing && isUserCollection ? (
            <View />
          ) : productsLoading ? (
            <ProductGridPlaceholder />
          ) : productsError ? (
            <LoadError onRetry={() => userProducts.refetch()} />
          ) : isEmpty ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>{collection.emptyTitle}</Text>
              {collection.emptyHint ? <Text style={styles.emptyHint}>{collection.emptyHint}</Text> : null}
            </View>
          ) : undefined
        }
        header={
      <>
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
              <ProductImage uri={collection.imageUrl} style={{ width, height: coverHeight }} />
            ) : (
              <CollectionMosaic
                images={coverImages}
                style={{ width, height: coverHeight }}
              />
            )
          }
          title={collection.name}
          logo={logoFromUrl(collection.logoUrl)}
          subtitle={collection.byline}
          subtitleIcon={collection.bylineIcon}
          onSubtitlePress={
            userCollection?.hiddenByKroona
              ? () => openGuidelines(colors)
              : curatorHref
              ? () => router.push({ pathname: curatorHref.pathname, params: { id: curatorHref.id } })
              : sharedList && ownerProfile
                ? () => router.push({ pathname: '/profile/[id]', params: { id: ownerProfile } })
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
          // Hitta fler (brief 127): egna samlingar och önskelistor med innehåll.
          // Dela för egna önskelistor ligger i toppraden (rättelse efter brief 137).
          action={
            userCollection && products.length > 0 ? (
              <View style={styles.heroActions}>
                {products.length > 0 ? (
                  <Pill
                    variant="glass"
                    tone="photo"
                    size="filter"
                    icon="find"
                    accessibilityLabel={`Hitta fler produkter som ${collection.name}`}
                    onPress={() => router.push({ pathname: '/more-like/[id]', params: { id: collection.id } })}
                  >
                    Hitta fler
                  </Pill>
                ) : null}
              </View>
            ) : undefined
          }
        />

        <Reanimated.View style={[styles.body, revealStyle]}>
          {sharedList && showNote ? (
            <Text style={styles.sharedNote}>
              {`Det du reserverar syns för andra som listan är delad med, men inte för ${firstName(sharedList.ownerName)}.`}
            </Text>
          ) : null}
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
                    <ProductImage uri={p.thumbUrl ?? p.imageUrl} style={styles.editThumb} />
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

        </Reanimated.View>
      </>
        }
      />

      <EdgeFade
        // Bara blur, ingen mörk toning över bilden överst (samma blurlager och styrka).
        variant="clear"
        statusTint
        position="top"
        height={insets.top + barHeight + spacing.lg}
        blurHeight={insets.top + edgeBlur.topExtra}
      />
      <View style={[styles.topChrome, { paddingTop: insets.top }]} pointerEvents="box-none">
        <Reanimated.Text
          numberOfLines={1}
          style={[styles.topTitle, ownWishlist && styles.topTitleWide, { top: insets.top }, titleStyle]}
        >
          {collection.name}
        </Reanimated.Text>
        <TopBar
          tone="photo"
          left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }}
          // Dela (§11a): egen önskelista, rund knapp till vänster om ⋯.
          rightExtra={
            ownWishlist
              ? { name: 'share', accessibilityLabel: `Dela ${collection.name}`, onPress: () => sheet.open(makeShareWishlistStep(ownWishlist)) }
              : undefined
          }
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
  sharedNote: {
    ...typography.label,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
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
  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
  // Två runda knappar till höger (Dela och ⋯): lika stor marginal på båda sidor, så att titeln står i mitten.
  topTitleWide: {
    left: spacing.screenMargin + (touchTarget + spacing.sm) * 2,
    right: spacing.screenMargin + (touchTarget + spacing.sm) * 2,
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
