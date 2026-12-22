// Siffra för något som väntar på en (brief 144b, designsystem.md): röd cirkel
// (`danger`, samma röda som pricken på klockan) med vit siffra i `micro` 600,
// cirkel 18 som växer till pill vid två siffror. Används på raderna
// Följförfrågningar, Integritet och Inställningar. Över 99 visas "99+".
// Siffran läses av raden (accessibilityLabel), inte av märket.
import { Text, View } from 'react-native';
import { makeStyles, overlay, typography, fonts, countDot } from '../theme';

export default function CountDot({ count }: { count: number }) {
  const styles = useStyles();
  if (count <= 0) return null;
  return (
    <View style={styles.dot} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text style={styles.text}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  dot: {
    minWidth: countDot.size,
    height: countDot.size,
    paddingHorizontal: countDot.padding,
    borderRadius: countDot.size / 2,
    backgroundColor: t.colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    ...typography.micro,
    fontFamily: fonts.ui600,
    color: overlay.onPhoto,
  },
}));
