import { Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { makeStyles, typography, fonts, radius, iconSize, useTheme } from '../theme';
import Icon from './Icon';

type Props = {
  initial: string;
  /** Neutral personikon i stället för initialen (gäst på Profil, brief 89). */
  anonymous?: boolean;
  size: number;
  style?: StyleProp<ViewStyle>;
  /** Typografi för initialerna när standardstegen inte passar (t.ex. Hem-toppen, brief 51). */
  initialStyle?: StyleProp<TextStyle>;
};

/**
 * Rund avatar med initialer (brief 35, 37): varumärken och personer tills
 * riktiga bilder finns. Yta `surfaceRaised`; texten skalar med storleken
 * (`micro` under 32, `body` för små, `title1` från 64 och uppåt).
 */
export default function Avatar({ initial, anonymous = false, size, style, initialStyle }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = size >= LARGE;
  const tiny = size < SMALL;
  return (
    <View style={[styles.circle, { width: size, height: size }, style]}>
      {anonymous ? (
        <Icon name="user" color={colors.textSecondary} size={large ? iconSize.lg : iconSize.md} />
      ) : (
        <Text style={[large ? styles.textLarge : tiny ? styles.textTiny : styles.text, initialStyle]}>{initial}</Text>
      )}
    </View>
  );
}

// Från denna storlek får initialerna rubrikstorlek; under SMALL (t.ex. chip,
// brief 43) minsta textstorleken.
const LARGE = 64;
const SMALL = 32;

const useStyles = makeStyles((t) => ({
  circle: {
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.surfaceRaised,
  },
  text: {
    ...typography.body,
    fontFamily: fonts.ui600,
    color: t.colors.textPrimary,
  },
  textTiny: {
    ...typography.micro,
    fontFamily: fonts.ui600,
    color: t.colors.textPrimary,
  },
  textLarge: {
    ...typography.title1,
    color: t.colors.textPrimary,
  },
}));
