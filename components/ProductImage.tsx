// Produktbild (brief 97): expo-image med cache i minne och på disk (bilder som
// visats laddas direkt även efter omstart), kort övertoning när bilden kommer
// (ingen med Minska rörelse) och valfri platshållarbild. Korten visar
// tumnageln; Produktdetaljs hero och lightboxen originalet med tumnageln som
// platshållare, så att övergången från kortet aldrig visar en tom yta.
import { memo } from 'react';
import { Image, type ImageContentFit, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';
import { motion } from '../theme';
import { useReduceMotion } from '../hooks/useReduceMotion';

type Props = {
  uri: string | undefined;
  style?: StyleProp<ImageStyle>;
  /** Som resizeMode: 'cover' (standard) eller 'contain' (lightboxen). */
  contentFit?: ImageContentFit;
  /** Visas tills `uri` har laddats (tumnageln under originalet). */
  placeholderUri?: string;
  /** Listor som återanvänder celler (FlashList): byt bild direkt när cellen får en ny produkt. */
  recyclingKey?: string;
  /** Ingen övertoning (t.ex. menyns lyfta kopia, som ska vara identisk med kortet). */
  instant?: boolean;
  accessibilityLabel?: string;
};

function ProductImage({ uri, style, contentFit = 'cover', placeholderUri, recyclingKey, instant = false, accessibilityLabel }: Props) {
  const reduceMotion = useReduceMotion();
  return (
    <Image
      source={uri ? { uri } : undefined}
      placeholder={placeholderUri ? { uri: placeholderUri } : undefined}
      placeholderContentFit={contentFit}
      contentFit={contentFit}
      cachePolicy="memory-disk"
      transition={instant || reduceMotion ? 0 : motion.duration.fast}
      recyclingKey={recyclingKey}
      style={style}
      accessibilityLabel={accessibilityLabel}
    />
  );
}

export default memo(ProductImage);

/** Börjar hämta bilder till cachen (originalet när ett kort trycks, brief 97). */
export function prefetchImages(uris: readonly (string | undefined)[]) {
  const list = uris.filter((u): u is string => !!u);
  if (list.length) void Image.prefetch(list, 'memory-disk');
}
