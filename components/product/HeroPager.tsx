import { useRef, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import ProductImage from '../ProductImage';
import Reanimated, {
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import Transition from 'react-native-screen-transitions';
import { Pressable } from 'react-native-gesture-handler';
import { spacing } from '../../theme';
import PagerDots from '../PagerDots';
import { lightboxHero, lightboxHeroFrame, lightboxHeroHidden, lightboxHeroIndex, lightboxIndex } from '../../lib/lightboxStore';

type Props = {
  images: string[];
  /** Första bildens tumnagel (brief 97): visas direkt (redan i cachen från kortet)
   *  tills originalet har laddats, så att zoomen från kortet aldrig visar en tom yta. */
  thumb?: string;
  /** Identifierar heron (dess boundary-id från kortet), så att bara den hero som öppnade lightboxen följer indexet. */
  heroKey: string;
  width: number;
  height: number;
  /** Tryck på en bild öppnar lightboxen på den bilden. */
  onOpen: (index: number) => void;
  /** Bilderna utan intoning (efter färgbyte, brief 117): ingen tom yta under korstoningen. */
  instant?: boolean;
};

/**
 * Heron som bildbläddrare (brief 20). Fler än en bild: horisontell pager med
 * PagerDots nedtill direkt på fotot (mjuk skugga, läsbar mot ljusa och mörka foton). En
 * bild: bara bilden. Tryck öppnar lightboxen (fade, brief 22) på den bild som
 * visas. Transition.ScrollView
 * gör att biblioteket vet pagerns läge: kantswipe stänger på första bilden,
 * och vertikala drag går vidare till detaljvyns scroll och stängningsgest.
 */
export default function HeroPager({ images, thumb, heroKey, width, height, onOpen, instant = false }: Props) {
  const position = useSharedValue(0);
  const scrollRef = useAnimatedRef<Reanimated.ScrollView>();

  const onScroll = useAnimatedScrollHandler((e) => {
    position.value = e.contentOffset.x / Math.max(1, width);
  });

  // Rätt bild tillbaka: när lightboxen börjar stängas hoppar heron till den bild
  // man lämnade, utan animation (UI-tråden). Bara den hero som öppnade lightboxen.
  useAnimatedReaction(
    () => lightboxHeroIndex.value,
    (index, previous) => {
      if (index === previous || lightboxHero.value !== heroKey) return;
      scrollTo(scrollRef, index * width, 0, false);
    },
  );

  // Tom medan bilden dras eller flyger tillbaka från lightboxen (brief 131).
  const hiddenStyle = useAnimatedStyle(() => ({
    opacity: lightboxHeroHidden.value === 1 && lightboxHero.value === heroKey ? 0 : 1,
  }));
  const frameRef = useRef<ComponentRef<typeof View>>(null);

  const page = (uri: string, index: number) => (
    <Pressable
      key={uri + index}
      onPress={() => {
        lightboxHero.value = heroKey;
        lightboxIndex.value = index;
        lightboxHeroIndex.value = index;
        // Detaljvyn ligger still bakom lightboxen, så läget gäller tills den stängs.
        frameRef.current?.measureInWindow((x, y, w, h) => {
          lightboxHeroFrame.value = { x, y, width: w, height: h };
        });
        onOpen(index);
      }}
      accessibilityRole="imagebutton"
      accessibilityLabel={`Visa bild ${index + 1} av ${images.length} i helskärm`}
    >
      <ProductImage uri={uri} placeholderUri={index === 0 ? thumb : undefined} style={{ width, height }} instant={instant} />
    </Pressable>
  );

  if (images.length === 0) return null;

  return (
    <View ref={frameRef} collapsable={false}>
      <Reanimated.View style={[{ width, height }, hiddenStyle]}>
        {images.length === 1 ? (
          page(images[0], 0)
        ) : (
          <>
            <Transition.ScrollView
              ref={scrollRef as never}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={onScroll}
            >
              {images.map(page)}
            </Transition.ScrollView>
            <View pointerEvents="none" style={styles.dotsRow}>
              <PagerDots count={images.length} position={position} onPhoto />
            </View>
          </>
        )}
      </Reanimated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  dotsRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.md,
    alignItems: 'center',
  },
});
