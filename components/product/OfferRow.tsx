import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { makeStyles, useTheme, typography, fonts, spacing, radius, touchTarget, iconSize, motion, offerRow } from '../../theme';
import { usePressAnimation } from '../../hooks/usePressAnimation';
import { useLongPressMenu } from '../../hooks/useLongPressMenu';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { formatPrice } from '../../utils/format';
import Icon, { type IconName } from '../Icon';
import BrandLogo, { useBrandLogoUrl } from '../BrandLogo';
import Button from '../Button';
import { FactList, type Fact } from './FactList';
import type { ContextMenuItem } from '../ProductContextMenu';

/** En signal under logotypen: butiksbetyg, hållbarhetsindex, Begagnat, skick. */
export type OfferSignal = { icon?: IconName; text: string };

type Props = {
  retailerId?: string;
  /** Butikens eller tjänstens namn: i texten när logotyp saknas, i etiketter och knappen. */
  name: string;
  /** Små signaler under logotypen, i samma ordning på alla rader. Tomt: ingen rad. */
  signals: readonly OfferSignal[];
  /** Priset som visas (med frakt när "Inkl. frakt" är på, brief 115 del 2). */
  price: number;
  /** Lagervarning under priset ("Slut i lager", "Få kvar"): står först och vinner (brief 116). */
  stockNote?: string;
  /** Frakten under priset ("Fri frakt", "Frakt 49 kr", "+ frakt"), efter lagret när den ryms. */
  shippingNote?: string;
  /** Faktaraden för frakten, först i den utfällda delen när frakten inte ryms under priset. */
  shippingFact?: Fact;
  /** Hårlinje ovanför (alla rader utom den första i gruppen). */
  divider?: boolean;
  /** Köp: hela raden och knappen "Till <butik>" (go-flödet, webbläsare i appen). */
  onBuy: () => void;
  /** Den utfällda delen: bara uppgifter som finns och inte syns i raden. */
  facts: readonly Fact[];
  /** Långt tryck: Följ/Sluta följa och Visa butikens sida. Tomt = ingen meny. */
  menuItems?: ContextMenuItem[];
};

const HIT = (touchTarget - offerRow.expand) / 2;

/**
 * Erbjudanderad på Produktdetalj (brief 115, ersätter uppbyggnaden från 113).
 * Det primära är att gå till butiken: hela raden köper. Den lilla runda
 * knappen till vänster fäller ut och ihop raden (chevronen vrids 180°).
 * Butiken visas med logotypen på en platta (namnet i text när logotyp saknas),
 * under den små neutrala signaler. Till höger priset med link-external och
 * frakten eller lagret under. Den utfällda delen har bara det som har data,
 * sist knappen "Till <butik>". Höjden animeras (Minska rörelse: direkt).
 */
