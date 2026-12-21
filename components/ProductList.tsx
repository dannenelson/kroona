// Produktlistan (brief 95, utbruten i brief 96): skärmens skrollande vy,
// virtualiserad med FlashList v2 så att bara korten nära skärmen ritas.
// Masonry med ProductCard M (FlashList lägger varje kort i den kolumn som är
// kortast) eller en kolumn med ProductCard L och bokmärke. Skärmens innehåll
// ovanför (rubrik, filterrad, pillar) skickas som `header` och skrollar med;
// nästa sida hämtas när man närmar sig slutet. Används av FilteredProducts
// (listor med filter) och Följer.
import {
  createContext,
  forwardRef,
  memo,
  useCallback,
  useContext,
  useEffect,
  type ComponentProps,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { FlashList, type FlashListRef, type ListRenderItemInfo } from '@shopify/flash-list';
import Reanimated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Transition from 'react-native-screen-transitions';
import { makeStyles, useTheme, spacing, followFeed, motion } from '../theme';
import ProductCard from './ProductCard';
import type { ViewMode } from '../hooks/useSessionViewMode';
import { masonryRatio } from '../lib/followFeed';
import type { CardItem } from '../lib/db/list';
import type { ContextMenuItem } from './ProductContextMenu';

/**
 * Tillägg per kort i en önskelista (brief 137): önskemålen under priset, läget
 * per produkt under textblocket, extra menyval och lager över bilden. Skärmen
 * bestämmer; kortet ritar bara.
 */
export type CardExtras = {
  wish?: (item: CardItem) => { text?: string; action?: { label: string; onPress: () => void } } | undefined;
  footer?: (item: CardItem) => ReactNode;
  menuItems?: (item: CardItem) => ContextMenuItem[];
  /** Lager över bilden (reservationsläget). */
  imageOverlay?: (item: CardItem) => ReactNode;
  /** Delad önskelista: listans slug följer med till Produktdetalj. */
  wishlist?: string;
};
const ExtrasContext = createContext<CardExtras | undefined>(undefined);

const AnimatedFlashList = Reanimated.createAnimatedComponent(FlashList<CardItem>);

/**
 * FlashLists skrollvy i detaljvyer med skärmövergång (Partner, Samling; brief 125).
 *
 * Biblioteket (react-native-screen-transitions) kopplar skrollen till
 * stäng-gesten med en gest runt komponentens yttersta vy. FlashList v2 har en
 * vanlig View ytterst. Där fick gesten ingen koppling till skrollvyn och
 * avbröts så fort skrollvyn tog över draget. Biblioteket läste det som att
 * fingret var borta (`isTouched` falskt) och lät då stäng-gesten ta varje drag
 * nedåt, var i listan man än stod.
 *
 * Därför renderar FlashList bibliotekets egen `Transition.ScrollView`, som på
 * Profildetalj: gesten sitter på den riktiga skrollvyn och följer både
 * skrollposition och beröring. FlashLists egen skrollhanterare (virtualisering,
 * nästa sida) är en vanlig JS-funktion som biblioteket inte tar emot. Den får
 * händelsen vidare från UI-tråden. Skärmens `onScroll` (parallax, titeln) sitter
 * på listan som förut och kopplas till samma skrollvy.
 */
const TransitionScrollComponent = forwardRef<ComponentRef<typeof ScrollView>, ScrollViewProps>(
  function TransitionScrollComponent({ onScroll, ...props }, ref) {
    const forward = useCallback(
      (event: NativeScrollEvent) => onScroll?.({ nativeEvent: event } as NativeSyntheticEvent<NativeScrollEvent>),
      [onScroll],
    );
    const bridge = useAnimatedScrollHandler({
      onScroll: (event) => {
        scheduleOnRN(forward, event);
      },
    });
    return <Transition.ScrollView ref={ref} {...props} onScroll={bridge} />;
  },
);

/** Kortens opacitet (nedtonade medan ett nytt resultat hämtas). Ett delat
 *  värde, så att korten (memo) inte ritas om när det ändras. */
const DimContext = createContext<SharedValue<number> | null>(null);
/** Ta bort ur den egna listan (brief 111): menyvalet på kort som inte längre säljs. */
const RemoveContext = createContext<((id: string) => void) | undefined>(undefined);

/** Halva mellanrummet mellan kolumnerna: varje kort har det på båda sidor. */
const HALF_GUTTER = spacing.gutter / 2;
/** Listans sidomarginal, så att yttre kanten hamnar på skärmmarginalen. */
const LIST_SIDE = spacing.screenMargin - HALF_GUTTER;

type Props = {
  items: readonly CardItem[];
  viewMode: ViewMode;
  /** Allt ovanför korten, kant i kant (skärmmarginalen sätts av innehållet). */
  header?: ReactNode;
  /** Visas när listan är tom (platshållare, fel, tomläge). */
  empty?: ReactNode;
  /** Ett nytt resultat hämtas: korten tonas ned (brief 95). */
  refreshing?: boolean;
  /** Nästa sida hämtas: en liten laddning längst ned. */
  loadingMore?: boolean;
  /** Hämtar nästa sida; saknas när allt är hämtat. */
  fetchMore?: () => void;
  /** Skärmens skrollhanterare (useScrollTitle). */
  onScroll?: ComponentProps<typeof Reanimated.ScrollView>['onScroll'];
  /** Luft nederst (hemindikatorn, flikraden). */
  contentBottom?: number;
  /** Detaljvy med skärmövergång (se TransitionScrollComponent). */
  transitionAware?: boolean;
  /** Pull-to-refresh (Följer). */
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Egen lista (brief 111): tar bort en produkt som inte längre säljs (kortets meny). */
  onRemoveItem?: (id: string) => void;
  /** Listan, för att skrolla till toppen vid tryck på aktiv flik (Följer, brief 126). */
  listRef?: Ref<FlashListRef<CardItem>>;
  /** Tillägg per kort (önskelistor, brief 137). */
  cardExtras?: CardExtras;
  style?: StyleProp<ViewStyle>;
};

export default function ProductList({
  items,
  viewMode,
  header,
  empty,
  refreshing = false,
  loadingMore = false,
  fetchMore,
  onScroll,
  contentBottom = 0,
  transitionAware = false,
  refreshControl,
  onRemoveItem,
  listRef,
  cardExtras,
  style,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const single = viewMode === 'single';
  // Tona ned korten medan ett nytt resultat hämtas efter filter- eller sorteringsbyte.
  const dim = useSharedValue(1);
  useEffect(() => {
    dim.value = withTiming(refreshing ? motion.refreshingOpacity : 1, { duration: motion.duration.fast });
  }, [dim, refreshing]);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<CardItem>) => <ListCard item={item} single={single} />,
    [single],
  );

  return (
    <DimContext.Provider value={dim}>
      <RemoveContext.Provider value={onRemoveItem}>
      <ExtrasContext.Provider value={cardExtras}>
      <AnimatedFlashList
        ref={listRef}
        // Samma lista i båda vyerna: FlashList byter layout (masonry/en kolumn)
        // själv, så skrollen står kvar när vyn byts (ingen `key`, brief 95).
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        numColumns={single ? 1 : 2}
        masonry={!single}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        // Av (brief 95): på som standard förankrar FlashList listan vid den
        // första synliga produkten. När ett filter eller en sortering byter
        // resultatet och den produkten finns kvar längre ned skrollade listan
        // dit. Listan växer bara nedåt (nästa sida), så förankringen behövs inte.
        maintainVisibleContentPosition={{ disabled: true }}
        refreshControl={refreshControl}
        renderScrollComponent={transitionAware ? TransitionScrollComponent : undefined}
        ListHeaderComponent={<>{header}</>}
        ListHeaderComponentStyle={styles.fullWidth}
        ListEmptyComponent={empty ? <View style={styles.fullWidth}>{empty}</View> : null}
        ListFooterComponent={
          <View style={[styles.fullWidth, { paddingBottom: contentBottom }]}>
            {loadingMore ? <ActivityIndicator color={colors.textSecondary} style={styles.more} /> : null}
          </View>
        }
        onEndReached={fetchMore}
        onEndReachedThreshold={1}
        contentContainerStyle={styles.content}
        style={style}
        // Korten ritas om när tilläggen ändras (t.ex. reservationsläget).
        extraData={cardExtras}
      />
      </ExtrasContext.Provider>
      </RemoveContext.Provider>
    </DimContext.Provider>
  );
}

