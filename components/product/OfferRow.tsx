import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { makeStyles, useTheme, typography, fonts, spacing, radius, touchTarget, iconSize, motion } from '../../theme';
import { usePressAnimation } from '../../hooks/usePressAnimation';
import { useLongPressMenu } from '../../hooks/useLongPressMenu';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { formatPrice } from '../../utils/format';
import Icon from '../Icon';
import { FactList, type Fact } from './FactList';
import type { ContextMenuItem } from '../ProductContextMenu';

type Props = {
  initial: string;
  name: string;
  /** Under namnet: "skick · prisläge" för begagnat, "Ny · frakt" för nytt. */
  detail: string;
  price: number;
  /** Hårlinje ovanför (alla rader utom den första i gruppen). */
  divider?: boolean;
  /** Köp (höger del): samma go-flöde som förut, öppnas i appen (brief 113). */
  onBuy: () => void;
  /** Den expanderade delen: bara uppgifter som finns, i briefens ordning (sista kan vara "Visa butikens sida"). */
  facts: readonly Fact[];
  /** Långt tryck: Följ/Sluta följa och Visa butikens sida. Tomt = ingen meny. */
  menuItems?: ContextMenuItem[];
};

// Lokala mått enligt referensen: rad minst 64 hög, initialcirkel 36.
const ROW_MIN_HEIGHT = touchTarget + spacing.lg + spacing.xs;
const INITIAL_SIZE = touchTarget - spacing.sm;
/** Köpytan (pris och ikon) är minst två tryckytor bred (brief 113). */
const BUY_MIN_WIDTH = touchTarget * 2;

/**
 * Erbjudanderad på Produktdetalj (brief 13, två tryckytor sedan brief 113, som
 * Prisjakt). Vänster del (initialcirkel, namn med chevron, detaljrad) fäller ut
 * och ihop raden med mer om butiken; höger del (pris och link-external) köper.
 * Ytorna har var sin pressed-färg och ingen synlig skiljelinje. Långt tryck på
 * raden öppnar kontextmenyn (Följ, Visa butikens sida). Flera rader kan vara
 * öppna samtidigt; höjden animeras (Minska rörelse: direkt).
 */
export default function OfferRow({ initial, name, detail, price, divider, onBuy, facts, menuItems = [] }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const expandPress = usePressAnimation(1);
  const buyPress = usePressAnimation(1);
  const reduceMotion = useReduceMotion();
  const [open, setOpen] = useState(false);
  const progress = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const canExpand = facts.length > 0;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    progress.value = reduceMotion
      ? next ? 1 : 0
      : withTiming(next ? 1 : 0, { duration: motion.duration.base, easing: Easing.bezier(...motion.easing) });
  };

  const bodyStyle = useAnimatedStyle(() => ({ height: contentHeight.value * progress.value }));
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.value * 180}deg` }] }));

  const initialCircle = (
    <View style={styles.initial}>
      <Text style={styles.initialText}>{initial}</Text>
    </View>
  );
  const menu = useLongPressMenu({ items: menuItems, radius: radius.full, renderOverlay: () => initialCircle });

  return (
    <View style={divider && styles.divider}>
      <GestureDetector gesture={menu.gesture}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${detail}`}
            accessibilityHint={[canExpand ? (open ? 'Fäller ihop' : 'Visar mer om butiken') : '', menuItems.length ? 'Håll in för fler val' : '']
              .filter(Boolean)
              .join('. ')}
            accessibilityState={canExpand ? { expanded: open } : undefined}
            disabled={!canExpand}
            onPress={toggle}
            onPressIn={expandPress.onPressIn}
            onPressOut={expandPress.onPressOut}
            style={styles.expandArea}
          >
            <Animated.View style={[StyleSheet.absoluteFill, styles.pressed, { opacity: expandPress.progress }]} />
            <View ref={menu.ref} collapsable={false} style={menu.hidden && styles.hidden}>
              {initialCircle}
            </View>
            <View style={styles.middle}>
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                {canExpand ? (
                  <Reanimated.View style={chevronStyle}>
                    <Icon name="chevron-down" color={colors.textSecondary} size={iconSize.chevron} />
                  </Reanimated.View>
                ) : null}
              </View>
              <Text style={styles.detail} numberOfLines={1}>
                {detail}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Köp hos ${name}, ${formatPrice(price)} kronor`}
            accessibilityHint="Öppnar butiken i appen"
            onPress={onBuy}
            onPressIn={buyPress.onPressIn}
            onPressOut={buyPress.onPressOut}
            style={styles.buyArea}
          >
            <Animated.View style={[StyleSheet.absoluteFill, styles.pressed, { opacity: buyPress.progress }]} />
            <Text style={styles.price}>
              {formatPrice(price)}
              <Text style={styles.currency}> kr</Text>
            </Text>
            <Icon name="link-external" color={colors.textSecondary} size={iconSize.chevron} />
          </Pressable>
        </View>
      </GestureDetector>

      {canExpand ? (
        <Reanimated.View
          style={[styles.body, bodyStyle]}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        >
          {/* Innehållet mäts i full höjd; ytan ovanför klipper det. */}
          <View
            style={styles.bodyContent}
            onLayout={(e) => {
              contentHeight.value = e.nativeEvent.layout.height;
            }}
          >
            <FactList facts={facts} inline />
          </View>
        </Reanimated.View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    minHeight: ROW_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.colors.sep,
  },
  pressed: {
    backgroundColor: t.colors.pressed,
  },
  hidden: {
    opacity: 0,
  },
  expandArea: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  buyArea: {
    minWidth: BUY_MIN_WIDTH,
    minHeight: touchTarget,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  initial: {
    width: INITIAL_SIZE,
    height: INITIAL_SIZE,
    borderRadius: radius.full,
    backgroundColor: t.colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    ...typography.label,
    fontFamily: typography.title2.fontFamily,
    color: t.colors.textPrimary,
  },
  middle: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs / 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  name: {
    ...typography.body,
    fontFamily: fonts.ui500,
    color: t.colors.textPrimary,
    flexShrink: 1,
  },
  detail: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  price: {
    ...typography.body,
    fontFamily: fonts.ui600,
    color: t.colors.textPrimary,
  },
  currency: {
    fontSize: typography.caption.fontSize,
  },
  body: {
    overflow: 'hidden',
  },
  // Absolut, så att höjden mäts oberoende av den animerade ytan.
  bodyContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingLeft: spacing.md + INITIAL_SIZE + spacing.md - spacing.lg,
    paddingBottom: spacing.sm,
  },
}));
