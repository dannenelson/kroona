// Resultatraden (brief 77, designsystem.md §26): "N produkter" till vänster,
// sortering och vyväljaren till höger. Sorteringen öppnar en förankrad meny
// (AnchoredMenu) med bock på vald rad. `showCount={false}` när rubriken redan
// visar antalet (Samlings- och Partnerdetalj).
import { useRef, type ComponentRef } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useTheme, typography, spacing, touchTarget, filterList, motion } from '../theme';
import Icon from './Icon';
import SegmentedIcons from './SegmentedIcons';
import { useAnchoredMenu } from './AnchoredMenu';
import { VIEW_MODES, type ViewMode } from '../hooks/useSessionViewMode';
import { sortOptions, type FilterScreen, type SortKey } from '../lib/productFilters';

export const productCountLabel = (n: number) => `${n} ${n === 1 ? 'produkt' : 'produkter'}`;

type Props = {
  count: number;
  showCount?: boolean;
  screen: FilterScreen;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  viewMode: ViewMode;
  onViewMode: (mode: ViewMode) => void;
  style?: StyleProp<ViewStyle>;
};

export default function ResultBar({ count, showCount = true, screen, sort, onSort, viewMode, onViewMode, style }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const menu = useAnchoredMenu();
  const sortRef = useRef<ComponentRef<typeof View>>(null);
  const options = sortOptions(screen);
  const current = options.find((o) => o.key === sort) ?? options[0];

  const openSort = () =>
    sortRef.current?.measureInWindow((x, y, width, height) =>
      menu.open({
        anchor: { x, y, width, height },
        items: options.map((o) => ({ label: o.label, checked: o.key === sort, onPress: () => onSort(o.key) })),
      }),
    );

  return (
    <View style={[styles.bar, style]}>
      {showCount ? (
        <Text style={styles.count} accessibilityLiveRegion="polite">
          {productCountLabel(count)}
        </Text>
      ) : (
        <View />
      )}
      <View style={styles.right}>
        <Pressable
          ref={sortRef}
          onPress={openSort}
          accessibilityRole="button"
          accessibilityLabel={`Sortering: ${current.label}`}
          style={({ pressed }) => [styles.sort, pressed && styles.pressed]}
        >
          <Text style={styles.sortLabel}>{current.label}</Text>
          <Icon name="sorting" color={colors.textSecondary} size={filterList.icon} />
        </Pressable>
        <SegmentedIcons items={VIEW_MODES} selected={viewMode} onSelect={onViewMode} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    height: filterList.resultBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenMargin,
  },
  count: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  sort: {
    height: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pressed: {
    opacity: motion.pressedOpacity,
  },
  sortLabel: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
}));