/** Ett kort i listan: M i masonry, L i en kolumn (med bokmärke). */
const ListCard = memo(function ListCard({ item, single }: { item: CardItem; single: boolean }) {
  const styles = useStyles();
  const dim = useContext(DimContext);
  const remove = useContext(RemoveContext);
  const extras = useContext(ExtrasContext);
  const onRemove = item.unavailable && remove ? () => remove(item.id) : undefined;
  const extraProps = extras
    ? {
        wish: extras.wish?.(item),
        footer: extras.footer?.(item),
        extraMenuItems: extras.menuItems?.(item),
        imageOverlay: extras.imageOverlay?.(item),
        wishlist: extras.wishlist,
      }
    : undefined;
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim ? dim.value : 1 }));
  if (single) {
    return (
      <Reanimated.View style={[styles.cell, styles.singleCell, dimStyle]}>
        <ProductCard {...item} size="L" aspectRatio={followFeed.singleRatio} saveButton onRemove={onRemove} {...extraProps} />
      </Reanimated.View>
    );
  }
  // Bilden får kolumnens bredd och höjden ur proportionen; FlashList mäter kortet.
  return (
    <Reanimated.View style={[styles.cell, styles.masonryCell, dimStyle]}>
      <ProductCard {...item} aspectRatio={masonryRatio(item)} onRemove={onRemove} {...extraProps} />
    </Reanimated.View>
  );
});

const useStyles = makeStyles(() => ({
  content: {
    paddingHorizontal: LIST_SIDE,
  },
  // Rubrik, filterrad och tomlägen går kant i kant (listan har en halv
  // kolumnspalt mindre marginal än skärmen).
  fullWidth: {
    marginHorizontal: -LIST_SIDE,
  },
  cell: {
    paddingHorizontal: HALF_GUTTER,
  },
  masonryCell: {
    paddingBottom: followFeed.masonryRowGap,
  },
  singleCell: {
    paddingBottom: followFeed.singleRowGap,
  },
  more: {
    paddingVertical: spacing.lg,
  },
}));
