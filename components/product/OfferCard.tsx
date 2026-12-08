import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { makeStyles, useTheme, typography, fonts, spacing, radius, touchTarget, iconSize, motion, offerRow, overlay, logo } from '../../theme';
import { usePressAnimation } from '../../hooks/usePressAnimation';
import { useLongPressMenu } from '../../hooks/useLongPressMenu';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useSvg } from '../../lib/db/hooks';
import { LOGO_ASPECT, RETAILER_LOGO_FILL, isWhiteLogo } from '../../lib/db/logos';
import { formatPrice } from '../../utils/format';
import Icon, { type IconName } from '../Icon';
import { useBrandLogoUrl } from '../BrandLogo';
import { logoFromUrl } from '../RemoteLogo';
import type { ContextMenuItem } from '../ProductContextMenu';

/** En signal under logotypen. `key` efter typ, inte text: två signaler kan ha samma text (betyg 4,2 och index 4,2). */
export type OfferSignal = { key: 'rating' | 'index' | 'used' | 'condition' | 'auction'; icon?: IconName; text: string };

/** En rad i den utfällda listan: ikon och text; tryckbar (t.ex. "Så räknar vi") med chevron. `key` efter typ, inte text. */
export type OfferDetail = { key: 'shipping' | 'stock' | 'rating' | 'sustainability'; icon: IconName; text: string; onPress?: () => void; hint?: string };

type Props = {
  retailerId?: string;
  /** Butikens eller tjänstens namn: på plattan när logotyp saknas, i etiketter och navigeringsraden. */
  name: string;
  /** Små signaler under logotypen, i samma ordning på alla kort. Tomt: ingen rad. */
  signals: readonly OfferSignal[];
  /** Priset som visas (med frakt när "Inkl. frakt" är på, brief 115). */
  price: number;
  /** Lagervarning under priset ("Slut i lager", "Få kvar"): står först och vinner (brief 116). */
  stockNote?: string;
  /** Frakten under priset ("Fri frakt", "Frakt 49 kr", "+ frakt"), efter lagret när den ryms. */
  shippingNote?: string;
  /** Köp: tryck var som helst på kortet utom chevron-knappen (go-flödet, webbläsare i appen). */
  onBuy: () => void;
  /** Den utfällda listan: bara det som har data. */
  details: readonly OfferDetail[];
  /** Navigeringsraden "<Butik> i Kroona ›" sist i den utfällda delen. */
  onOpenPage?: () => void;
  /** Långt tryck: Följ/Sluta följa och Visa butikens sida. Tomt = ingen meny. */
  menuItems?: ContextMenuItem[];
};

const HIT = (touchTarget - offerRow.expand) / 2;
/** Logotypens längsta sida på plattan: `logo.plateShare` av plattans höjd gånger proportionen. */
const LOGO_BOX = offerRow.plateHeight * logo.plateShare * LOGO_ASPECT;

/**
 * Logotypplattan (brief 117): 112 × 40, ljus i båda lägena med logotypen i
 * mörk variant; i ljust läge en hårlinje så att den inte smälter in i kortet.
 * Vita logotyper står kvar på den mörka plattan. Saknas logotyp: namnet i
 * versaler (`label` 600) på den ljusa plattan.
 */
function LogoPlate({ retailerId, name }: { retailerId?: string; name: string }) {
  const styles = useStyles();
  const { scheme } = useTheme();
  const url = useBrandLogoUrl(retailerId);
  const xml = useSvg(url).data;
  const Logo = logoFromUrl(url);
  const dark = isWhiteLogo(xml);
  const w = Math.min(offerRow.plateWidth, LOGO_BOX / (RETAILER_LOGO_FILL[retailerId ?? ''] ?? 1));
  return (
    <View style={[styles.plate, dark ? styles.plateDark : styles.plateLight, !dark && scheme === 'light' && styles.plateEdge]}>
      {Logo ? (
        <Logo width={w} height={w / LOGO_ASPECT} />
      ) : (
        <Text style={styles.plateName} numberOfLines={1}>
          {name.toUpperCase()}
        </Text>
      )}
    </View>
  );
}

