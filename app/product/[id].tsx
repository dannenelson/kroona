// Produktdetalj (brief 13): navet för Jämför och Köp. Nås från alla
// produktkort (ProductCard öppnar hit som standard). Ligger i rotens stack
// ovanför flikarna, så tab-baren syns inte och tillbaka går till skärmen man
// kom från. Öppning och stängning (zoom från kortet, drag nedåt, kantswipe)
// ägs av react-native-screen-transitions, se components/product/productTransition.ts. Delar som bara används här (erbjudanderad, faktarad, Spara-knapp)
// bor i components/product/ tills de behövs på fler ställen.
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { Image as ExpoImage } from 'expo-image';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useGestureDebug } from '../../utils/devGestureDebug'; // TEMP-DEBUG-GEST
import Transition, { useScreenAnimation } from 'react-native-screen-transitions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PRODUCT_BOUNDARY_GROUP } from '../../components/product/productTransition';
import HeroPager from '../../components/product/HeroPager';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, typography, fonts, spacing, radius, touchTarget, edgeBlur, motion } from '../../theme';
import { UNAVAILABLE_TEXT } from '../../components/ProductCardText';
import {
  getLowestPrice,
  getProductImages,
  getNewOffers,
  getRetailer,
  getUsedOffersByService,
} from '../../lib/catalog';
import { getBrandPage } from '../../lib/brandPages';
import { useBrands } from '../../lib/db/brands';
import { formatPrice, formatScore } from '../../utils/format';
import { haptic } from '../../utils/haptic';
import { useSnackbar } from '../../components/Snackbar';
import TopBar, { topBarRightAnchor } from '../../components/TopBar';
import EdgeFade from '../../components/EdgeFade';
import SectionTitle from '../../components/SectionTitle';
import ProductCard from '../../components/ProductCard';
import NameWithSave from '../../components/product/NameWithSave';
import { FactList, indexFact, type Fact } from '../../components/product/FactList';
import { useOpenIndexSheet } from '../../components/SustainabilityIndexSheet';
import { useAnchoredMenu } from '../../components/AnchoredMenu';
import type { ContextMenuItem } from '../../components/ProductContextMenu';
import { useSaveActions } from '../../components/saved/SaveSheet';
import { useBrandFollowItem } from '../../hooks/useBrandFollowItem';
import OfferCard, { type OfferDetail, type OfferNote, type OfferSignal } from '../../components/product/OfferCard';
import { offerTotal, shippingLabel, sortOfferGroups, sortOffers } from '../../lib/offerShipping';
import { useIncludeShipping } from '../../hooks/useIncludeShipping';
import Toggle from '../../components/Toggle';
import Icon from '../../components/Icon';
import { LoadError, ScreenPlaceholder } from '../../components/LoadState';
import { useCollections, useProduct, useProducts, useRetailers } from '../../lib/db/hooks';
import ColorSiblings from '../../components/product/ColorSiblings';
import { colorSiblings } from '../../lib/colorSiblings';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useFollowToggle } from '../../hooks/useFollowToggle';
import { getRetailerFollowKey } from '../../lib/collections';
import { conditionGradeChipLabel } from '../../lib/conditionGrade';
import { useProductList } from '../../lib/db/list';
import { EMPTY_FILTER_STATE } from '../../lib/productFilters';
import { isFromPrice } from '../../lib/cardProduct';
import { similarSelection } from '../../lib/similar';
import { clickOffer } from '../../lib/db/clicks';
import WishlistProductRow, { OwnWishlistProductRow } from '../../components/wishlist/WishlistProductRow';
import { useUserCollections } from '../../context/UserCollectionsContext';
import type { Offer, Retailer } from '../../types/catalog';

// Lokala layoutmått: hero 4:5 (referensen 390 × 500), liknande-kort 140 × 176.
const HERO_ASPECT = 4 / 5;
const SIMILAR_WIDTH = 140;
const SIMILAR_IMAGE_HEIGHT = 176;

/** " (128 omdömen)" / " (1 omdöme)", tomt utan antal. */
const reviewsLabel = (n: number) => `(${n} ${n === 1 ? 'omdöme' : 'omdömen'})`;

const STOCK_LABEL: Record<NonNullable<Offer['stock']>, string> = {
  in_stock: 'I lager',
  few_left: 'Få kvar',
  out_of_stock: 'Slut',
};

