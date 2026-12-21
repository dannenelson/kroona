// Produktkortets textblock (brief 68): ETT block för alla produktkort. Stilen
// (vikt, färg) är gemensam: namnet 400, priset 600 (`typography.price`), "kr"
// mindre i prisets vikt. Storleken är en variant (`size` M/L) som bara byter
// storlek och radhöjd: M = namnet `productName` (15/19), priset `body`-storleken
// (15/22), "kr" `micro`; L = namnet `productNameLarge` (17/21), priset
// `headline`-storleken (17/22), "kr" `caption` (brief 122).
// Märket står överst. Med `showSave` (stora kort, en-kolumn i Följer) står den
// runda spara-knappen på namnraden, överjusterad med namnet, precis som på
// Produktdetalj (gemensam `NameWithSave`). Namnet radbryter före knappen,
// högst två rader, sedan ellipsis.
// Avstånd (brief 62): märke/namn/pris `productCard.textGap`, betyg `spacing.xs`.
import { useRef, useState } from 'react';
import { Pressable, Text, View, type TextStyle } from 'react-native';
import { makeStyles, useTheme, typography, fonts, spacing, productCard, motion } from '../theme';
import { formatPrice, formatScore } from '../utils/format';
import Icon from './Icon';
import NameWithSave from './product/NameWithSave';

type Props = {
  /** Produktens id (för Spara). */
  id: string;
  brand: string;
  name: string;
  price: number;
  /** Priset kommer från ett begagnat erbjudande (brief 78, filter): "Begagnat" före priset. */
  priceIsUsed?: boolean;
  /** "Från" före priset (brief 131): bara när erbjudandena har olika priser. */
  priceIsFrom?: boolean;
  /** Ordinarie pris när priset är nedsatt (brief 78, filter): överstruket efter priset. */
  originalPrice?: number;
  rating?: number;
  reviewCount?: number;
  /** Saknas = inget löv (brief 71). */
  sustainabilityScore?: number;
  /** Storleksvariant: M (små kort) eller L (stora kort). Byter bara storlek och radhöjd. */
  size?: 'M' | 'L';
  /** Spara-knappen på namnraden. Bara där kortet har den i dag (en-kolumn i Följer). */
  showSave?: boolean;
  /** Säljs inte längre (brief 111): "Säljs inte längre" i stället för priset, ingen betygsrad. */
  unavailable?: boolean;
  /** Önskemålen i en önskelista (brief 137, §11b): en rad under priset,
   *  t.ex. "M · 2 st · helst den mörka", och/eller en tryckbar text först
   *  ("Välj storlek", bara för ägaren). Följer kortets storlek. */
  wish?: WishLine;
};

/**
 * Detaljraden på ett kort i en önskelista (brief 137; en rad sedan 2026-12-21).
 * `action` är en understruken text först ("Välj storlek", "Lägg till detaljer"),
 * `text` detaljerna ("M · 2 st · helst den mörka"). Med `onPress` går hela
 * raden att trycka på (bara ägaren).
 */
export type WishLine = { text?: string; action?: string; onPress?: () => void };

export const UNAVAILABLE_TEXT = 'Säljs inte längre';

