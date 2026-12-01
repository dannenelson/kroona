import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { overlay, radius, logo } from '../theme';
import { RETAILER_LOGO_FILL, LOGO_ASPECT } from '../lib/db/logos';
import { useRetailers } from '../lib/db/hooks';
import Avatar from './Avatar';
import { logoFromUrl } from './RemoteLogo';

type Props = {
  retailerId?: string;
  /** Cirkelns diameter, eller plattans bredd (`shape="plate"`). */
  size: number;
  /** Initialer när logotyp saknas (dagens initialavatar). Utan: inget ritas. */
  initial?: string;
  /** 'circle' (avatar) eller 'plate' (liggande platta 2:1, t.ex. på varumärkeskortet). */
  shape?: 'circle' | 'plate';
  style?: StyleProp<ViewStyle>;
};

/** Logotypens adress för en återförsäljare (lib/db, brief 87), eller undefined. */
export function useBrandLogoUrl(retailerId?: string): string | undefined {
  const retailers = useRetailers().data;
  return retailerId ? retailers?.find((r) => r.id === retailerId)?.logoUrl : undefined;
}

/**
 * Återförsäljarlogotyp (brief 47) på en mörk platta (`overlay.logoPlate`,
 * samma i båda teman) med 1 px kant, eftersom flera logotyper är vita.
 * Logotypens längsta synliga sida tar ca 60 % (`logo.plateShare`) av cirkelns
 * diameter eller plattans bredd (brief 65): ramen (90 × 45) skalas efter hur
 * mycket av den logotypen fyller (`RETAILER_LOGO_FILL`, uppmätt), centrerad,
 * bevarad proportion. Saknas logotyp: initialavatar.
 */
export default function BrandLogo({ retailerId, size, initial, shape = 'circle', style }: Props) {
  // Logotypen hämtas från Storage och ritas med SvgXml (filens egna färger, brief 87).
  const Logo = logoFromUrl(useBrandLogoUrl(retailerId));
  if (!Logo) return initial ? <Avatar initial={initial} size={size} style={style} /> : null;
  const w = (size * logo.plateShare) / (RETAILER_LOGO_FILL[retailerId!] ?? 1);
  const plateHeight = shape === 'circle' ? size : size / LOGO_ASPECT;
  return (
    <View
      style={[
        styles.plate,
        { width: size, height: plateHeight, borderRadius: shape === 'circle' ? radius.full : radius.control },
        shape === 'plate' && styles.squircle,
        style,
      ]}
    >
      <Logo width={w} height={w / LOGO_ASPECT} />
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: overlay.logoPlate,
    borderWidth: 1,
    borderColor: overlay.logoPlateEdge,
    overflow: 'hidden',
  },
  squircle: {
    borderCurve: 'continuous',
  },
});