/**
 * Lagret i den ihopfällda erbjudanderaden (brief 114): bara när det betyder
 * något och källan anger det. "Slut i lager" och "Få kvar" (källans low eller ett
 * antal på högst FEW_LEFT_MAX); I lager och okänt lager: inget.
 */
const COLLAPSED_STOCK: Partial<Record<NonNullable<Offer['stock']>, string>> = {
  few_left: 'Få kvar',
  out_of_stock: 'Slut i lager',
};

export default function ProductScreen() {
  // `b` = boundary-id för det kort man öppnade från (zoomen går från/till det).
  // `wishlist` = slug för den delade önskelista man kom från (brief 137): läget visas ovanför Köp hos.
  const { id, b, wishlist } = useLocalSearchParams<{ id: string; b?: string; wishlist?: string }>();
  // Egen önskelista (2026-12-21): ägarens ram med detaljerna, aldrig reservationer.
  const ownWishlist = useUserCollections().getUserCollection(wishlist ?? '')?.kind === 'wishlist';
  const router = useRouter();
  // "Så räknar vi" (brief 70): tryck på indexraden.
  const openIndexSheet = useOpenIndexSheet();
  const anchoredMenu = useAnchoredMenu();
  // Mer-menyn (brief 71): samma val som kortets kontextmeny utom Spara.
  const save = useSaveActions(id ?? '');
  const scrollRef = useRef<any>(null);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  // Ett klick i taget mot go (brief 103).
  const clicking = useRef(false);

  // Katalogdata från Supabase (brief 87): produkten med erbjudanden, liknande
  // produkter i samma kategori (listmotorn, brief 95) och återförsäljarnas namn.
  const productQuery = useProduct(id);
  const product = productQuery.data?.products[0];
  const offers = productQuery.data?.offers;
  // Säljs inte längre (brief 111): ingen butik har ett aktivt erbjudande. Sidan
  // öppnas som vanligt (bild, märke, namn, hållbarhet, fakta, Liknande).
  const unavailable = !!product?.unavailable;
  // Samma urval som listvyn "Liknande <namn>" (brief 131).
  const similar = useMemo(() => (product ? similarSelection(product) : {}), [product]);
  // Väntar på den riktiga produkten (förhandsdata ur ett kort saknar kategori).
  const similarQuery = useProductList(similar, EMPTY_FILTER_STATE, 'recommended', !!product && !productQuery.data?.partial);
  const retailersQuery = useRetailers();
  const retailers = retailersQuery.data;
  // Alla varumärken har en sida (brief 112), även de utan ägare.
  const brands = useBrands().data;
  // Erbjudanderaden (brief 113): följ butiken och dess sida.
  const collections = useCollections().data?.collections;
  const { isFollowed, toggleFollowed } = useFollowedCollections();
  const followToggle = useFollowToggle();
  const followItem = useBrandFollowItem(product?.brand ?? '');
  const heroHeight = width / HERO_ASPECT;
  // Toppen byter till nedscrollat läge när hero har passerat under toppbaren.
  const barHeight = touchTarget + spacing.sm * 2;
  const threshold = heroHeight - insets.top - barHeight;
  // Scroll-positionen på UI-tråden (Reanimated): toppen och stängningsgesten läser den.
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      [threshold - spacing.xl, threshold],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));

  // Informationen under heron tonas in på slutet av övergången, när bilden
  // landat (följer övergångens egen progress, även baklänges vid stängning).
  // Minska rörelse: tonas in direkt, utan att vänta på zoomen.
  const reduceMotion = useReduceMotion();

  // "Finns i N färger" (brief 114): modellens produkter som säljs. Byte av färg
  // ersätter produkten på samma skärm (setParams: tillbaka går dit man kom
  // ifrån), utan zoom. Korstoning (brief 115): en ögonblicksbild av den gamla
  // produkten läggs över, den nya ritas under och bilden tonas ut, så att de
  // blandas utan att passera bakgrunden (Minska rörelse: direkt byte).
  // Syskonen ligger redan i cachen, så den nya produkten visas direkt.
  const siblingsQuery = useProducts({ model: product?.modelId }, !!product?.modelId);
  // Fast ordning (brief 117): modellens ordning efter slug, samma oavsett vilken
  // färg som visas; den aktuella markeras där den står (även om den inte säljs).
  const siblings = useMemo(() => colorSiblings(siblingsQuery.data?.products ?? [], product), [product, siblingsQuery.data]);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  const [crossfade, setCrossfade] = useState<{ uri: string; to: string } | null>(null);
  const crossfadeOpacity = useSharedValue(0);
  const crossfadeStyle = useAnimatedStyle(() => ({ opacity: crossfadeOpacity.value }));
  // Efter ett färgbyte ritas heron utan intoning (brief 117).
  const [swapped, setSwapped] = useState(false);
  const swapTo = (siblingId: string) => {
    setSwapped(true);
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });
    router.setParams({ id: siblingId, b: undefined });
  };
  const showSibling = (siblingId: string) => {
    haptic.selection();
    if (reduceMotion || crossfade) {
      swapTo(siblingId);
      return;
    }
    // Inget vitt blink (brief 117): den nya produktens stora bild förladdas
    // innan bytet, så att heron ritas direkt ur cachen under korstoningen.
    // Tar det längre än `motion.swapPrefetchMs` byts den ändå.
    const hero = siblings.find((p) => p.id === siblingId)?.imageUrl;
    const prefetch = hero ? ExpoImage.prefetch(hero, 'memory-disk').catch(() => false) : Promise.resolve(true);
    Promise.race([prefetch, new Promise((done) => setTimeout(done, motion.swapPrefetchMs))])
      .then(() => captureRef(contentRef, { format: 'jpg', quality: 0.9, result: 'tmpfile' }))
      .then((uri) => setCrossfade({ uri, to: siblingId }))
      // Ingen bild: direkt byte.
      .catch(() => swapTo(siblingId));
  };
  // Bilden ligger över när den har laddats: byt produkt under den och tona ut.
  const onCrossfadeLoad = () => {
    if (!crossfade) return;
    crossfadeOpacity.value = 1;
    swapTo(crossfade.to);
    crossfadeOpacity.value = withTiming(0, { duration: motion.duration.base, easing: Easing.bezier(...motion.easing) }, (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(endCrossfade);
    });
  };
  const endCrossfade = () => {
    if (crossfade) releaseCapture(crossfade.uri);
    setCrossfade(null);
  };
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

  // TEMP-DEBUG-GEST: visar för senaste draget scrollY vid start och om
  // stängningsgesten tog över eller avvisades (och trolig orsak).
  const gestureDebug = useGestureDebug();
  const [gestureNote, setGestureNote] = useState('');
  const dragStart = useRef({ y: 0, momentum: false, taken: false });
  const momentumRef = useRef(false);
  const markTaken = () => {
    if (dragStart.current.taken) return;
    dragStart.current.taken = true;
    setGestureNote(`start y=${dragStart.current.y.toFixed(1)}  → TOGS ÖVER av stängningsgesten`);
  };
  useAnimatedReaction(
    () => screenAnimation.value.current.gesture.dragging,
    (dragging, prev) => {
      if (gestureDebug && dragging === 1 && prev !== 1) scheduleOnRN(markTaken);
    },
  );
  const onDebugBeginDrag = (e: { nativeEvent: { contentOffset: { y: number } } }) => {
    if (!gestureDebug) return;
    dragStart.current = { y: e.nativeEvent.contentOffset.y, momentum: momentumRef.current, taken: false };
  };
  const onDebugEndDrag = () => {
    if (!gestureDebug || dragStart.current.taken) return;
    const { y, momentum } = dragStart.current;
    const reason =
      y > 1
        ? `scroll ej överst (y > 1 px)`
        : momentum
          ? 'momentum pågick vid start'
          : `sidled större än nedåt (|dx| > |dy|) efter ${motion.dismissActivationDistance} px, eller start på Liknande-raden/knapp`;
    setGestureNote(`start y=${y.toFixed(1)}  → AVVISAD: ${reason}`);
  };

  // Högst åtta, flest gemensamma drag (stil, typ) först (som getSimilarProducts).
  const similarProducts = similarQuery.items;
  const data = useMemo(() => {
    if (!product || !offers || !retailers) return null;
    const lowest = getLowestPrice(product.id, undefined, offers);
    const lowestUsed = getLowestPrice(product.id, 'used', offers);
    const lowestNew = getLowestPrice(product.id, 'new', offers);
    return {
      lowest,
      // "Från" bara när erbjudandena har olika priser (brief 131).
      lowestIsFrom: lowest !== undefined && isFromPrice(lowest, offers.filter((o) => o.productId === product.id)),
      lowestIsUsed:
        lowestUsed !== undefined && (lowestNew === undefined || lowestUsed < lowestNew),
      used: getUsedOffersByService(product.id, offers, retailers),
      fresh: getNewOffers(product.id, 'price', offers),
      similar: (similarProducts ?? []).slice(0, 8),
    };
  }, [product, offers, retailers, similarProducts]);

  const back = () => router.back();
  const heroBoundaryId = b ?? id;
  // Valt bildindex delas via lib/lightboxStore (sätts av HeroPager vid tryck).
  // Index skickas som route-param (lightboxens första bild) och som shared value (HeroPager).
  const openLightbox = (index: number) =>
    router.push({
      pathname: '/lightbox/[id]',
      params: { id, index: String(index) },
    });
  const onOffer = (offer: Offer) => {
    const name = getRetailer(offer.retailerId, retailers ?? [])?.name ?? 'återförsäljaren';
    haptic.light();
    // Inlästa erbjudanden går via Edge Function go (brief 103): klicket loggas
    // server-side och svaret är butikens länk med click_id. Ingen spinner (svaret
    // kommer normalt inom ett par hundra ms); ett andra tryck under tiden ignoreras.
    // Vid fel öppnas inte erbjudandets egen länk, då försvinner spårningen.
    if (offer.external && offer.offerId) {
      if (clicking.current) return;
      clicking.current = true;
      clickOffer(offer.offerId, 'product_detail')
        // I appen (brief 113): SFSafariViewController på iOS, Custom Tabs på Android.
        .then((url) =>
          WebBrowser.openBrowserAsync(url, { toolbarColor: colors.bg, controlsColor: colors.textPrimary }),
        )
        .catch(() => snackbar.show({ icon: 'error', text: 'Det gick inte att öppna butiken. Försök igen.' }))
        .finally(() => {
          clicking.current = false;
        });
      return;
    }
    // Seedens dummyerbjudanden: ingen utlänk, bara en bekräftelse.
    snackbar.show({ icon: 'external', text: `Du skulle nu gå till ${name}` });
  };

  // Butikskortet (brief 117, kompakt enligt brief 119, canvasen "Kroona –
  // butiksraden på Produktdetalj"). Under logotypen butiksbetyg (DUMMYDATA) och
  // hållbarhetsindex; under priset en rad: lager · begagnat · skick · auktion ·
  // frakt (lagret behålls, resten kortas, brief 116 och 119).
  // Utfällt en lista med ikon och text, bara det som har data: leverans, lager,
  // butiksbetyg och hållbarhet; sist "<Butik> i Kroona ›". Retur, betalsätt och
  // pristrend saknar data i dag och visas inte.
  // "Inkl. frakt" (brief 115): priset med känd frakt; okänd frakt visar varans
  // pris med "+ frakt" och sorteras efter de kända.
  const [includeShipping, setIncludeShipping] = useIncludeShipping();
  const offerCardProps = (offer: Offer, retailer: Retailer | undefined) => {
    const service = retailer?.retailerType === 'secondhand';
    const total = offerTotal(offer, includeShipping);
    const stockNote = offer.stock ? COLLAPSED_STOCK[offer.stock] : undefined;
    const shippingNote = total.known ? shippingLabel(offer) : '+ frakt';

    const signals: OfferSignal[] = [];
    if (retailer?.rating !== undefined) signals.push({ key: 'rating', icon: 'star', text: formatScore(retailer.rating) });
    if (retailer) {
      signals.push({ key: 'index', icon: 'leaf', text: retailer.sustainabilityIndex !== undefined ? formatScore(retailer.sustainabilityIndex) : 'Ej redovisat' });
    }
    const notes: OfferNote[] = [];
    if (offer.condition === 'used') {
      notes.push({ key: 'used', text: 'Begagnat' });
      const grade = offer.conditionGrade && offer.conditionGrade !== 'F' ? conditionGradeChipLabel(offer.conditionGrade) : undefined;
      const condition = grade ?? offer.conditionNote;
      if (condition) notes.push({ key: 'condition', text: condition });
      if (offer.pricing === 'auction') notes.push({ key: 'auction', text: 'Auktion' });
    }
    if (shippingNote) notes.push({ key: 'shipping', text: shippingNote });

    const details: OfferDetail[] = [];
    if (offer.shipping) details.push({ key: 'shipping', icon: 'truck', text: offer.shipping });
    if (offer.stock) details.push({ key: 'stock', icon: 'package', text: STOCK_LABEL[offer.stock] });
    const name = retailer?.name ?? '';
    const price = total.price;
    if (!retailer) return { retailerId: undefined, name, signals, price, stockNote, notes, details, menuItems: [] };
    if (retailer.rating !== undefined) {
      const reviews = retailer.reviewCount !== undefined ? ` (${formatPrice(retailer.reviewCount)} omdömen)` : '';
      details.push({ key: 'rating', icon: 'star', text: `Butiksbetyg ${formatScore(retailer.rating)} av 5${reviews}` });
    }
    details.push(
      retailer.sustainabilityIndex !== undefined
        ? {
            key: 'sustainability',
            icon: 'leaf',
            text: `Hållbarhetsindex ${formatScore(retailer.sustainabilityIndex)} av 5`,
            onPress: () => openIndexSheet(retailer.sustainabilityIndex!, retailer.id),
            hint: 'Visar hur indexet räknas',
          }
        : {
            key: 'sustainability',
            icon: 'leaf',
            text: `Hållbarhet ej redovisat. ${service ? 'Tjänsten' : 'Butiken'} har inte redovisat sin hållbarhet hos Kroona än.`,
          },
    );
    const pageLabel = service ? 'Visa tjänstens sida' : 'Visa butikens sida';
    const openPage = () => router.push({ pathname: '/partner/[id]', params: { id: retailer.id } });
    const menuItems: ContextMenuItem[] = [];
    if (retailers && collections) {
      const key = getRetailerFollowKey(retailer.id, retailers, collections);
      const followed = isFollowed(key);
      menuItems.push({
        label: followed ? `Sluta följa ${retailer.name}` : `Följ ${retailer.name}`,
        icon: followed ? 'company-check' : 'company-add',
        onPress: () => followToggle({ followed, company: true, name: retailer.name, toggle: () => toggleFollowed(key) }),
      });
    }
    menuItems.push({ label: pageLabel, icon: 'chevron-right', navigation: true, onPress: openPage });
    return { retailerId: retailer.id, name, signals, price, stockNote, notes, details, onOpenPage: openPage, menuItems };
  };

  // Ordningen visas öppet (brief 115): ingen kan betala för att hamna överst.
  // En rad ovanför den första erbjudandelistan; "Inkl. frakt" som växel med etiketten till vänster.
  const sortRow = (
    <View style={styles.sortRow}>
      <Text style={styles.sortText}>{includeShipping ? 'Sorterat på lägsta pris inkl. frakt' : 'Sorterat på lägsta pris'}</Text>
      <View style={styles.sortToggle}>
        <Text style={styles.sortLabel}>Inkl. frakt</Text>
        <Toggle value={includeShipping} onValueChange={setIncludeShipping} accessibilityLabel="Inkl. frakt" />
      </View>
    </View>
  );

  // Laddar (ingen produkt i cachen än): lugn platshållare. Fel: text och Försök igen.
  if (!product && (productQuery.isLoading || retailersQuery.isLoading)) {
    return (
      <View style={styles.container}>
        <ScreenPlaceholder />
        <View style={[styles.loadingTop, { paddingTop: insets.top }]}>
          <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        </View>
      </View>
    );
  }
  if ((productQuery.isError && !product) || (retailersQuery.isError && !retailers)) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <LoadError
          onRetry={() => {
            productQuery.refetch();
            retailersQuery.refetch();
          }}
        />
      </View>
    );
  }

  if (!product || !data) {
    return (
      <View style={[styles.container, styles.empty, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <Text style={styles.emptyText}>Produkten finns inte.</Text>
      </View>
    );
  }

  // Märket öppnar varumärkets sida: ägarens profil, annars varumärkets egen (brief 112).
  const brandProfile = getBrandPage(product.brand, retailers ?? [], brands ?? []);

  // Listvyn "Liknande <namn>" (brief 131): Visa fler vid sektionen och Visa liknande i menyn.
  const openSimilar = () => router.push({ pathname: '/similar/[id]', params: { id: product.id } });

  // Mer-menyn förankrad vid knappen (brief 70–71). Knappens läge i toppbaren
  // (TopBar: skärmmarginal, spacing.sm över, 44 × 44).
  const openMoreMenu = () => {
    const items: ContextMenuItem[] = [
      { label: 'Spara i …', icon: 'folder-add', onPress: save.openSheet },
      // Följ <märke> bara när märket har en profil (brief 71–72).
      ...(followItem ? [followItem] : []),
      // Dela är en platshållare i Fas 0 (samma som övriga menyer).
      { label: 'Dela', icon: 'share', onPress: () => snackbar.show({ icon: 'share', text: 'Delning kommer senare' }) },
      ...(data.similar.length > 0
        ? [
            {
              label: 'Visa liknande',
              icon: 'images',
              onPress: openSimilar,
            } satisfies ContextMenuItem,
          ]
        : []),
    ];
    anchoredMenu.open({ anchor: topBarRightAnchor(width, insets.top), items });
  };

  const facts: Fact[] = [
    // "Ej redovisat" om index saknas (brief 70–71), då ingen "Så räknar vi".
    indexFact(
      product.sustainabilityScore,
      'Produkten saknar redovisning av hållbarhet.',
      product.sustainabilityScore !== undefined
        ? () => openIndexSheet(product.sustainabilityScore!, product.id)
        : undefined,
    ),
    ...(product.facts?.material ? [{ label: 'Material', value: product.facts.material }] : []),
    ...(product.facts?.madeIn ? [{ label: 'Tillverkad i', value: product.facts.madeIn }] : []),
    ...(product.facts?.certification
      ? [{ label: 'Certifiering', value: product.facts.certification }]
      : []),
  ];

  // Titeln tonar in när hero passerat under toppbaren. Toppkanten och
  // statusfältet följer temat hela vägen (brief 15), inget byte vid scroll.
  return (
    <View style={styles.container}>
      {/* Transition.ScrollView samordnar scrollen med stängningsgesten:
          drag nedåt tar bara över när innehållet är överst. Studsar som vanligt. */}
      {/* Ögonblicksbilden för korstoningen vid byte av färg tas av den här ytan (brief 115). */}
      <View ref={contentRef} collapsable={false} style={styles.content}>
      <Transition.ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        // Exakt 0 överst (ingen automatisk inset).
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}
        onScroll={onScroll}
        onScrollBeginDrag={onDebugBeginDrag /* TEMP-DEBUG-GEST */}
        onScrollEndDrag={onDebugEndDrag /* TEMP-DEBUG-GEST */}
        onMomentumScrollBegin={() => (momentumRef.current = true) /* TEMP-DEBUG-GEST */}
        onMomentumScrollEnd={() => (momentumRef.current = false) /* TEMP-DEBUG-GEST */}
      >
        {/* Heron är målet för zoomen från kortet (samma id och grupp som kortets bild). */}
        <Transition.Boundary
          id={heroBoundaryId}
          group={PRODUCT_BOUNDARY_GROUP}
          style={[styles.hero, { width, height: heroHeight }]}
        >
          {/* Bildbläddrare (brief 20): tryck på den bild som visas öppnar
              lightboxen på den. Knapparna ovanpå ligger i en egen yta. */}
          <HeroPager
            // Ny färg (brief 114): bläddraren börjar om på första bilden.
            key={product.id}
            images={getProductImages(product)}
            thumb={product.thumbUrl}
            heroKey={heroBoundaryId}
            width={width}
            height={heroHeight}
            onOpen={openLightbox}
            instant={swapped}
          />
        </Transition.Boundary>

        <Reanimated.View style={revealStyle}>
          <View style={styles.info}>
            {/* Märket öppnar varumärkets profil om det finns en (brief 65, tillägg). */}
            {brandProfile ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${product.brand}, öppna profil`}
                hitSlop={{ top: spacing.sm, bottom: spacing.xs, left: spacing.sm, right: spacing.lg }}
                onPress={() => router.push({ pathname: '/partner/[id]', params: { id: brandProfile.id } })}
                style={({ pressed }) => [styles.brandLink, pressed && styles.brandPressed]}
              >
                <Text style={styles.brand}>{product.brand}</Text>
              </Pressable>
            ) : (
              <Text style={styles.brand}>{product.brand}</Text>
            )}
            {/* Namnet och Spara på samma rad, överjusterade; samma lösning som
                stora produktkort (NameWithSave). */}
            <NameWithSave name={product.name} nameStyle={styles.name} productId={product.id} />
            <View style={styles.priceRow}>
              <View style={styles.priceBlock}>
                {unavailable ? (
                  <Text style={styles.unavailablePrice}>{UNAVAILABLE_TEXT}</Text>
                ) : data.lowest !== undefined && (
                  <Text style={styles.price}>
                    {data.lowestIsFrom ? <Text style={styles.from}>Från </Text> : null}
                    {formatPrice(data.lowest)}
                    <Text style={styles.currency}> kr</Text>
                  </Text>
                )}
                {data.lowestIsUsed && <Text style={styles.usedTag}>Begagnat</Text>}
              </View>
            </View>
            {/* Betyg direkt under namn och pris (brief 62), samma dämpade stil som
                på produktkortet. Inget betyg: ingen rad. Inte tryckbart i Fas 0. */}
            {product.rating !== undefined && (
              <View style={styles.rating}>
                <Icon name="star" color={colors.textSecondary} size={typography.caption.fontSize} />
                <Text style={styles.ratingText}>{formatScore(product.rating)}</Text>
                {product.reviewCount !== undefined && (
                  <Text style={styles.ratingCount}>{reviewsLabel(product.reviewCount)}</Text>
                )}
              </View>
            )}
            {/* Färg · <namn> (brief 131) och modellens färger (brief 114): under pris och betyg.
                Utan färgnamn och utan andra färger: ingen rad. */}
            {(siblings.length > 0 || !!product.colors?.length) && (
              <View style={styles.colorSiblings}>
                <ColorSiblings current={product} products={siblings} onSelect={showSibling} />
              </View>
            )}
          </View>

          {/* Från en delad önskelista (brief 137; flyttad 2026-12-21): direkt
              under produktinformationen, ovanför Hållbarhet. */}
          {wishlist && ownWishlist ? (
            <View style={styles.wishlistRow}>
              <OwnWishlistProductRow listSlug={wishlist} productId={product.id} productName={product.name} />
            </View>
          ) : wishlist ? (
            <View style={styles.wishlistRow}>
              <WishlistProductRow
                listSlug={wishlist}
                productId={product.id}
                productName={product.name}
                thumbUri={product.thumbUrl ?? product.imageUrl}
                unavailable={unavailable}
              />
            </View>
          ) : null}

          <SectionTitle title="Hållbarhet" leadingIcon="leaf" style={[styles.sectionTitle, styles.firstSectionTitle]} />
          <FactList facts={facts} />

          {data.used.length > 0 && (
            <>
              <SectionTitle title="Finns begagnad hos" leadingIcon="recycle" style={styles.sectionTitle} />
              {sortRow}
              <View style={styles.offerCards}>
                {sortOfferGroups(data.used, includeShipping)
                  .flatMap((group) => group.offers.map((offer) => ({ group, offer })))
                  .map(({ group, offer }) => (
                    <OfferCard key={offer.id} onBuy={() => onOffer(offer)} {...offerCardProps(offer, group.retailer)} />
                  ))}
              </View>
            </>
          )}

          {/* Ingen butik säljer den (brief 111): rubriken står kvar med en förklaring. */}
          {unavailable && (
            <>
              <SectionTitle title="Köp hos" leadingIcon="shopping-bag" style={styles.sectionTitle} />
              <Text style={styles.noSeller}>Ingen butik säljer den just nu.</Text>
            </>
          )}

          {data.fresh.length > 0 && (
            <>
              <SectionTitle title="Köp hos" leadingIcon="shopping-bag" style={styles.sectionTitle} />
              {data.used.length === 0 && sortRow}
              <View style={styles.offerCards}>
                {sortOffers(data.fresh, includeShipping).map((offer) => (
                  <OfferCard
                    key={offer.id}
                    onBuy={() => onOffer(offer)}
                    {...offerCardProps(offer, getRetailer(offer.retailerId, retailers ?? []))}
                  />
                ))}
              </View>
            </>
          )}

          {data.similar.length > 0 && (
            <View>
              <SectionTitle title="Liknande" leadingIcon="images" cta={{ onPress: openSimilar }} style={styles.sectionTitle} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.similarRow}
              >
                {data.similar.map((p) => (
                  <View key={p.id} style={styles.similarCard}>
                    <ProductCard {...p} fixedHeight={SIMILAR_IMAGE_HEIGHT} />
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
        </Reanimated.View>
      </Transition.ScrollView>
      </View>
      {crossfade && (
        <Reanimated.Image
          source={{ uri: crossfade.uri }}
          onLoad={onCrossfadeLoad}
          pointerEvents="none"
          style={[styles.crossfade, crossfadeStyle]}
        />
      )}

    {/* Toppen: bara kantblur bakom statusfält/Dynamic Island, ingen tonad
        övergång över bilden (tidigare temats toning, brief 15). */}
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
        {product.name}
      </Reanimated.Text>
      {/* En glaston hela vägen: photo och theme skiljer sig bara lite (brief 14). */}
      <TopBar
        tone="photo"
        left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }}
        // Mer-meny förankrad vid knappen (brief 70), ersätter Dela-knappen.
        right={[{ name: 'more-horizontal', accessibilityLabel: 'Fler val', onPress: openMoreMenu }]}
      />
    </View>
    {/* TEMP-DEBUG-GEST: diagnosrad längst ned (bara __DEV__ + växel på dev-sidan). */}
    {gestureDebug && gestureNote !== '' && (
      <View pointerEvents="none" style={[styles.debugBar, { bottom: insets.bottom }]}>
        <Text style={styles.debugText}>{gestureNote}</Text>
      </View>
    )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // TEMP-DEBUG-GEST
  debugBar: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.control,
    backgroundColor: t.colors.surfaceRaised,
  },
  debugText: {
    ...typography.caption,
    color: t.colors.textPrimary,
  },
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
  hero: {
    backgroundColor: t.colors.placeholder,
  },
  info: {
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xl,
    gap: spacing.xs,
  },
  brand: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  brandLink: {
    alignSelf: 'flex-start',
  },
  brandPressed: {
    opacity: motion.disabledOpacity,
  },
  name: {
    ...typography.title1,
    color: t.colors.textPrimary,
  },
  // Mer luft mellan namn och pris: `spacing.md` totalt (textblockets gap är `spacing.xs`).
  priceRow: {
    marginTop: spacing.md - spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  priceBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  price: {
    ...typography.price,
    fontSize: typography.title2.fontSize,
    lineHeight: typography.title2.lineHeight,
    color: t.colors.textPrimary,
  },
  from: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  // "kr" ≈ 70 % av priset (design.md §4): närmaste typtoken är label (13 av 20).
  currency: {
    fontSize: typography.label.fontSize,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  ratingText: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  ratingCount: {
    ...typography.caption,
    color: t.colors.textTertiary,
  },
  usedTag: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  // Säljs inte längre (brief 111): prisets storlek, vanlig vikt, dämpad.
  // Raden från en delad önskelista (brief 137): samma avstånd som Hållbarhet har till produktinformationen.
  wishlistRow: {
    paddingTop: spacing.xl,
  },
  unavailablePrice: {
    ...typography.price,
    fontFamily: fonts.ui400,
    fontSize: typography.title2.fontSize,
    lineHeight: typography.title2.lineHeight,
    color: t.colors.textSecondary,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.screenMargin,
    paddingBottom: spacing.sm,
  },
  sortText: {
    ...typography.caption,
    color: t.colors.textSecondary,
    flexShrink: 1,
  },
  sortToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sortLabel: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  // Ett kort per erbjudande, 8 mellan (brief 117).
  offerCards: {
    marginHorizontal: spacing.screenMargin,
    gap: spacing.sm,
  },
  noSeller: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
  sectionTitle: {
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.sm,
  },
  // Hållbarhet direkt efter textblocket: tätare än mellan sektionerna (brief 69).
  firstSectionTitle: {
    paddingTop: spacing.xl,
  },
  // Egen bakgrund (brief 132): ögonblicksbilden är jpg och saknar genomskinlighet,
  // så utan den får sidans yta fel färg medan bilden tonas ut.
  content: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  crossfade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  colorSiblings: {
    paddingTop: spacing.lg,
  },
  group: {
    marginHorizontal: spacing.screenMargin,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: t.colors.surface,
  },
  similarRow: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.md,
  },
  similarCard: {
    width: SIMILAR_WIDTH,
  },
  loadingTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topTitle: {
    position: 'absolute',
    left: touchTarget + spacing.screenMargin + spacing.sm,
    right: touchTarget + spacing.screenMargin + spacing.sm,
    ...typography.body,
    fontFamily: typography.headline.fontFamily,
    // Centrerad i toppbarens höjd (44 + 2 × 8).
    lineHeight: touchTarget + spacing.sm * 2,
    textAlign: 'center',
    color: t.colors.textPrimary,
  },
}));