export default function ProductCardText({
  id,
  brand,
  name,
  price,
  priceIsUsed = false,
  priceIsFrom = false,
  originalPrice,
  rating,
  reviewCount,
  sustainabilityScore,
  size = 'M',
  showSave = false,
  unavailable = false,
  wish,
}: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const sized = TEXT_SIZES[size];
  const priceNote = priceIsUsed ? (priceIsFrom ? 'Begagnat från' : 'Begagnat') : priceIsFrom ? 'Från' : undefined;
  // Namnets stil som ett objekt (NameWithSave läser radhöjden).
  const nameStyle: TextStyle = { ...styles.name, ...sized.name };
  // Märkesraden är vanlig text på korten (inte klickbar: risk för feltryck).
  // Varumärkets profil öppnas från märket på Produktdetalj.

  // Betygsraden radbryts aldrig (brief 60): får den inte plats utelämnas
  // antalet omdömen. Mäts mot radens bredd och lövgruppens slut.
  const [countFits, setCountFits] = useState(true);
  const ratingsRow = useRef({ width: 0, leafEnd: 0 });
  const checkRatingsFit = () => {
    const { width, leafEnd } = ratingsRow.current;
    if (countFits && width > 0 && leafEnd > width + 0.5) setCountFits(false);
  };

  return (
    <View style={styles.block}>
      {/* Märke, namn och pris tätt ihop (brief 62); betygsraden efter. */}
      <View style={styles.titleGroup}>
        <Text style={styles.brand} numberOfLines={1}>
          {brand}
        </Text>
        <NameWithSave
          name={name}
          nameStyle={nameStyle}
          numberOfLines={2}
          productId={showSave ? id : undefined}
        />
        {unavailable ? (
          <Text style={[styles.unavailable, sized.price]}>{UNAVAILABLE_TEXT}</Text>
        ) : (
        // Ordinarie pris är en egen text med `gap` emellan (brief 131): mellanslag i den
        // överstrukna texten ströks också över och gav ett tomrum när raden bröts.
        <View style={styles.priceRow}>
          <Text style={[styles.price, sized.price]}>
            {/* Som "Från" på Produktdetalj: vanlig vikt, dämpad (brief 78). */}
            {priceNote ? <Text style={styles.priceNote}>{`${priceNote} `}</Text> : null}
            {formatPrice(price)}
            <Text style={sized.currency}>{' '}kr</Text>
          </Text>
          {originalPrice !== undefined ? (
            <Text style={styles.originalPrice}>{`${formatPrice(originalPrice)} kr`}</Text>
          ) : null}
        </View>
        )}
      </View>
      {wish && (wish.text || wish.action) ? (
        <Pressable
          disabled={!wish.onPress}
          onPress={wish.onPress}
          accessibilityRole={wish.onPress ? 'button' : 'text'}
          hitSlop={spacing.sm}
          style={({ pressed }) => [styles.wishRow, pressed && styles.pressed]}
        >
          {wish.action ? <Text style={[styles.wishAction, sized.wish]}>{wish.action}</Text> : null}
          {wish.text ? (
            <Text style={[styles.wish, sized.wish]} numberOfLines={2}>
              {wish.action ? `· ${wish.text}` : wish.text}
            </Text>
          ) : null}
        </Pressable>
      ) : null}
      {/* Utan betyg och index (brief 71) ritas ingen betygsrad; inte heller när
          produkten inte längre säljs (brief 111). */}
      {!unavailable && (rating !== undefined || sustainabilityScore !== undefined) && (
      <View
        style={styles.ratings}
        onLayout={(e) => {
          ratingsRow.current.width = e.nativeEvent.layout.width;
          checkRatingsFit();
        }}
      >
        {rating !== undefined && (
          <View
            style={styles.rating}
            // Utan löv är betyget sista gruppen och mäts i stället (brief 71).
            onLayout={
              sustainabilityScore === undefined
                ? (e) => {
                    const { x, width } = e.nativeEvent.layout;
                    ratingsRow.current.leafEnd = x + width;
                    checkRatingsFit();
                  }
                : undefined
            }
          >
            {/* Kontur som lövet (brief 61), inte fylld. */}
            <Icon name="star" color={colors.textSecondary} size={typography.caption.fontSize} />
            <Text style={styles.ratingText}>{formatScore(rating)}</Text>
            {reviewCount !== undefined && countFits && (
              <Text style={styles.ratingCount}>({reviewCount})</Text>
            )}
          </View>
        )}
        {/* Hållbarhet visas neutralt (textSecondary), inte med success/warning.
            Utan index inget löv (brief 71). */}
        {sustainabilityScore !== undefined && (
          <View
            style={styles.rating}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              ratingsRow.current.leafEnd = x + width;
              checkRatingsFit();
            }}
          >
            <Icon name="leaf" color={colors.textSecondary} size={typography.caption.fontSize} />
            <Text style={styles.ratingText}>{formatScore(sustainabilityScore)}</Text>
          </View>
        )}
      </View>
      )}
    </View>
  );
}

/** Storleksvarianterna: bara storlek och radhöjd (stilen ligger i useStyles).
 *  "kr" ≈ 70 % av prisets storlek (design.md §4): M 15 → micro 10, L 17 → caption 12. */
const TEXT_SIZES = {
  M: {
    name: { fontSize: typography.productName.fontSize, lineHeight: typography.productName.lineHeight },
    price: { fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight },
    currency: { fontSize: typography.micro.fontSize },
    wish: { fontSize: typography.caption.fontSize, lineHeight: typography.caption.lineHeight },
  },
  L: {
    name: { fontSize: typography.productNameLarge.fontSize, lineHeight: typography.productNameLarge.lineHeight },
    price: { fontSize: typography.headline.fontSize, lineHeight: typography.headline.lineHeight },
    currency: { fontSize: typography.caption.fontSize },
    wish: { fontSize: typography.label.fontSize, lineHeight: typography.label.lineHeight },
  },
} as const;

const useStyles = makeStyles((t) => ({
  // 8 under bildens underkant.
  block: {
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  titleGroup: {
    gap: productCard.textGap,
  },
  brand: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  name: {
    ...typography.productName,
    color: t.colors.textPrimary,
  },
  price: {
    ...typography.price,
    color: t.colors.textPrimary,
  },
  priceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: spacing.sm,
  },
  priceNote: {
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  // Säljs inte längre (brief 111): prisets storlek, vanlig vikt, dämpad.
  unavailable: {
    ...typography.price,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  // Ordinarie pris vid nedsatt: överstruket, ingen färg (brief 78).
  originalPrice: {
    ...typography.caption,
    color: t.colors.textTertiary,
    textDecorationLine: 'line-through',
  },
  // Önskemålen (brief 137): dämpad text, den tryckbara texten i primärfärg.
  wishRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: spacing.xs,
  },
  wish: {
    ...typography.caption,
    color: t.colors.textSecondary,
    flexShrink: 1,
  },
  wishAction: {
    ...typography.caption,
    fontFamily: fonts.ui500,
    color: t.colors.textPrimary,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: motion.pressedTextOpacity,
  },
  ratings: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    overflow: 'hidden',
    gap: spacing.md,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  ratingText: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  ratingCount: {
    ...typography.caption,
    color: t.colors.textTertiary,
  },
}));
