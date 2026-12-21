import { memo, useId, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useRouter } from 'expo-router';
import Transition from 'react-native-screen-transitions';
import { PRODUCT_BOUNDARY_GROUP } from './product/productTransition';
import { Animated, StyleSheet, View, Text, Pressable, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, overlay, typography, letterSpacing, spacing, radius, motion, productCard } from '../theme';
import { useCardPress } from '../hooks/useCardPress';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useContextMenu, type ContextMenuItem } from './ProductContextMenu';
import ProductCardText from './ProductCardText';
import ProductImage, { prefetchImages } from './ProductImage';
import { useSaveActions } from './saved/SaveSheet';
import { useSnackbar } from './Snackbar';
import { useBrandFollowItem } from '../hooks/useBrandFollowItem';

export type ProductCardSize = 'S' | 'M' | 'L';

type Props = {
  id: string;
  brand: string;
  name: string;
  price: number;
  /** Se ProductCardText (brief 78): priset från ett begagnat erbjudande / ordinarie pris vid nedsatt. */
  priceIsUsed?: boolean;
  /** "Från" före priset (brief 131): erbjudandena har olika priser. */
  priceIsFrom?: boolean;
  originalPrice?: number;
  /** Kortets bild: tumnageln (~540 px, brief 97). */
  imageUrl: string;
  /** Originalet: L-kortet visar det, och det förhämtas när kortet trycks (Produktdetaljs hero). */
  fullImageUrl?: string;
  sustainabilityScore?: number;
  isNew?: boolean;
  isUsed?: boolean;
  featured?: boolean;
  aspectRatio?: number;
  // När satt: bilden får en FAST höjd istället för aspectRatio-driven
  // masonry-höjd. Till för horisontella rader (t.ex. RecommendedProductsRow)
  // där alla kort ska ha samma höjd — masonry hör bara hemma i grid-kontext
  // (ProductGrid/Följer/Sparat), inte i en scroll-rad.
  fixedHeight?: number;
  /** S = bara bild (radie tile), M och L = bild + text under (radie card). */
  size?: ProductCardSize;
  /** Kundbetyg. Visas bara när det finns (produktdata saknar det i Fas 0). */
  rating?: number;
  reviewCount?: number;
  onPress?: () => void;
  /** Långt tryck öppnar menyn Spara · Följ varumärke · Dela · Visa liknande. */
  menu?: boolean;
  disabled?: boolean;
  // Heter inte `style`: produktdata har ett eget fält `style` (Minimalistisk
  // osv.) och skickas in med spread. Slås ihop sist enligt kontraktet.
  containerStyle?: StyleProp<ViewStyle>;
  /** Spara-knapp (bokmärke) till höger om texten, en-kolumnsflödet i Följer (brief 59).
   *  Tryck = snabbspar till Sparade produkter (som "Spara" i menyn), långt tryck = "Spara i …". */
  saveButton?: boolean;
  /** Säljs inte längre (brief 111, egna listor): nedtonad bild, inga märken,
   *  "Säljs inte längre" i stället för priset, menyn bara Ta bort ur listan och Visa liknande. */
  unavailable?: boolean;
  /** Ta bort ur den egna listan (menyvalet för kort som inte längre säljs). */
  onRemove?: () => void;
  /** Önskemålen under priset (brief 137, se ProductCardText). */
  wish?: { text?: string; action?: { label: string; onPress: () => void } };
  /** Under textblocket (brief 137): läget per produkt i en delad önskelista. */
  footer?: ReactNode;
  /** Extra val först i menyn (brief 137: Önskemål). */
  extraMenuItems?: ContextMenuItem[];
  /** Lager över bilden (rättelse efter brief 137: reservationsläget i en delad önskelista). Kortet går fortfarande att trycka på. */
  imageOverlay?: ReactNode;
  /** Delad önskelista (brief 137): listans slug till Produktdetalj, som visar läget där. */
  wishlist?: string;
};


/**
 * ProductCard enligt referensen "Kroona Looken A" och design.md §0/§4. Bara
 * bilden är rundad (squircle), texten ligger under utan bakgrund.
 * Ingen Spara-knapp på kortet: Spara m.fl. ligger i menyn vid långt tryck
 * (undantag: `saveButton` i en-kolumnsflödet på Följer, brief 59).
 * States: default, pressed (skala 0,96, animerat), disabled (35 % opacitet).
 */
