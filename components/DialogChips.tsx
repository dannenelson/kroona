// Dialogens tolkning (brief 77, designsystem.md §26): rad över filterraden i
// Sökresultat när man kommer från dialogen. `stars` 16 och chips 28 höga
// (`surface`, 1 px `border`, `label` `textSecondary`). Chipsen går inte att ta
// bort; hela raden är tryckbar och öppnar dialogen där man var. Fas 0: bara visuellt.
import { Pressable, ScrollView, Text, View } from 'react-native';
import { makeStyles, useTheme, typography, spacing, radius, filterList, motion } from '../theme';
import Icon from './Icon';

export default function DialogChips({ chips, onPress }: { chips: string[]; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Dialogens tolkning: ${chips.join(', ').toLowerCase()}. Öppna dialogen för att ändra.`}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} pointerEvents="box-only">
        <Icon name="stars" color={colors.textSecondary} size={filterList.icon} />
        {chips.map((c) => (
          <View key={c} style={styles.chip}>
            <Text style={styles.chipText}>{c}</Text>
          </View>
        ))}
      </ScrollView>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.screenMargin,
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
