import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { makeStyles, useTheme, typography, fonts, spacing, radius, touchTarget, iconSize, motion, offerRow, logo } from '../../theme';
import { plateTarget } from '../../lib/logoLayout';
import { usePressAnimation } from '../../hooks/usePressAnimation';
import { useLongPressMenu } from '../../hooks/useLongPressMenu';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { formatPrice } from '../../utils/format';
import Icon, { type IconName } from '../Icon';
import BrandLogo from '../BrandLogo';
import type { ContextMenuItem } from '../ProductContextMenu';

/** En signal under logotypen: bara butiksbetyg och hållbarhetsindex (brief 119). `key` efter typ, inte text: två signaler kan ha samma text (betyg 4,2 och index 4,2). */
export type OfferSignal = { key: 'rating' | 'index'; icon?: IconName; text: string };

/** Information under priset efter lagret, i ordningen begagnat · skick · auktion · frakt (brief 119). `key` efter typ. */
export type OfferNote = { key: 'used' | 'condition' | 'auction' | 'shipping'; text: string };

/** En rad i den utfällda listan: ikon och text; tryckbar (t.ex. "Så räknar vi") med chevron. `key` efter typ, inte text. */
export type OfferDetail = { key: 'shipping' | 'stock' | 'rating' | 'sustainability'; icon: IconName; text: string; onPress?: () => void; hint?: string };

