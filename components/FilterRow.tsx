// Filterraden (brief 77, designsystem.md §26, wireframes.md §10): en rad som
// rullar i sidled. Först Filter-pillen (vald med antalsmärke när filter är
// valda), sedan valda värden som inte är snabbval, sedan snabbvalen. Inga ×:
// tryck väljer eller avmarkerar, vald = inverterad. Delar tillstånd med sheeten.
import { ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { spacing } from '../theme';
import Pill from './Pill';
import CountBadge from './CountBadge';
import { selectedFilters } from '../lib/productFilters';
import { useRetailers } from '../lib/db/hooks';
import type { ProductFilters } from '../hooks/useProductFilters';

export function FilterButton({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pill
      size="filter"
      haptics="selection"
      icon="filter"
      selected={count > 0}
      trailing={count > 0 ? () => <CountBadge count={count} /> : undefined}
      accessibilityLabel={count > 0 ? `Filter, ${count} valda` : 'Filter'}
      onPress={onPress}
    >
      Filter
    </Pill>
  );
}

type Props = {
  filters: ProductFilters;
  onOpenFilter: () => void;
  /** Snabbval först, direkt efter Filter (brief 137: Ledig i en delad önskelista). Ligger utanför filtertillståndet. */
  leadingPills?: { key: string; label: string; selected: boolean; onPress: () => void }[];
  style?: StyleProp<ViewStyle>;
};

export default function FilterRow({ filters, onOpenFilter, leadingPills = [], style }: Props) {
  const { state, setState, picks } = filters;
  // Butikernas namn till pillarna kommer från lib/db (brief 87).
  const retailers = useRetailers().data ?? [];
  const selected = selectedFilters(state, retailers);
  const pickKeys = new Set(picks.map((p) => p.key));
  const extra = selected.filter((s) => !pickKeys.has(s.key));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={[styles.scroll, style]}>
      <FilterButton count={selected.length} onPress={onOpenFilter} />
      {leadingPills.map((p) => (
        <Pill key={p.key} size="filter" haptics="selection" selected={p.selected} onPress={p.onPress}>
          {p.label}
        </Pill>
      ))}
      {extra.map((s) => (
        <Pill key={s.key} size="filter" haptics="selection" selected onPress={() => setState(s.remove(state))}>
          {s.label}
        </Pill>
      ))}
      {picks.map((p) => (
        <Pill key={p.key} size="filter" haptics="selection" selected={p.selected(state)} onPress={() => setState(p.toggle(state))}>
          {p.label}
        </Pill>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  row: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.sm,
  },
});
