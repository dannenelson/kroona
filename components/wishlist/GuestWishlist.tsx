// Gästens läsläge för en delad önskelista (brief 137, wireframes.md §11c.3):
// listan som på webben, via shared_wishlist(token), med kort och önskemål men
// inga reservationer. Raden "Logga in för att reservera" öppnar inloggningen;
// efter den går man med i listan och landar i den (app/o/[token].tsx).
//
// Gästen kan inte läsa listan i databasen (den är privat), därför ritas den
// här och inte i Samlingsdetalj.
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing, iconSize } from '../../theme';
import FilteredProducts from '../FilteredProducts';
import TopBar from '../TopBar';
import Icon from '../Icon';
import Button from '../Button';
import { ProductGridPlaceholder, LoadError } from '../LoadState';
import { TOP_BAR_HEIGHT } from '../ScreenTop';
import { useProductFilters } from '../../hooks/useProductFilters';
import { useProductsBySlugs } from '../../lib/db/hooks';
import type { PublicWishlist } from '../../lib/db/wishlists';
import type { CardExtras } from '../ProductList';
import { formatWish } from './WishStep';

export const GUEST_TEXT = {
  byline: (owner: string) => `Önskelista av ${owner}`,
  signIn: 'Logga in för att reservera',
};

type Props = {
  list: PublicWishlist;
  onSignIn: () => void;
  onBack: () => void;
};

export default function GuestWishlist({ list, onSignIn, onBack }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const slugs = useMemo(() => list.items.map((i) => i.productId), [list]);
  const query = useProductsBySlugs(slugs, { includeUnavailable: true });
  const filters = useProductFilters(query.products, { screen: 'collection', ownList: true, offers: query.offers });
  const extras = useMemo<CardExtras>(() => {
    const byId = new Map(list.items.map((i) => [i.productId, i]));
    return {
      wish: (item) => {
        const i = byId.get(item.id);
        return i ? { text: formatWish({ variantId: null, size: i.size, quantity: i.quantity, note: i.note }) } : undefined;
      },
    };
  }, [list]);

  return (
    <View style={styles.container}>
      <FilteredProducts
        filters={filters}
        cardExtras={extras}
        ownViewMode="single"
        contentTop={insets.top + TOP_BAR_HEIGHT}
        contentBottom={insets.bottom + spacing.xxxl}
        replaceList={
          query.isLoading ? <ProductGridPlaceholder /> : query.isError && !query.data ? <LoadError onRetry={() => query.refetch()} /> : undefined
        }
        header={
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {list.name}
            </Text>
            <View style={styles.byline}>
              <Icon name="gift" size={iconSize.xs} color={styles.bylineText.color} />
              <Text style={styles.bylineText}>{GUEST_TEXT.byline(list.ownerName)}</Text>
            </View>
            <Button variant="secondary" size="medium" onPress={onSignIn} style={styles.signIn}>
              {GUEST_TEXT.signIn}
            </Button>
          </View>
        }
      />
      <View style={[styles.top, { paddingTop: insets.top }]} pointerEvents="box-none">
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: onBack }} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  header: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.sm,
  },
  title: {
    ...typography.title1,
    color: t.colors.textPrimary,
  },
  byline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  bylineText: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  signIn: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: t.colors.bg,
  },
}));