type Props = {
  retailerId?: string;
  /** Butikens eller tjänstens namn: i stället för logotypen när den saknas, i etiketter och navigeringsraden. */
  name: string;
  /** Butiksbetyg och hållbarhetsindex under logotypen, med " · " emellan. Tomt: ingen rad. */
  signals: readonly OfferSignal[];
  /** Priset som visas (med frakt när "Inkl. frakt" är på, brief 115). */
  price: number;
  /** Lagervarning ("Slut i lager", "Få kvar"): först i informationsraden och behålls alltid (brief 116). */
  stockNote?: string;
  /** Resten av informationsraden under priset, efter lagret; kortas med ellipsis när den inte ryms. */
  notes: readonly OfferNote[];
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
/** Logotypens optiska yta i båda lägena: samma som på plattan 112 × 40 i brief 118. */
const LOGO_AREA = plateTarget(offerRow.logoWidth, offerRow.logoHeight, 0, 0, logo.plateArea).area;
const SEP = ' · ';

/**
 * Butikskortet på Produktdetalj, kompakt (brief 119, canvasen "Kroona –
 * butiksraden på Produktdetalj", artboard "Kompakt – ljust/mörkt"; utfällt
 * enligt brief 117, lager, sortering och "Inkl. frakt" från brief 115–116).
 * En rad, vertikalt centrerad: chevron-knappen; logotypen med butiksbetyg och
 * hållbarhetsindex under; till höger priset och direkt under en högerställd
 * informationsrad (lager · begagnat · skick · auktion · frakt). Lagret
 * behålls, resten kortas med ellipsis. Logotypen utan platta i ljust läge, på
 * en ljus platta tätt runt logotypen i mörkt (brief 121), vänsterställd och
 * med samma logotypstorlek. Hela kortet köper utom chevron-knappen.
 * Utfällt: en lista med ikon och text (bara det som har data) och sist
 * navigeringsraden "<Butik> i Kroona ›". Höjden animeras (Minska rörelse: direkt).
 */
export default function OfferCard({
  retailerId,
  name,
  signals,
  price,
  stockNote,
  notes,
  onBuy,
  details,
  onOpenPage,
  menuItems = [],
}: Props) {
  const { colors, scheme } = useTheme();
  const styles = useStyles();
  const cardPress = usePressAnimation(1);
  const expandPress = usePressAnimation(1);
  const pagePress = usePressAnimation(1);
  const reduceMotion = useReduceMotion();
  const [open, setOpen] = useState(false);
  const progress = useSharedValue(0);
  const contentHeight = useSharedValue(0);

  const rest = notes.map((n) => n.text).join(SEP);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    progress.value = reduceMotion
      ? next ? 1 : 0
      : withTiming(next ? 1 : 0, { duration: motion.duration.base, easing: Easing.bezier(...motion.easing) });
  };

  const bodyStyle = useAnimatedStyle(() => ({ height: contentHeight.value * progress.value }));
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.value * 180}deg` }] }));

  // Logotypen (brief 118–121): samma storlek i båda lägena. Ljust utan platta; mörkt
  // en ljus platta tätt runt logotypen (bredd efter logotypen, höjd `offerRow.plateHeight`).
  const dark = scheme === 'dark';
  const plate = dark ? (
    <BrandLogo
      retailerId={retailerId}
      name={name}
      shape="plate"
      size={offerRow.logoWidth}
      height={offerRow.logoHeight}
      hug={{ x: offerRow.platePaddingX, y: offerRow.platePaddingY }}
      area={LOGO_AREA}
      style={styles.plate}
    />
  ) : (
    <BrandLogo
      retailerId={retailerId}
      name={name}
      shape="plate"
      bare
      size={offerRow.logoWidth}
      height={offerRow.logoHeight}
      area={LOGO_AREA}
    />
  );
  const menu = useLongPressMenu({ items: menuItems, radius: radius.tile, renderOverlay: () => plate });
  const priceText = `${formatPrice(price)} kronor`;

  return (
    <View style={styles.card}>
      <GestureDetector gesture={menu.gesture}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Köp hos ${name}, ${priceText}${[stockNote, ...notes.map((n) => n.text)].filter(Boolean).map((n) => `, ${n}`).join('')}`}
          accessibilityHint={['Öppnar butiken i appen', menuItems.length ? 'Håll in för fler val' : ''].filter(Boolean).join('. ')}
          onPress={onBuy}
          onPressIn={cardPress.onPressIn}
          onPressOut={cardPress.onPressOut}
          style={styles.head}
        >
          <Animated.View style={[StyleSheet.absoluteFill, styles.pressed, { opacity: cardPress.progress }]} />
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
          {/* Vänster: logotypen och under den betyg · index. */}
          <View style={styles.left}>
            <View ref={menu.ref} collapsable={false} style={menu.hidden && styles.hidden}>
              {plate}
            </View>
            {signals.length > 0 && (
              <View style={styles.signals}>
                {signals.map((s, i) => (
                  <View key={s.key} style={styles.signal}>
                    {i > 0 ? <Text style={styles.small}>·</Text> : null}
                    {s.icon ? <Icon name={s.icon} color={colors.textSecondary} size={offerRow.signalIcon} /> : null}
                    <Text style={styles.small} numberOfLines={1}>
                      {s.text}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
          {/* Höger: en tät grupp, priset och direkt under informationsraden, högerställd. */}
          <View style={styles.right}>
            <Text style={styles.price}>
              {formatPrice(price)}
              <Text style={styles.currency}> kr</Text>
            </Text>
            {stockNote || rest ? (
              <View style={styles.info}>
                {stockNote ? (
                  <Text style={[styles.small, styles.keep]} numberOfLines={1}>
                    {stockNote}
                  </Text>
                ) : null}
                {rest ? (
                  <Text style={styles.small} numberOfLines={1} ellipsizeMode="tail">
                    {stockNote ? `${SEP}${rest}` : rest}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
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
  // Kompakt (brief 119): 12 upptill, nedtill och till vänster, 16 till höger.
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.lg,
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
  // Plattans radie i mörkt läge som i brief 117 (`radius.tile`); resten följer regelverket i BrandLogo.
  plate: {
    borderRadius: radius.tile,
  },
  left: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    gap: offerRow.logoGap,
  },
  signals: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    overflow: 'hidden',
  },
  signal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  right: {
    alignItems: 'flex-end',
    gap: offerRow.noteGap,
    maxWidth: offerRow.noteMaxWidth,
  },
  price: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  currency: {
    fontSize: typography.caption.fontSize,
  },
  info: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  small: {
    ...typography.caption,
    color: t.colors.textSecondary,
    flexShrink: 1,
  },
  // Lagret krymps aldrig: resten kortas först (brief 116, 119).
  keep: {
    flexShrink: 0,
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
