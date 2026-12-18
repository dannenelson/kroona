import type { ComponentProps } from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme, spacing, radius, touchTarget } from '../theme';
import IconButton from './IconButton';
import Glass, { type GlassTone } from './Glass';

export type TopBarAction = Pick<
  ComponentProps<typeof IconButton>,
  'name' | 'accessibilityLabel' | 'onPress' | 'selected' | 'disabled'
>;

type Props = {
  /** Vänster slot: alltid navigation (tillbaka eller meny). */
  left: TopBarAction;
  /** Höger slot: 0–2 kontextåtgärder. Två åtgärder delar en glaskapsel. */
  right?: readonly [] | readonly [TopBarAction] | readonly [TopBarAction, TopBarAction];
  /** Egen rund knapp till vänster om höger slot (inte i kapseln), t.ex. Dela på
   *  en egen önskelista (rättelse efter brief 137). Högerknappens plats ändras inte. */
  rightExtra?: TopBarAction;
  /** 'photo' när baren ligger på foto: fast mörkt glas och vita ikoner i båda teman. */
  tone?: GlassTone;
  style?: StyleProp<ViewStyle>;
};

/**
 * Var den högra (ensamma) knappen ligger på skärmen, för menyer förankrade vid
 * den (AnchoredMenu, brief 70): skärmmarginal, spacing.sm under safe area, 44 × 44.
 */
export function topBarRightAnchor(screenWidth: number, safeTop: number) {
  return {
    x: screenWidth - spacing.screenMargin - touchTarget,
    y: safeTop + spacing.sm,
    width: touchTarget,
    height: touchTarget,
  };
}

/**
 * Delad toppbar (designsystem.md §8). Fast struktur: navigation till vänster,
 * 0–2 åtgärder till höger, glasbehandling enligt design.md §3.
 * Safe area hanteras av skärmen som placerar baren.
 */
export default function TopBar({ left, right = [], rightExtra, tone = 'theme', style }: Props) {
  const { shadows } = useTheme();
  return (
    <View style={[styles.bar, style]}>
      <IconButton {...left} tone={tone} />
      {rightExtra ? (
        <View style={styles.rightGroup}>
          <IconButton {...rightExtra} tone={tone} />
          {right.length === 1 && <IconButton {...right[0]} tone={tone} />}
        </View>
      ) : null}
      {!rightExtra && right.length === 1 && <IconButton {...right[0]} tone={tone} />}
      {right.length === 2 && (
        // Samma subtila skugga som glasknapparna, på ett yttre lager (Glass klipper).
        <View style={[styles.capsuleShadow, { boxShadow: shadows.glassButton }]}>
          <Glass tone={tone} style={styles.capsule}>
            {right.map((action) => (
              <IconButton key={action.accessibilityLabel} {...action} tone={tone} variant="bare" />
            ))}
          </Glass>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.sm,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  capsuleShadow: {
    borderRadius: radius.full,
  },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.full,
  },
});