function ProductCard({
  id,
  brand,
  name,
  price,
  priceIsUsed,
  priceIsFrom,
  originalPrice,
  imageUrl,
  fullImageUrl,
  sustainabilityScore,
  isNew,
  isUsed,
  featured,
  aspectRatio,
  fixedHeight,
  size = 'M',
  rating,
  reviewCount,
  onPress,
  menu = true,
  disabled = false,
  containerStyle,
  saveButton = false,
  unavailable = false,
  onRemove,
  wish,
  footer,
  extraMenuItems,
  imageOverlay,
  wishlist,
}: Props) {
  const styles = useStyles();
  // Spara (brief 41): "Spara" = snabbspar till Sparade produkter ("Sparad" när
  // den ligger där), "Spara i …" (menyvalet, brief 79) = kortet "Spara i …". Menyns bokmärke är
  // fyllt bara när produkten ligger i Sparade produkter, som texten (brief 128).
  // Kortets namn och bild till snackbarerna, så att kortet aldrig läser katalogen (brief 95).
  const save = useSaveActions(id, useMemo(() => ({ name, imageUrl }), [name, imageUrl]));
  const snackbar = useSnackbar();
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const contextMenu = useContextMenu();
  // Standard: öppna Produktdetalj, där kortets bild zoomar till heron (brief 13,
  // spik brief 18). Skickar anroparen egen onPress används den, utan zoom.
  const navigates = onPress === undefined;
  const router = useRouter();
  // Unikt boundary-id per kortinstans: samma produkt kan ligga på flera ställen
  // samtidigt (hyllor, Liknande, Sparat, Hitta), och zoomen ska gå från/till
  // exakt det kort man tryckte på. Skickas till detaljvyn som param `b`.
  // Avgränsare `_`, inte `:` (biblioteket tolkar `:` som grupp:id).
  const instanceKey = useId().replace(/[^a-zA-Z0-9]/g, '');
  const boundaryId = `${id}_${instanceKey}`;
  const handlePress =
    onPress ??
    (() => {
      // Originalet börjar hämtas direkt; heron visar tumnageln tills det finns (brief 97).
      prefetchImages([fullImageUrl]);
      router.push({ pathname: '/product/[id]', params: wishlist ? { id, b: boundaryId, wishlist } : { id, b: boundaryId } });
    });
  // L-kortet (en kolumn, nära full bredd) visar originalet; övriga tumnageln (brief 97).
  const shownUrl = size === 'L' ? (fullImageUrl ?? imageUrl) : imageUrl;
  // Samma source-objekt för originalet och menyns kopia (samma bildcache).
  const imageSource = useMemo(() => ({ uri: shownUrl }), [shownUrl]);

  // Kortens tryckrespons, delad med samlingskorten (hooks/useCardPress).
  const press = useCardPress();
  // Bildytans storlek ur layout (utan transform), för menyns kopia.
  const imageSize = useRef({ width: 0, height: 0 });
  // Medan menyn är öppen syns bara den lyfta kopian, inte originalbilden.
  const [imageHidden, setImageHidden] = useState(false);

  const isSmall = size === 'S';
  const isLarge = size === 'L';


  // Följ <märke> (brief 72) bara när märket har en profil. Dela är en
  // platshållare (samma snackbar som övriga Dela-val). Visa liknande öppnar
  // listvyn "Liknande <namn>" (brief 131).
  const followItem = useBrandFollowItem(brand);
  const showSimilar: ContextMenuItem = {
    label: 'Visa liknande',
    icon: 'images',
    onPress: () => router.push({ pathname: '/similar/[id]', params: { id } }),
  };
  // Säljs inte längre (brief 111): bara Ta bort ur listan och Visa liknande.
  const menuItems: ContextMenuItem[] = unavailable
    ? [...(onRemove ? [{ label: 'Ta bort ur listan', icon: 'trash' as const, onPress: onRemove }] : []), showSimilar]
    : [
    ...(extraMenuItems ?? []),
    { label: save.inSavedProducts ? 'Sparad' : 'Spara', icon: 'bookmark', filled: save.inSavedProducts, onPress: save.quickSave },
    { label: 'Spara i …', icon: 'folder-add', onPress: save.openSheet },
    ...(followItem ? [followItem] : []),
    { label: 'Dela', icon: 'share', onPress: () => snackbar.show({ icon: 'share', text: 'Delning kommer senare', thumbUri: imageUrl }) },
    // Visa liknande finns alltid (brief 95): listvyn säger till när det inte finns några.
    showSimilar,
  ];

  // Mäter bilden utan tryck-skalan: Pressable bär ingen transform (skalan
  // ligger på det inre Animated.View) och bildytan ligger överst i kortet,
  // så läget tas från Pressable och storleken från bildytans layout.
  const measureImage = (done: (rect: { x: number; y: number; width: number; height: number }) => void) => {
    cardRef.current?.measureInWindow((x, y) => done({ x, y, ...imageSize.current }));
  };

  const setOriginalHidden = (hidden: boolean) => {
    if (!hidden) press.menuClosed();
    setImageHidden(hidden);
  };

  // Inga märken på kort som inte längre säljs (brief 111).
  const badgeLabel = !isSmall && !unavailable && (isNew || isUsed) ? (isUsed ? 'Begagnad' : 'Nyhet') : null;
  const renderBadge = () =>
    badgeLabel ? (
      // Avvikelse från komponentsidan: badgen behålls (Daniels beslut).
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{badgeLabel}</Text>
      </View>
    ) : null;

  const openMenu = () => {
    // Kortet går direkt till skala 1 (ingen fjäder), så kopian börjar och
    // slutar i exakt originalstorlek.
    press.liftForMenu();
    measureImage((anchor) =>
      contextMenu.open({
        anchor,
        imageSource,
        imageRadius: isSmall ? radius.tile : radius.card,
        liftScale: isLarge ? motion.liftScaleLarge : motion.liftScale,
        renderOverlay: renderBadge,
        items: menuItems,
        measure: measureImage,
        setOriginalHidden,
      }),
    );
  };

  // Långt tryck som övergår i drag (brief 05): gesten stannar på kortet så att
  // fingret kan dras till en menyrad. När den aktiveras avbryts kortets
  // Pressable (inget onPress), och listan bakom tar inte över touchen.
  const longPress = usePanGesture({
    activateAfterLongPress: motion.longPressMs,
    enabled: menu && !disabled,
    runOnJS: true,
    disableReanimated: true,
    onActivate: () => openMenu(),
    onUpdate: (e) => contextMenu.move(e.absoluteX, e.absoluteY),
    onDeactivate: () => contextMenu.release(),
  });

  const imageBlock = (
    <View
      onLayout={(e: LayoutChangeEvent) => {
        const { width, height } = e.nativeEvent.layout;
        imageSize.current = { width, height };
      }}
      style={StyleSheet.flatten([
        styles.imageContainer,
        isSmall && styles.imageContainerSmall,
        fixedHeight ? { height: fixedHeight } : { aspectRatio: aspectRatio ?? 3 / 4 },
        imageHidden && styles.hidden,
      ])}
    >
      <ProductImage uri={shownUrl} style={[styles.image, unavailable && styles.unavailableImage]} recyclingKey={id} />
      {imageOverlay}
      {renderBadge()}
    </View>
  );

  const card = (
      <Pressable
        ref={cardRef}
        collapsable={false}
        onLayout={(e) => {
          press.onLayout(e);
          // Skydd: ett kort som hamnar på minsta bredden får ingen bredd av sin
          // förälder (t.ex. en rad som krymper till innehållet). Ge föräldern en bredd.
          if (__DEV__ && !isSmall && e.nativeEvent.layout.width <= productCard.minWidth) {
            console.warn(
              `[ProductCard] "${name}" är bara ${Math.round(e.nativeEvent.layout.width)} pt bred: föräldern saknar troligen bredd (fast bredd eller flex i en container med bredd).`,
            );
          }
        }}
        accessibilityRole="button"
        accessibilityLabel={unavailable ? `${brand} ${name}, säljs inte längre` : `${brand} ${name}`}
        accessibilityHint={menu ? 'Håll in för fler val' : undefined}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={handlePress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={StyleSheet.flatten([
          styles.card,
          !isSmall && styles.cardMinWidth,
          featured && styles.cardFeatured,
          disabled && styles.disabled,
          containerStyle,
        ])}
      >
        <Animated.View style={press.scaleStyle}>
          {/* Spik (brief 18): bilden är källan för zoomen till Produktdetaljs hero. */}
          {navigates ? (
            <Transition.Boundary id={boundaryId} group={PRODUCT_BOUNDARY_GROUP}>
              {imageBlock}
            </Transition.Boundary>
          ) : (
            imageBlock
          )}

          {!isSmall && (
            <ProductCardText
              id={id}
              brand={brand}
              name={name}
              price={price}
              priceIsUsed={priceIsUsed}
              priceIsFrom={priceIsFrom}
              originalPrice={originalPrice}
              rating={rating}
              reviewCount={reviewCount}
              sustainabilityScore={sustainabilityScore}
              size={isLarge ? 'L' : 'M'}
              showSave={saveButton}
              unavailable={unavailable}
              wish={wish}
            />
          )}
          {!isSmall && footer ? footer : null}
        </Animated.View>
      </Pressable>
  );

  return (
    <GestureDetector gesture={longPress}>
      {card}
    </GestureDetector>
  );
}

/** Memo (brief 95): ett kort ritas om bara när dess egna props ändras. */
export default memo(ProductCard);

const useStyles = makeStyles((t) => ({
  card: {
    flex: 1,
  },
  // Skydd mot kort utan bredd (dialogbuggen): aldrig smalare än productCard.minWidth.
  cardMinWidth: {
    minWidth: productCard.minWidth,
  },
  cardFeatured: {
    flex: 0,
    width: '100%',
  },
  hidden: {
    opacity: 0,
  },
  disabled: {
    opacity: motion.disabledOpacity,
  },
  imageContainer: {
    width: '100%',
    position: 'relative',
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: t.colors.placeholder,
  },
  imageContainerSmall: {
    borderRadius: radius.tile,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  unavailableImage: {
    opacity: motion.unavailableOpacity,
  },
  badge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: overlay.scrimSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  badgeText: {
    ...typography.micro,
    color: overlay.onPhoto, // på foto: fast vit i båda teman
    letterSpacing: letterSpacing.wide,
  },
}));
