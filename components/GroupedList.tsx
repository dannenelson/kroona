// Grupperade listor i profilpanelen (brief 64, 135): platta rader direkt på
// panelens yta, minst 52 höga, utan egen grupp-yta och utan hårlinjer. Valfri
// sektionsrubrik ovanför.
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles, useTheme, typography, fonts, spacing, touchTarget, iconSize } from '../theme';
import Icon, { type IconName } from './Icon';
import CountDot from './CountDot';

/** En grupp rader, med valfri rubrik ("Utseende", "Notiser" …) och hjälptext under (brief 91). */
export function GroupedSection({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View>{children}</View>
      {footer ? <Text style={styles.sectionFooter}>{footer}</Text> : null}
    </View>
  );
}

type RowProps = {
  label: string;
  /** Ikon 20 till vänster. */
  icon?: IconName;
  /** Värde till höger (t.ex. versionsnummer). */
  value?: string;
  /** Eget element till höger (växel, segmentkontroll). */
  trailing?: ReactNode;
  /** Tryckbar rad med chevron till höger. */
  onPress?: () => void;
  /** Hjälptext under etiketten (`caption`, `textSecondary`), brief 141. */
  hint?: string;
  /**
   * Valrad (brief 142): ett av flera alternativ. Bock till höger när vald, ingen
   * chevron; läses som en radioknapp. Kräver `onPress`.
   */
  selected?: boolean;
  /** Antal som väntar (brief 144b): röd siffra före chevron, inget vid 0. */
  badge?: number;
};

/** En rad: ikon, text, och till höger värde, eget element eller chevron (tryckbar). */
export function GroupedRow({ label, icon, value, trailing, onPress, hint, selected, badge = 0 }: RowProps) {
  const choice = selected !== undefined;
  const styles = useStyles();
  const { colors } = useTheme();
  const labelText = (
    <Text style={[styles.label, !hint && (value ? styles.labelWithValue : styles.labelFill)]} numberOfLines={1}>
      {label}
    </Text>
  );
  const content = (
    <>
      {icon ? <Icon name={icon} color={colors.textPrimary} size={iconSize.md} /> : null}
      {hint ? (
        // Etiketten och hjälptexten under, i en kolumn som tar platsen.
        <View style={styles.labelColumn}>
          {labelText}
          <Text style={styles.hint}>{hint}</Text>
        </View>
      ) : (
        labelText
      )}
      {value ? (
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {badge > 0 ? <CountDot count={badge} /> : null}
      {trailing}
      {choice ? (
        // Lika bred plats med eller utan bock, så att etiketterna inte flyttar sig.
        <View style={styles.check}>{selected ? <Icon name="check" color={colors.textPrimary} size={iconSize.md} /> : null}</View>
      ) : onPress ? (
        <Icon name="chevron-right" color={colors.textTertiary} size={iconSize.chevron} />
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole={choice ? 'radio' : 'button'}
      accessibilityState={choice ? { checked: selected } : undefined}
      accessibilityLabel={[label, value, badge > 0 ? `${badge} nya` : null].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  section: {
    gap: spacing.xs,
  },
  sectionTitle: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
  sectionFooter: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
  row: {
    minHeight: touchTarget + spacing.sm,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pressed: {
    backgroundColor: t.colors.pressed,
  },
  label: {
    ...typography.headline,
    fontFamily: fonts.ui400,
    color: t.colors.textPrimary,
  },
  labelFill: {
    flex: 1,
  },
  // Etiketten syns hel; ett långt värde (visningsnamnet, brief 134) kortas.
  labelWithValue: {
    flexGrow: 1,
  },
  check: {
    width: iconSize.md,
    alignItems: 'center',
  },
  labelColumn: {
    flex: 1,
  },
  hint: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  value: {
    ...typography.body,
    flexShrink: 1,
    color: t.colors.textSecondary,
  },
}));
