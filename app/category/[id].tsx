// Kategorivy (brief 54): Kläder, Möbler, Elektronik eller Begagnat. Listan
// hämtas sida för sida ur listmotorn (brief 95): kategorin med alla nivåer
// under, eller Begagnat (produkter med ett begagnat erbjudande).
// "Fråga AI" till höger om rubriken (brief 78) öppnar dialogen avgränsad till
// kategorin. Filterraden (brief 77) har nivå 3 som snabbval (kön för Kläder, typ
// för Möbler och Elektronik, kategori för Begagnat). Nås från Kategorier på Hitta och Alla kategorier.
//
// Underkategorier (brief 108): har kategorin barn i nästa nivå med produkter
// visas de som en rad bildkort under rubriken (samma kort som kategorikorten på
// Hitta), och ett kort öppnar underkategorins Kategorivy. Listan under visar
// alla produkter i kategorin, och snabbvalen är Begagnat, Nedsatt, I lager och
// de vanligaste märkena. Utan sådana barn: som förut, med nivå 3 som snabbval
// (ärvd från närmaste överordnade kategori som har en, t.ex. Ytterkläder från Kläder).
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, spacing, radius, findCards, filterList } from '../../theme';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../../components/ScreenTop';
import ScreenHeader from '../../components/ScreenHeader';
import FilteredProducts from '../../components/FilteredProducts';
import Pill from '../../components/Pill';
import { useListFilters } from '../../hooks/useProductFilters';
import type { CategoryLevel } from '../../lib/productFilters';
import { useCategory, useCategoryCardList, useCategoryChildren } from '../../lib/db/hooks';
import { useListPreviews, type ListSelection } from '../../lib/db/list';
import type { CategoryChild } from '../../lib/db/queries';
import { USED_CATEGORY } from '../../data/usedCategory';
import { CATEGORY_TREE, categorySlug, type CategoryNode } from '../../data/categoryTree';
import EditorialCard from '../../components/EditorialCard';
import { LoadError, ProductGridPlaceholder, ShelfPlaceholder } from '../../components/LoadState';

// Nivå 3-snabbval per kategori (brief 94: rötterna och nivå 2 i trädet;
// djupare nivåer får inga). Flikar och pillar enligt spec-forslag F2 tas i designtråden.
const LEVEL: Record<string, CategoryLevel> = {
  mode: 'gender',
  klader: 'gender',
  'hem-inredning': 'type',
  mobler: 'type',
  textil: 'type',
  dekor: 'type',
  elektronik: 'type',
  begagnat: 'category',
};

/** Kategorins väg i trädet, från roten till kategorin (slugs). Tom om den inte finns. */
function treePath(slug: string, nodes: CategoryNode[] = CATEGORY_TREE, path: string[] = []): string[] {
  for (const node of nodes) {
    const here = [...path, node.slug ?? categorySlug(node.name)];
    if (here[here.length - 1] === slug) return here;
    const found = treePath(slug, node.children ?? [], here);
    if (found.length > 0) return found;
  }
  return [];
}

/** Nivå 3 för kategorin: dess egen, annars närmaste överordnade kategoris (brief 108). */
function levelFor(slug: string): CategoryLevel | undefined {
  const path = treePath(slug);
  for (let i = path.length - 1; i >= 0; i--) {
    const level = LEVEL[path[i]];
    if (level) return level;
  }
  return LEVEL[slug];
}

