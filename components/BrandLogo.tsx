import { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { overlay, radius, logo, typography, fonts } from '../theme';
import { useRetailers, useSvg } from '../lib/db/hooks';
import { circleTarget, logoAspect, logoSize, plateTarget, prepareLogo } from '../lib/logoLayout';
import Avatar from './Avatar';

type Props = {
  retailerId?: string;
  /** Cirkelns diameter, eller plattans bredd (`shape="plate"`). */
  size: number;
  /** Plattans höjd. Standard: halva bredden (2:1, t.ex. varumärkeskortet). */
  height?: number;
  /** Initialer i cirkeln när logotyp saknas. Utan: inget ritas. */
  initial?: string;
  /** Namnet på plattan när logotyp saknas (regel 5). Utan: inget ritas. */
  name?: string;
  /** 'circle' (avatar) eller 'plate' (liggande platta). */
  shape?: 'circle' | 'plate';
  /** Platta: ingen bakgrund, logotypen vänsterställd i rutan (butikskortet i ljust läge, brief 119). */
  bare?: boolean;
  /** Platta som sluter tätt kring logotypen (butikskortet i mörkt läge, brief 121): logotypen
   *  storleksätts som med `bare` i rutan `size` × `height`, och plattan läggs runt den med
   *  `x` luft på sidorna och `y` uppe och nere. Höjden är fast (`height` + 2 × `y`), bredden
   *  följer logotypen (eller namnet). */
  hug?: { x: number; y: number };
  /** Platta: målytan i px². Standard: `logo.plateArea` av innerrutan. */
  area?: number;
  style?: StyleProp<ViewStyle>;
};

/** Logotypens adress för en återförsäljare (lib/db, brief 87), eller undefined. */
export function useBrandLogoUrl(retailerId?: string): string | undefined {
  const retailers = useRetailers().data;
  return retailerId ? retailers?.find((r) => r.id === retailerId)?.logoUrl : undefined;
}

/**
 * Butikslogotyp enligt regelverket i brief 118 (lib/logoLayout.ts), samma
 * överallt: alltid den ljusa plattan (`overlay.logoPlateLight`) i båda lägena,
 * ingen kant. Filen är beskuren till sin synliga form och skalas till samma
 * optiska yta som de andra inom plattans eller cirkelns innerruta. En
 * enfärgad ljus logotyp ritas i plattans mörka färg; flerfärgade ljusa och
 * saknade logotyper visar namnet på plattan (en rad, krymper till
 * `logo.nameMinFont`, sedan ellipsis) eller initialerna i cirkeln.
 * Undantag på butikskortet: `bare` ritar ingen platta (ljust läge, brief 119),
 * `hug` en platta som sluter tätt kring logotypen (mörkt läge, brief 121).
 */
export default function BrandLogo({ retailerId, size, height, initial, name, shape = 'circle', bare = false, hug, area, style }: Props) {
  const url = useBrandLogoUrl(retailerId);
  const xml = useSvg(url).data;
  const prepared = useMemo(() => (xml ? prepareLogo(xml, overlay.logoPlateInk) : undefined), [xml]);
  const circle = shape === 'circle';
  const plateHeight = circle ? size : (height ?? size / 2);
  const showName = !url || prepared?.mode === 'name';

  if (showName) {
    if (circle) return initial ? <Avatar initial={initial} size={size} style={style} /> : null;
    if (!name) return null;
  }

  const hugging = !circle && !bare && hug;
  const aspect = prepared && !showName ? logoAspect(prepared.xml) : undefined;
  const target = circle
    ? circleTarget(size, logo.circleInset, logo.circleArea)
    : bare || hugging
      ? plateTarget(size, plateHeight, 0, 0, logo.plateArea)
      : plateTarget(size, plateHeight, logo.platePaddingX, logo.platePaddingY, logo.plateArea);
  const box = aspect ? logoSize(aspect, target.inner, area ?? target.area) : undefined;

  const frame = [
    styles.plate,
    hugging
      ? // Fast höjd; bredden efter logotypen, eller namnet (högst rutan + luften). Medan filen laddas: full bredd.
        { height: plateHeight + 2 * hug.y, borderRadius: radius.control, ...(showName ? { maxWidth: size + 2 * hug.x } : { width: (box?.width ?? size) + 2 * hug.x }) }
      : { width: size, height: plateHeight, borderRadius: circle ? radius.full : radius.control },
    !circle && styles.squircle,
    bare && styles.bare,
    style,
  ];

  if (showName) {
    return (
      <View style={[frame, { paddingHorizontal: bare ? 0 : hugging ? hug.x : logo.platePaddingX }]}>
        <Text
          style={styles.name}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={logo.nameMinFont / typography.label.fontSize}
          ellipsizeMode="tail"
        >
          {name!.toUpperCase()}
        </Text>
      </View>
    );
  }

  return (
    <View style={frame}>
      {/* Medan filen laddas: tom platta i samma storlek. */}
      {prepared && box ? <SvgXml xml={prepared.xml} width={box.width} height={box.height} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: overlay.logoPlateLight,
    overflow: 'hidden',
  },
  squircle: {
    borderCurve: 'continuous',
  },
  bare: {
    backgroundColor: 'transparent',
    alignItems: 'flex-start',
    paddingHorizontal: 0,
  },
  name: {
    ...typography.label,
    fontFamily: fonts.ui600,
    color: overlay.logoPlateInk,
  },
});
