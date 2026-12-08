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
 */
export default function BrandLogo({ retailerId, size, height, initial, name, shape = 'circle', style }: Props) {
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

  const frame = [
    styles.plate,
    { width: size, height: plateHeight, borderRadius: circle ? radius.full : radius.control },
    !circle && styles.squircle,
    style,
  ];

  if (showName) {
    return (
      <View style={[frame, styles.namePlate]}>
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

  const aspect = prepared ? logoAspect(prepared.xml) : undefined;
  const target = circle
    ? circleTarget(size, logo.circleInset, logo.circleArea)
    : plateTarget(size, plateHeight, logo.platePaddingX, logo.platePaddingY, logo.plateArea);
  const box = aspect ? logoSize(aspect, target.inner, target.area) : undefined;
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
  namePlate: {
    paddingHorizontal: logo.platePaddingX,
  },
  name: {
    ...typography.label,
    fontFamily: fonts.ui600,
    color: overlay.logoPlateInk,
  },
});
