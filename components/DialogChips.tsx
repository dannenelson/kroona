// Dialogens tolkning (brief 77, designsystem.md §26): rad över filterraden i
// Sökresultat när man kommer från dialogen. `stars` 16 och chips 28 höga
// (`surface`, 1 px `border`, `label` `textSecondary`). Chipsen går inte att ta
// bort. Raden skrollar i sidled (brief 78), och tryck på ett chip eller på
// stjärnan öppnar dialogen där man var. Fas 0: bara visuellt.
import { Pressable, ScrollView, Text } from 'react-native';
import { makeStyles, useTheme, typography, spacing, radius, filterList, motion, touchTarget } from '../theme';
import Icon from './Icon';

export default function DialogChips({ chips, onPress }: { chips: string[]; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const label = `Dialogens tolkning: ${chips.join(', ').toLowerCase()}. Öppna dialogen för att ändra.`;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={(touchTarget - filterList.dialogChipHeight) / 2}
        style={({ pressed }) => [styles.star, pressed && styles.pressed]}
      >
        <Icon name="stars" color={colors.textSecondary} size={filterList.icon} />
      </Pressable>
      {chips.map((c) => (
        <Pressable
          key={c}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${c}. Öppna dialogen för att ändra.`}
          hitSlop={{ top: (touchTarget - filterList.dialogChipHeight) / 2, bottom: (touchTarget - filterList.dialogChipHeight) / 2 }}
          style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
        >
          <Text style={styles.chipText}>{c}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.screenMargin,
  },
  star: {
    height: filterList.dialogChipHeight,
    justifyContent: 'center',
  },
  pressed: {
    opacity: motion.pressedOpacity,
  },
  chip: {
    height: filterList.dialogChipHeight,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  chipText: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
}));