export default function OfferRow({
  retailerId,
  name,
  signals,
  price,
  stockNote,
  shippingNote,
  shippingFact,
  divider,
  onBuy,
  facts: rowFacts,
  menuItems = [],
}: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const rowPress = usePressAnimation(1);
  const expandPress = usePressAnimation(1);
  const reduceMotion = useReduceMotion();
  const hasLogo = !!useBrandLogoUrl(retailerId);
  const [open, setOpen] = useState(false);
  // Lager före frakt (brief 116): båda på en rad när de ryms inom
  // `offerRow.noteMaxWidth` (mäts med en dold rad), annars bara lagret och
  // frakten i den utfällda delen. Tills mätningen är klar: bara lagret.
  const bothNote = stockNote && shippingNote ? `${stockNote} · ${shippingNote}` : undefined;
  const [bothFit, setBothFit] = useState(false);
  const shippingShown = !!shippingNote && (!stockNote || bothFit);
  const priceNote = bothNote && bothFit ? bothNote : (stockNote ?? shippingNote);
  const facts = shippingFact && !shippingShown ? [shippingFact, ...rowFacts] : rowFacts;
  const progress = useSharedValue(0);
  const contentHeight = useSharedValue(0);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    progress.value = reduceMotion
      ? next ? 1 : 0
      : withTiming(next ? 1 : 0, { duration: motion.duration.base, easing: Easing.bezier(...motion.easing) });
  };

  const bodyStyle = useAnimatedStyle(() => ({ height: contentHeight.value * progress.value }));
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.value * 180}deg` }] }));

  const identity = hasLogo ? (
    <BrandLogo retailerId={retailerId} size={offerRow.logoWidth} shape="plate" />
  ) : (
    <Text style={styles.name} numberOfLines={1}>
      {name}
    </Text>
  );
  const menu = useLongPressMenu({ items: menuItems, radius: radius.control, renderOverlay: () => identity });
  const priceText = `${formatPrice(price)} kronor`;

  return (
    <View style={divider && styles.divider}>
      <GestureDetector gesture={menu.gesture}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Köp hos ${name}, ${priceText}${[stockNote, shippingNote].filter(Boolean).map((n) => `, ${n}`).join('')}`}
          accessibilityHint={['Öppnar butiken i appen', menuItems.length ? 'Håll in för fler val' : ''].filter(Boolean).join('. ')}
          onPress={onBuy}
          onPressIn={rowPress.onPressIn}
          onPressOut={rowPress.onPressOut}
          style={styles.row}
        >
          <Animated.View style={[StyleSheet.absoluteFill, styles.pressed, { opacity: rowPress.progress }]} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Visa mer om ${name}`}
            accessibilityState={{ expanded: open }}
            hitSlop={HIT}
            onPress={toggle}
            onPressIn={expandPress.onPressIn}
            onPressOut={expandPress.onPressOut}
            style={styles.expand}
          >
            <Animated.View style={[StyleSheet.absoluteFill, styles.expandPressed, { opacity: expandPress.progress }]} />
            <Reanimated.View style={chevronStyle}>
              <Icon name="chevron-down" color={colors.textSecondary} size={iconSize.chevron} />
            </Reanimated.View>
          </Pressable>
          <View style={styles.middle}>
            <View ref={menu.ref} collapsable={false} style={[styles.identity, menu.hidden && styles.hidden]}>
              {identity}
            </View>
            {signals.length > 0 && (
              <View style={styles.signals}>
                {signals.map((s) => (
                  <View key={s.text} style={styles.signal}>
                    {s.icon ? <Icon name={s.icon} color={colors.textSecondary} size={offerRow.signalIcon} /> : null}
                    <Text style={styles.signalText} numberOfLines={1}>
                      {s.text}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            {/* Plats för pristrend ("Lägre än vanligt") när prishistorik finns. */}
          </View>
          <View style={styles.right}>
            <View style={styles.priceRow}>
              <Text style={styles.price}>
                {formatPrice(price)}
                <Text style={styles.currency}> kr</Text>
              </Text>
              <Icon name="link-external" color={colors.textSecondary} size={offerRow.linkIcon} />
            </View>
            {bothNote ? (
              <View style={styles.measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Text style={styles.priceNote} onTextLayout={(e) => setBothFit(e.nativeEvent.lines.length === 1)}>
                  {bothNote}
                </Text>
              </View>
            ) : null}
            {priceNote ? (
              <Text style={styles.priceNote} numberOfLines={1}>
                {priceNote}
              </Text>
            ) : null}
          </View>
        </Pressable>
      </GestureDetector>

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
          <View style={styles.cta}>
            <Button onPress={onBuy}>{`Till ${name}`}</Button>
          </View>
        </View>
      </Reanimated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    minHeight: touchTarget + spacing.lg + spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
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
  expand: {
    width: offerRow.expand,
    height: offerRow.expand,
    borderRadius: radius.full,
    backgroundColor: t.colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  expandPressed: {
    backgroundColor: t.colors.pressed,
  },
  middle: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  identity: {
    alignSelf: 'flex-start',
  },
  name: {
    ...typography.body,
    fontFamily: fonts.ui500,
    color: t.colors.textPrimary,
  },
  signals: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    overflow: 'hidden',
  },
  signal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs / 2,
    flexShrink: 1,
  },
  signalText: {
    ...typography.caption,
    color: t.colors.textSecondary,
    flexShrink: 1,
  },
  right: {
    alignItems: 'flex-end',
    gap: spacing.xs / 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  price: {
    ...typography.body,
    fontFamily: fonts.ui600,
    color: t.colors.textPrimary,
  },
  currency: {
    fontSize: typography.caption.fontSize,
  },
  // Dold mätrad: lika bred som det högsta som får stå under priset.
  measure: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: offerRow.noteMaxWidth,
    opacity: 0,
  },
  priceNote: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  body: {
    overflow: 'hidden',
  },
  // Absolut, så att höjden mäts oberoende av den animerade ytan. Faktaraderna
  // linjerar med logotypen (FactList inline har egen vänsterluft spacing.lg).
  bodyContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingLeft: spacing.md + offerRow.expand + spacing.md - spacing.lg,
    paddingBottom: spacing.md,
  },
  cta: {
    alignItems: 'flex-start',
    paddingLeft: spacing.lg,
    paddingTop: spacing.sm,
  },
}));