/** Underkategorierna med produkter och deras bild (egen, annars första produktens). */
function useSubcategoryCards(children: CategoryChild[] | undefined) {
  const selections = useMemo<ListSelection[]>(() => (children ?? []).map((c) => ({ category: c.id })), [children]);
  const previews = useListPreviews(selections, selections.length > 0);
  const pending = previews.some((p) => p === undefined);
  const cards = useMemo(
    () =>
      (children ?? []).flatMap((c, i) => {
        const p = previews[i];
        if (!p || p.total === 0) return [];
        return [{ id: c.id, name: c.name, image: c.image ?? p.first?.imageUrl ?? '' }];
      }),
    [children, previews],
  );
  return { cards, pending };
}

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  // Rotkorten (och Begagnat) från listan; övriga nivåer slås upp (brief 94).
  const cardsQuery = useCategoryCardList();
  const card = cardsQuery.data?.find((c) => c.id === id);
  const isUsed = id === USED_CATEGORY.id;
  const deepQuery = useCategory(id, !!cardsQuery.data && !card && !isUsed);
  const category = card ?? deepQuery.data ?? undefined;
  const selection = useMemo(() => (isUsed ? { used: true } : { category: id }), [isUsed, id]);
  // Underkategorierna (brief 108). Begagnat är ingen kategori och har inga.
  const childrenQuery = useCategoryChildren(id, !isUsed);
  const sub = useSubcategoryCards(childrenQuery.data);
  // Kortraden visas medan antalen hämtas (platshållare) och sedan om någon har produkter.
  const withCards = (childrenQuery.data?.length ?? 0) > 0 && (sub.pending || sub.cards.length > 0);
  const filters = useListFilters(
    selection,
    withCards
      ? { screen: 'category', brandPicks: true }
      : { screen: 'category', level: category ? levelFor(category.id) : undefined },
    !!category,
  );

  if (
    cardsQuery.isLoading ||
    deepQuery.isLoading ||
    (!isUsed && childrenQuery.isLoading) ||
    (cardsQuery.isError && !cardsQuery.data)
  ) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + TOP_BAR_HEIGHT }]}>
        {cardsQuery.isError ? <LoadError onRetry={() => cardsQuery.refetch()} /> : <ProductGridPlaceholder />}
        <ScreenTop title="" scrollY={scrollY} />
      </View>
    );
  }

  if (!category) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + TOP_BAR_HEIGHT }]}>
        <ScreenHeader title="Kategorin finns inte" />
        <ScreenTop title="Kategorin finns inte" scrollY={scrollY} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84, som Produktdetalj). */}
      <FilteredProducts
        filters={filters}
        onScroll={onScroll}
        contentTop={insets.top + TOP_BAR_HEIGHT}
        contentBottom={insets.bottom + spacing.xxl}
        headerGap={withCards ? filterList.cardsToRow : undefined}
        header={
          <View>
            <ScreenHeader
              title={category.name}
              action={
                <Pill
                  size="filter"
                  icon="stars"
                  accessibilityLabel={`Fråga AI om ${category.name}`}
                  onPress={() => router.push({ pathname: '/dialog', params: { scope: category.name } })}
                >
                  Fråga AI
                </Pill>
              }
            />
            {withCards ? (
              sub.pending ? (
                <ShelfPlaceholder
                  title={false}
                  card={findCards.category}
                  count={4}
                  gap={findCards.categoryGap}
                  cardRadius={radius.editorialSmall}
                  style={styles.cards}
                />
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.cards}
                  contentContainerStyle={styles.cardRow}
                >
                  {sub.cards.map((c) => (
                    <EditorialCard
                      key={c.id}
                      variant="portraitSmall"
                      size={{ ...findCards.category, radius: radius.editorialSmall }}
                      title={c.name}
                      imageUrl={c.image}
                      onPress={() => router.push({ pathname: '/category/[id]', params: { id: c.id } })}
                    />
                  ))}
                </ScrollView>
              )
            ) : null}
          </View>
        }
      />
      <ScreenTop title={category.name} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  // Kortraden (brief 108): rubrik → kort som rubrik → filterrad förut.
  cards: {
    marginTop: filterList.rowTop,
  },
  // Börjar vid skärmmarginalen och skrollar ut till kanten, Hittas kortavstånd.
  cardRow: {
    paddingHorizontal: spacing.screenMargin,
    gap: findCards.categoryGap,
  },
}));
