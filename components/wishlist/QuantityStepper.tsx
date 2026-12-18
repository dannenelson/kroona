// Stegare för antal (brief 137): Önskemål (1–10) och Reservera (1 till det
// som är ledigt). Minus och plus som runda ikonknappar, värdet mellan.
import { Text, View } from 'react-native';
import { makeStyles, typography, spacing } from '../../theme';
import IconButton from '../IconButton';

type Props = {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  /** Vad som räknas, för skärmläsaren (t.ex. "Antal"). */
  label: string;
};

export default function QuantityStepper({ value, min = 1, max, onChange, label }: Props) {
  const styles = useStyles();
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: `${value}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment' && value < max) onChange(value + 1);
        if (e.nativeEvent.actionName === 'decrement' && value > min) onChange(value - 1);
      }}
    >
      <IconButton
        name="minus"
        tone="theme"
        accessibilityLabel="Färre"
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - 1))}
      />
      <Text style={styles.value}>{value}</Text>
      <IconButton
        name="plus"
        tone="theme"
        accessibilityLabel="Fler"
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + 1))}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  value: {
    ...typography.headline,
    color: t.colors.textPrimary,
    minWidth: spacing.xl,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
}));
