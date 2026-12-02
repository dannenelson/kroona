// Sign in with Apple (brief 91): byggd som designsystemets knapp (pill,
// tryckrespons och haptik som Button, storlek medium), inom Apples riktlinjer:
// - Apples egen logotypfil (assets/logos, från Apple Design Resources), lika
//   hög som knappen, vid vänsterkanten utan egen marginal.
// - Titeln "Fortsätt med Apple", 43 % av höjden (19 av 44), i samma färg som logotypen.
// - Ren svart knapp i ljust tema och ren vit i mörkt (appleButton / onAppleButton).
// - Minst lika stor som e-postens knapp (samma höjd, medium).
import { Animated, Pressable, Text } from 'react-native';
import { makeStyles, typography, spacing, radius, control, motion, useTheme } from '../../theme';
import { useCardPress } from '../../hooks/useCardPress';
import { haptic } from '../../utils/haptic';
// Svart logotyp på vit fyrkant (vit knapp) och vit logotyp på svart fyrkant (svart knapp).
// Svart (#000000) i filerna blir currentColor i SVG-omvandlingen (.svgrrc).
import AppleLogoOnWhite from '../../assets/logos/Apple-SIWA-logo-black.svg';
import AppleLogoOnBlack from '../../assets/logos/Apple-SIWA-logo-white.svg';

export const APPLE_BUTTON_TEXT = 'Fortsätt med Apple';

export default function AppleButton({ onPress, disabled = false }: { onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  const { scheme, colors } = useTheme();
  const press = useCardPress();
  const dark = scheme === 'dark';
  const Logo = dark ? AppleLogoOnWhite : AppleLogoOnBlack;
  // Logotypens svarta delar: logotypen på den vita knappen, fyrkanten på den svarta.
  const black = dark ? colors.onAppleButton : colors.appleButton;
  return (
    <Pressable
      disabled={disabled}
      onLayout={press.onLayout}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onPress={() => {
        haptic.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={APPLE_BUTTON_TEXT}
      accessibilityState={{ disabled }}
    >
      <Animated.View style={[styles.shape, disabled && styles.disabled, press.scaleStyle]}>
        <Logo width={control.mediumHeight} height={control.mediumHeight} color={black} />
        <Text style={styles.label} numberOfLines={1}>
          {APPLE_BUTTON_TEXT}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  shape: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    height: control.mediumHeight,
    // Logotypfilen har sin egen marginal; titeln får minst 8 % luft till höger.
    paddingRight: control.mediumPaddingX,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: t.colors.appleButton,
    minWidth: spacing.xxxl * 3, // 144 ≥ Apples minsta bredd 140
  },
  label: {
    ...typography.buttonMedium,
    color: t.colors.onAppleButton,
  },
  disabled: {
    opacity: motion.disabledOpacity,
  },
}));