/**
 * Butikskortet på Produktdetalj (brief 117, enligt canvasen "Kroona –
 * butiksraden på Produktdetalj"; lager, sortering och "Inkl. frakt" från
 * brief 115–116). Ett eget kort per erbjudande. Rad 1: chevron-knappen,
 * logotypplattan och priset med link-external. Rad 2: signalerna under plattan
 * och frakt/lager högerställt under priset. Hela kortet köper utom
 * chevron-knappen. Utfällt: en lista med ikon och text (bara det som har data)
 * och sist navigeringsraden "<Butik> i Kroona ›". Höjden animeras (Minska
 * rörelse: direkt).
 */
export default function OfferCard({
  retailerId,
  name,
  signals,
  price,
  stockNote,
  shippingNote,
  onBuy,
  details,
  onOpenPage,
  menuItems = [],
}: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const cardPress = usePressAnimation(1);
  const expandPress = usePressAnimation(1);
  const pagePress = usePressAnimation(1);
  const reduceMotion = useReduceMotion();
  const [open, setOpen] = useState(false);
  const progress = useSharedValue(0);
  const contentHeight = useSharedValue(0);

  // Lager före frakt (brief 116): båda på en rad när de ryms inom
  // `offerRow.noteMaxWidth` (mäts med en dold rad), annars bara lagret.
  const bothNote = stockNote && shippingNote ? `${stockNote} · ${shippingNote}` : undefined;
  const [bothFit, setBothFit] = useState(false);
  const priceNote = bothNote && bothFit ? bothNote : (stockNote ?? shippingNote);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    progress.value = reduceMotion
      ? next ? 1 : 0
      : withTiming(next ? 1 : 0, { duration: motion.duration.base, easing: Easing.bezier(...motion.easing) });
  };

  const bodyStyle = useAnimatedStyle(() => ({ height: contentHeight.value * progress.value }));
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.value * 180}deg` }] }));

  const plate = <LogoPlate retailerId={retailerId} name={name} />;
  const menu = useLongPressMenu({ items: menuItems, radius: radius.tile, renderOverlay: () => plate });
  const priceText = `${formatPrice(price)} kronor`;

  return (
    <View style={styles.card}>
      <GestureDetector gesture={menu.gesture}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Köp hos ${name}, ${priceText}${[stockNote, shippingNote].filter(Boolean).map((n) => `, ${n}`).join('')}`}
          accessibilityHint={['Öppnar butiken i appen', menuItems.length ? 'Håll in för fler val' : ''].filter(Boolean).join('. ')}
          onPress={onBuy}
          onPressIn={cardPress.onPressIn}
          onPressOut={cardPress.onPressOut}
          style={styles.head}
        >
          <Animated.View style={[StyleSheet.absoluteFill, styles.pressed, { opacity: cardPress.progress }]} />
          {/* Rad 1: chevron, platta och pris, centrerade i höjd. */}
          <View style={styles.line1}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={open ? `Visa mindre om ${name}` : `Visa mer om ${name}`}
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
            <View ref={menu.ref} collapsable={false} style={menu.hidden && styles.hidden}>
              {plate}
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.price}>
                {formatPrice(price)}
                <Text style={styles.currency}> kr</Text>
              </Text>
              <Icon name="link-external" color={colors.textSecondary} size={offerRow.linkIcon} />
            </View>
          </View>
          {/* Rad 2: signalerna under plattan, frakt/lager under priset, samma baslinje. */}
          {(signals.length > 0 || priceNote) && (
            <View style={styles.line2}>
              <View style={styles.signals}>
                {signals.map((s) => (
                  <View key={s.key} style={styles.signal}>
                    {s.icon ? <Icon name={s.icon} color={colors.textSecondary} size={offerRow.signalIcon} /> : null}
                    <Text style={styles.small} numberOfLines={1}>
                      {s.text}
                    </Text>
                  </View>
                ))}
              </View>
              <View>
                {bothNote ? (
                  <View style={styles.measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <Text style={styles.small} onTextLayout={(e) => setBothFit(e.nativeEvent.lines.length === 1)}>
                      {bothNote}
                    </Text>
                  </View>
                ) : null}
                {priceNote ? (
                  <Text style={styles.small} numberOfLines={1}>
                    {priceNote}
                  </Text>
                ) : null}
              </View>
            </View>
          )}
          {/* Plats för pristrend ("Lägre än vanligt") när prishistorik finns. */}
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
          {details.length > 0 && (
            <View style={styles.details}>
              {details.map((d) => {
                const row = (
                  <>
                    <Icon name={d.icon} color={colors.textSecondary} size={offerRow.detailIcon} />
                    <Text style={styles.detailText}>{d.text}</Text>
                    {d.onPress ? <Icon name="chevron-right" color={colors.textTertiary} size={iconSize.chevron} /> : null}
                  </>
                );
                return d.onPress ? (
                  <Pressable
                    key={d.key}
                    accessibilityRole="button"
                    accessibilityLabel={d.text}
                    accessibilityHint={d.hint}
                    onPress={d.onPress}
                    style={({ pressed }) => [styles.detail, pressed && styles.detailPressed]}
                  >
                    {row}
                  </Pressable>
                ) : (
                  <View key={d.key} style={styles.detail}>
                    {row}
                  </View>
                );
              })}
            </View>
          )}
          {onOpenPage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name} i Kroona`}
              accessibilityHint={`Öppnar ${name}s sida`}
              onPress={onOpenPage}
              onPressIn={pagePress.onPressIn}
              onPressOut={pagePress.onPressOut}
              style={styles.pageRow}
            >
              <Animated.View style={[StyleSheet.absoluteFill, styles.pressed, { opacity: pagePress.progress }]} />
              <Text style={styles.pageText}>{`${name} i Kroona`}</Text>
              <Icon name="chevron-right" color={colors.textSecondary} size={iconSize.chevron} />
            </Pressable>
          ) : null}
        </View>
      </Reanimated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Eget kort per erbjudande: `surface`, `radius.card`, ingen kant.
  card: {
    backgroundColor: t.colors.surface,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  head: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  pressed: {
    backgroundColor: t.colors.pressed,
  },
  hidden: {
    opacity: 0,
  },
  line1: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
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
  plate: {
    width: offerRow.plateWidth,
    height: offerRow.plateHeight,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
  },
  plateLight: {
    backgroundColor: overlay.logoPlateLight,
  },
  plateDark: {
    backgroundColor: overlay.logoPlate,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: overlay.logoPlateEdge,
  },
  // Ljust läge: hårlinje så att den ljusa plattan inte smälter in i kortet.
  plateEdge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
  },
  plateName: {
    ...typography.label,
    fontFamily: fonts.ui600,
    color: overlay.logoPlateInk,
  },
  priceRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  price: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  currency: {
    fontSize: typography.caption.fontSize,
  },
  // Rad 2 börjar under plattan (efter chevron-knappen och mellanrummet).
  line2: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingLeft: offerRow.expand + spacing.md,
  },
  signals: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    overflow: 'hidden',
  },
  signal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  small: {
    ...typography.caption,
    color: t.colors.textSecondary,
    flexShrink: 1,
  },
  // Dold mätrad: lika bred som det högsta som får stå under priset.
  measure: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: offerRow.noteMaxWidth,
    opacity: 0,
  },
  body: {
    overflow: 'hidden',
  },
  // Absolut, så att höjden mäts oberoende av den animerade ytan. Listan börjar
  // vid kortets vänsterkant (padding 16), utan rubriker och indrag.
  bodyContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
  },
  details: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.colors.sep,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  detail: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  detailPressed: {
    opacity: motion.pressedOpacity,
  },
  detailText: {
    ...typography.bodySmall,
    color: t.colors.textPrimary,
    flex: 1,
  },
  pageRow: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.colors.sep,
    marginBottom: spacing.xs,
  },
  pageText: {
    ...typography.bodySmall,
    fontFamily: fonts.ui500,
    color: t.colors.textPrimary,
  },
}));
