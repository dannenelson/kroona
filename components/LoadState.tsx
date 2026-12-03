// Laddning och fel när katalogdata hämtas (brief 87). Lugna platshållare i
// kortens form (ingen spinner) och ett felläge med "Försök igen".
// Texterna går att byta här.
import { Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, typography, spacing, radius, editorialCard } from '../theme';
import Button from './Button';

export const LOAD_ERROR_TITLE = 'Det gick inte att hämta innehållet';
export const LOAD_ERROR_HINT = 'Kontrollera uppkopplingen och försök igen.';

/** Felläge: kort text och en knapp som hämtar om. */
export function LoadError({ onRetry, style }: { onRetry: () => void; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.error, style]} accessibilityLiveRegion="polite">
      <View style={styles.errorText}>
        <Text style={styles.errorTitle}>{LOAD_ERROR_TITLE}</Text>
        <Text style={styles.errorHint}>{LOAD_ERROR_HINT}</Text>
      </View>
      <Button variant="secondary" onPress={onRetry}>
        Försök igen
      </Button>
    </View>
  );
}

/** Platshållare i produktkortens form: två kolumner med bildyta och textrader. */
export function ProductGridPlaceholder({ count = 4, style }: { count?: number; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const cardWidth = (width - spacing.screenMargin * 2 - spacing.gutter) / 2;
  return (
    <View style={[styles.grid, style]} accessibilityLabel="Laddar" accessible>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: cardWidth, gap: spacing.sm }}>
          <View style={[styles.block, { height: cardWidth * 1.25, borderRadius: radius.card }]} />
          <View style={[styles.block, styles.line, { width: cardWidth * 0.5 }]} />
          <View style={[styles.block, styles.line, { width: cardWidth * 0.8 }]} />
        </View>
      ))}
    </View>
  );
}

/**
 * Platshållare för en hylla på Hem medan dess data hämtas (brief 96): rubrikrad
 * och en rad kort i hyllans kortstorlek, med samma block som övriga skelett.
 * Varje hylla laddar för sig, så ingen väntar på en gemensam hämtning.
 */
export function ShelfPlaceholder({
  card = editorialCard.portraitSmall,
  count = 3,
  round = false,
  style,
}: {
  card?: { width: number; height: number };
  count?: number;
  /** Runda kort (cirklarna i "Fler i din stil"). */
  round?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.shelf, style]} accessibilityLabel="Laddar" accessible>
      <View style={[styles.block, styles.titleLine, styles.shelfTitle]} />
      <View style={styles.shelfRow}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={[styles.block, { width: card.width, height: card.height, borderRadius: round ? radius.full : radius.card }]} />
        ))}
      </View>
    </View>
  );
}

/** Platshållare för en hel skärm: en bildyta överst och några textrader. */
export function ScreenPlaceholder({ style }: { style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  return (
    <View style={style} accessibilityLabel="Laddar" accessible>
      <View style={[styles.block, { width, height: width }]} />
      <View style={styles.lines}>
        <View style={[styles.block, styles.line, { width: width * 0.3 }]} />
        <View style={[styles.block, styles.titleLine, { width: width * 0.7 }]} />
        <View style={[styles.block, styles.line, { width: width * 0.4 }]} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  error: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxl,
  },
  errorText: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorTitle: {
    ...typography.title2,
    color: t.colors.textPrimary,
    textAlign: 'center',
  },
  errorHint: {
    ...typography.body,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.gutter,
    paddingHorizontal: spacing.screenMargin,
  },
  block: {
    backgroundColor: t.colors.placeholder,
  },
  shelf: {
    marginTop: spacing.xxl,
    gap: spacing.md,
    overflow: 'hidden',
  },
  shelfTitle: {
    width: editorialCard.portraitSmall.width,
    marginHorizontal: spacing.screenMargin,
  },
  shelfRow: {
    flexDirection: 'row',
    gap: spacing.gutter,
    paddingHorizontal: spacing.screenMargin,
  },
  line: {
    height: typography.label.lineHeight,
    borderRadius: radius.control,
  },
  titleLine: {
    height: typography.title2.lineHeight,
    borderRadius: radius.control,
  },
  lines: {
    gap: spacing.sm,
    padding: spacing.screenMargin,
  },
}));
