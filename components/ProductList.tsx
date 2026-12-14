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
  useMemo,
  type ComponentProps,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  View,
  type RefreshControlProps,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Transition, { useScreenGesture } from 'react-native-screen-transitions';
import { makeStyles, useTheme, spacing, followFeed, motion } from '../theme';
import ProductCard from './ProductCard';
import type { ViewMode } from '../hooks/useSessionViewMode';
import { masonryRatio } from '../lib/followFeed';
import type { CardItem } from '../lib/db/list';

const AnimatedFlashList = Reanimated.createAnimatedComponent(FlashList<CardItem>);
/** Samma lista i detaljvyer med skärmövergång (Partner, Samling): skrollen
 *  samarbetar med stäng-gesten som Transition.ScrollView. */
const TransitionFlashList = Transition.createTransitionAwareComponent(FlashList<CardItem>, { isScrollable: true });

/**
 * FlashLists egen skrollvy i detaljvyerna (brief 124). Biblioteket kopplar sin
 * skroll-gest till komponentens yttersta vy. För Transition.ScrollView är det
 * själva skrollvyn, men FlashList v2 har en vanlig View ytterst. Där blev det
 * en gest utan koppling till skrollvyn, så skrollvyns drag väntade aldrig på
 * stäng-gesten (som det gör på Profildetalj). Här får den riktiga skrollvyn
 * samma regel: den skrollar först när stäng-gesten har avstått, och stäng-gesten
 * avstår när listan inte står överst. Skrollhändelserna (FlashLists egna,
 * skärmens och bibliotekets skrollposition) går som förut.
 */
const ScreenAwareScrollView = forwardRef<ComponentRef<typeof ScrollView>, ScrollViewProps>(function ScreenAwareScrollView(props, ref) {
  const screenGesture = useScreenGesture();
  // Detektorn ligger alltid kvar (annars monteras skrollvyn om när gesten byts).
  const native = useMemo(
    () => (screenGesture ? Gesture.Native().requireExternalGestureToFail(screenGesture) : Gesture.Native()),
    [screenGesture],
  );
  return (
    <GestureDetector gesture={native}>
      <ScrollView ref={ref} {...props} />
    </GestureDetector>
  );
});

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
  /** Detaljvy med skärmövergång (se TransitionFlashList). */
  transitionAware?: boolean;
  /** Pull-to-refresh (Följer). */
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Egen lista (brief 111): tar bort en produkt som inte längre säljs (kortets meny). */
  onRemoveItem?: (id: string) => void;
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

  const List = (transitionAware ? TransitionFlashList : AnimatedFlashList) as typeof AnimatedFlashList;
  return (
    <DimContext.Provider value={dim}>
      <RemoveContext.Provider value={onRemoveItem}>
      <List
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
        renderScrollComponent={transitionAware ? ScreenAwareScrollView : undefined}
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
      />
      </RemoveContext.Provider>
    </DimContext.Provider>
  );
}

/** Ett kort i listan: M i masonry, L i en kolumn (med bokmärke). */
const ListCard = memo(function ListCard({ item, single }: { item: CardItem; single: boolean }) {
  const styles = useStyles();
  const dim = useContext(DimContext);
  const remove = useContext(RemoveContext);
  const onRemove = item.unavailable && remove ? () => remove(item.id) : undefined;
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim ? dim.value : 1 }));
  if (single) {
    return (
      <Reanimated.View style={[styles.cell, styles.singleCell, dimStyle]}>
        <ProductCard {...item} size="L" aspectRatio={followFeed.singleRatio} saveButton onRemove={onRemove} />
      </Reanimated.View>
    );
  }
  // Bilden får kolumnens bredd och höjden ur proportionen; FlashList mäter kortet.
  return (
    <Reanimated.View style={[styles.cell, styles.masonryCell, dimStyle]}>
      <ProductCard {...item} aspectRatio={masonryRatio(item)} onRemove={onRemove} />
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
