// Filter-sheeten (brief 77, designsystem.md §26, wireframes.md §10): helskärm,
// titel "Filter", X stänger utan att ändra något. Sheeten arbetar på en kopia
// av tillståndet: "Visa N produkter" skriver tillbaka, Rensa tömmer kopian.
// Sektioner: Valda filter, Skick (+ skick i klartext, brief 80), Pris, Visa bara, listfilter
// (ordning efter kategori) och Hållbarhet. Ett filter visas bara när det har
// minst två värden; värden med 0 träffar döljs, valda visas alltid.
import { useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { makeStyles, useTheme, typography, fonts, spacing, radius, control, filterList, iconSize, motion } from '../theme';
import { SheetContent, SheetScrollView, useSheet, useSheetInsets } from './Sheet';
import Button from './Button';
import Pill from './Pill';
import Icon from './Icon';
import Toggle from './Toggle';
import RangeSlider from './RangeSlider';
import { haptic } from '../utils/haptic';
import { PRODUCT_COLORS } from '../data/colors';
import { formatPrice } from '../utils/format';
import {
  EMPTY_FILTER_STATE,
  selectedFilters,
  type ConditionChoice,
  type ListFacet,
  type ProductFilterState,
} from '../lib/productFilters';
import { VISIBLE_CONDITION_GRADES, conditionGradeChipLabel, conditionGradeLabel } from '../lib/conditionGrade';
import { useFilterData, type FilterData, type ProductFilters } from '../hooks/useProductFilters';
import { useRetailers } from '../lib/db/hooks';

const FACET_TITLE: Record<ListFacet, string> = {
  sizes: 'Storlek',
  dimensions: 'Mått (cm)',
  colors: 'Färg',
  genders: 'Kön',
  materials: 'Material',
  brands: 'Varumärke',
  retailers: 'Butik',
  styles: 'Stil',
};

/** Öppnar Filter-sheeten för en produktlista. */
export function useFilterSheet() {
  const sheet = useSheet();
  return (filters: ProductFilters) =>
    sheet.open({
      title: 'Filter',
      // Swipe nedåt stänger när listan står på toppen (brief 79, Sheet + SheetScrollView).
      render: () => (
        <FilterSheetBody
          filters={filters}
          onApply={(state) => {
            filters.setState(state);
            sheet.close();
          }}
        />
      ),
    });
}

function FilterSheetBody({ filters, onApply }: { filters: ProductFilters; onApply: (s: ProductFilterState) => void }) {
  const styles = useStyles();
  const [draft, setDraft] = useState<ProductFilterState>(filters.state);
  // Antal och fasetter för utkastet: i telefonen eller från listmotorn (brief 95).
  const data = useFilterData(filters, draft);
  const facets = data.available;
  const count = data.total;
  const retailers = useRetailers().data ?? [];
  const selected = selectedFilters(draft, retailers);

  return (
    <SheetContent
      edgeToEdge
      footer={
        <View style={styles.footer}>
          <Button variant="secondary" disabled={selected.length === 0} onPress={() => setDraft(EMPTY_FILTER_STATE)}>
            Rensa
          </Button>
          <Button disabled={count === 0} onPress={() => onApply(draft)}>
            {count === 0 ? 'Inga träffar' : `Visa ${count} ${count === 1 ? 'produkt' : 'produkter'}`}
          </Button>
        </View>
      }
    >
      <ScrollArea>
        {selected.length > 0 ? (
          <Section title="Valda filter" first>
            <View style={styles.chips}>
              {selected.map((s) => (
                <Pill
                  key={s.key}
                  haptics="selection"
                  accessibilityLabel={`Ta bort ${s.label}`}
                  trailing={(c) => <Icon name="close" color={c} size={filterList.smallIcon} />}
                  onPress={() => setDraft(s.remove(draft))}
                >
                  {s.label}
                </Pill>
              ))}
            </View>
          </Section>
        ) : null}

        {facets.condition ? (
          <ConditionSection draft={draft} setDraft={setDraft} data={data} gradesAvailable={facets.grades} first={selected.length === 0} />
        ) : null}

        {facets.price ? (
          <Section title="Pris" selectedCount={draft.priceMin !== undefined || draft.priceMax !== undefined ? 1 : 0}>
            <PriceRange draft={draft} setDraft={setDraft} bounds={facets.priceBounds} />
          </Section>
        ) : null}

        <Section title="Visa bara" selectedCount={Number(draft.inStock) + Number(draft.onSale)}>
          <ToggleRow label="I lager" value={draft.inStock} onChange={(v) => setDraft({ ...draft, inStock: v })} />
          <ToggleRow label="Nedsatt" value={draft.onSale} onChange={(v) => setDraft({ ...draft, onSale: v })} />
        </Section>

        {facets.lists.map((facet) => (
          <ListSection key={facet} facet={facet} draft={draft} setDraft={setDraft} data={data} />
        ))}

        {facets.sustainability ? (
          <Section title="Hållbarhet" selectedCount={draft.minIndex ? 1 : 0}>
            {([4, 3] as const).map((n) => {
              const on = draft.minIndex === n;
              return (
                <OptionRow
                  key={n}
                  label={`Hållbarhetsindex ${n} eller högre`}
                  count={data.indexCount(n)}
                  selected={on}
                  onPress={() => setDraft({ ...draft, minIndex: on ? undefined : n })}
                />
              );
            })}
          </Section>
        ) : null}
      </ScrollArea>
    </SheetContent>
  );
}

/** Skrollande innehåll; läser sheetens marginaler inuti SheetContent. */
function ScrollArea({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSheetInsets();
  return (
    <SheetScrollView
      contentContainerStyle={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </SheetScrollView>
  );
}

function Section({
  title,
  selectedCount = 0,
  first = false,
  children,
}: {
  title: string;
  selectedCount?: number;
  first?: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.section, !first && styles.sectionDivider]}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
        {selectedCount > 0 ? <Text style={styles.sectionCount}>{` · ${selectedCount}`}</Text> : null}
      </Text>
      <View>{children}</View>
    </View>
  );
}

function ConditionSection({
  draft,
  setDraft,
  data,
  gradesAvailable,
  first,
}: {
  draft: ProductFilterState;
  setDraft: (s: ProductFilterState) => void;
  data: FilterData;
  gradesAvailable: boolean;
  first: boolean;
}) {
  const styles = useStyles();
  const hasNew = draft.condition !== 'used';
  const hasUsed = draft.condition !== 'new';
  // Båda valda som standard; det sista valet går inte att välja bort.
  const toggle = (which: 'new' | 'used') => {
    const on = which === 'new' ? hasNew : hasUsed;
    const other = which === 'new' ? hasUsed : hasNew;
    if (on && !other) return;
    const next: ConditionChoice = on ? (which === 'new' ? 'used' : 'new') : 'all';
    setDraft({ ...draft, condition: next, grades: next === 'new' ? [] : draft.grades });
  };
  return (
    <Section title="Skick" selectedCount={(draft.condition !== 'all' ? 1 : 0) + draft.grades.length} first={first}>
      <OptionRow label="Ny" count={data.conditionCount('new')} selected={hasNew} onPress={() => toggle('new')} />
      <OptionRow
        label="Begagnat"
        count={data.conditionCount('used')}
        selected={hasUsed}
        onPress={() => toggle('used')}
      />
      {hasUsed && gradesAvailable ? (
        <View style={[styles.chips, styles.grades]}>
          {VISIBLE_CONDITION_GRADES.map((g) => {
            const on = draft.grades.includes(g);
            return (
              <Pill
                key={g}
                haptics="selection"
                selected={on}
                accessibilityLabel={conditionGradeChipLabel(g)}
                onPress={() => setDraft({ ...draft, grades: on ? draft.grades.filter((x) => x !== g) : [...draft.grades, g] })}
              >
                {conditionGradeLabel(g)}
              </Pill>
            );
          })}
        </View>
      ) : null}
    </Section>
  );
}

function ListSection({
  facet,
  draft,
  setDraft,
  data,
}: {
  facet: ListFacet;
  draft: ProductFilterState;
  setDraft: (s: ProductFilterState) => void;
  data: FilterData;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const retailers = useRetailers().data ?? [];
  const values = data.values(facet, retailers);
  const chosen = draft[facet] as string[];
  const toggle = (v: string) =>
    setDraft({ ...draft, [facet]: chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v] });
  // Alla värden ger 0 träffar med övriga val: ingen tom sektion.
  if (values.length === 0) return null;

  if (facet === 'sizes' || facet === 'dimensions') {
    // Storlek: alla som pillar i storleksordning. Mått (brief 109): de åtta
    // vanligaste i listan (och de valda), i storleksordning, och "Visa alla (N)"
    // för resten. Värdena kommer redan i storleksordning.
    let shown = values;
    const long = facet === 'dimensions' && values.length > filterList.dimensionsTop;
    if (long && !expanded) {
      const top = new Set(
        [...values]
          .sort((a, b) => (b.total ?? b.count) - (a.total ?? a.count))
          .slice(0, filterList.dimensionsTop)
          .map((v) => v.value),
      );
      shown = values.filter((v) => top.has(v.value) || chosen.includes(v.value));
    }
    return (
      <Section title={FACET_TITLE[facet]} selectedCount={chosen.length}>
        <View style={styles.chips}>
          {shown.map((v) => (
            <Pill key={v.value} haptics="selection" selected={chosen.includes(v.value)} onPress={() => toggle(v.value)}>
              {v.label}
            </Pill>
          ))}
        </View>
        {long && !expanded ? (
          <Pressable
            onPress={() => setExpanded(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}
          >
            <Text style={styles.showAllText}>{`Visa alla (${values.length})`}</Text>
            <Icon name="chevron-down" color={colors.textSecondary} size={filterList.smallIcon} />
          </Pressable>
        ) : null}
      </Section>
    );
  }

  const long = values.length > filterList.showAllAfter + 1;
  const shown = long && !expanded ? values.slice(0, filterList.showAllAfter) : values;
  return (
    <Section title={FACET_TITLE[facet]} selectedCount={chosen.length}>
      {shown.map((v) => (
        <OptionRow
          key={v.value}
          label={v.label}
          count={v.count}
          selected={chosen.includes(v.value)}
          swatch={facet === 'colors' ? PRODUCT_COLORS[v.value] : undefined}
          onPress={() => toggle(v.value)}
        />
      ))}
      {long && !expanded ? (
        <Pressable
          onPress={() => setExpanded(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}
        >
          <Text style={styles.showAllText}>{`Visa alla (${values.length})`}</Text>
          <Icon name="chevron-down" color={colors.textSecondary} size={filterList.smallIcon} />
        </Pressable>
      ) : null}
    </Section>
  );
}

function OptionRow({
  label,
  count,
  selected,
  swatch,
  onPress,
}: {
  label: string;
  count: number;
  selected: boolean;
  swatch?: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => {
        haptic.selection();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${label}, ${count} produkter`}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
    >
      <View style={[styles.check, selected ? styles.checkOn : styles.checkOff]}>
        {selected ? <Icon name="check" color={styles.checkMark.color} size={iconSize.xs + spacing.xs} /> : null}
      </View>
      {swatch ? <View style={[styles.swatch, { backgroundColor: swatch }]} /> : null}
      <Text style={styles.optionLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.optionCount}>{count}</Text>
    </Pressable>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.option}>
      <Text style={styles.optionLabel}>{label}</Text>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

function PriceRange({
  draft,
  setDraft,
  bounds,
}: {
  draft: ProductFilterState;
  setDraft: (s: ProductFilterState) => void;
  bounds: { min: number; max: number };
}) {
  const styles = useStyles();
  const low = draft.priceMin ?? bounds.min;
  const high = draft.priceMax ?? bounds.max;
  const set = (min: number, max: number) =>
    setDraft({
      ...draft,
      priceMin: min <= bounds.min ? undefined : min,
      priceMax: max >= bounds.max ? undefined : max,
    });
  return (
    <View style={styles.price}>
      <View style={styles.priceFields}>
        <PriceField label="Från" value={low} onCommit={(v) => set(Math.min(v, high), high)} />
        <PriceField label="Till" value={high} onCommit={(v) => set(low, Math.max(v, low))} />
      </View>
      <RangeSlider
        min={bounds.min}
        max={bounds.max}
        step={filterList.priceStep}
        low={low}
        high={high}
        onChange={set}
        accessibilityLabel="Pris"
      />
    </View>
  );
}

function PriceField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const styles = useStyles();
  const [text, setText] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const commit = () => {
    const n = Number((text ?? '').replace(/\D/g, ''));
    if (text !== null && Number.isFinite(n)) onCommit(n);
    setText(null);
  };
  return (
    <View style={styles.priceField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.field, focused && styles.fieldFocused]}>
        <TextInput
          value={text ?? formatPrice(value)}
          onChangeText={setText}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            commit();
          }}
          onSubmitEditing={commit}
          keyboardType="number-pad"
          returnKeyType="done"
          accessibilityLabel={`Pris ${label.toLowerCase()}, kronor`}
          selectionColor={styles.fieldInput.color}
          style={styles.fieldInput}
        />
        <Text style={styles.fieldUnit}>kr</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  content: {
    paddingHorizontal: spacing.screenMargin,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  section: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  sectionDivider: {
    paddingTop: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: t.colors.sep,
  },
  sectionTitle: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  sectionCount: {
    color: t.colors.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  grades: {
    marginTop: spacing.sm,
  },
  option: {
    minHeight: filterList.sheetRow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pressed: {
    opacity: motion.pressedOpacity,
  },
  check: {
    width: control.checkSize,
    height: control.checkSize,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOff: {
    borderWidth: 1.5, // lokal linjetjocklek, som Spara i …-listans ring
    borderColor: t.colors.textTertiary,
  },
  checkOn: {
    backgroundColor: t.colors.textPrimary,
  },
  checkMark: {
    color: t.colors.bg,
  },
  swatch: {
    width: filterList.swatch,
    height: filterList.swatch,
    borderRadius: radius.full,
    borderWidth: filterList.swatchBorder,
    borderColor: t.colors.border,
  },
  optionLabel: {
    ...typography.body,
    color: t.colors.textPrimary,
    flex: 1,
  },
  optionCount: {
    ...typography.caption,
    color: t.colors.textTertiary,
  },
  showAll: {
    minHeight: filterList.sheetRow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  showAllText: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  price: {
    gap: spacing.md,
  },
  priceFields: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  priceField: {
    flex: 1,
    gap: spacing.sm,
  },
  fieldLabel: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  field: {
    height: control.fieldHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    borderWidth: 1.5, // lokal linjetjocklek, som fälten i Skapa samling
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  fieldFocused: {
    borderColor: t.colors.textSecondary,
  },
  fieldInput: {
    ...typography.headline,
    fontFamily: fonts.ui400,
    flex: 1,
    color: t.colors.textPrimary,
  },
  fieldUnit: {
    ...typography.body,
    color: t.colors.textTertiary,
  },
}));
