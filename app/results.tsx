// Sökresultat (brief 53): träffar för en fritextsökning (param `q`) eller en
// idé från Hitta (param `idea`, data/ideas.ts). Fältet överst öppnar sökläget
// igen; bannern leder till dialogen med söktermen som både första fråga och
// avgränsning (scope). Under den filterraden, resultatraden och griden (brief 77):
// Begagnat är ett snabbval och Nytt blev sorteringen Nyast. Från ett idékort
// blir idéns maxpris och material vanliga valda filter.
// Från dialogen (brief 79, param `dialog=1` och `filters` som JSON): rubriken
// "Förslag från dialogen" med tillbaka (till dialogen där man var) i stället för
// sökfältet och bannern, och dialogens tolkning som vanliga valda filter. Ändringar
// följer inte med tillbaka. Ingen skärm öppnar den än (dev-sidans "Visa exempel").
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, typography, spacing, radius, iconSize, touchTarget, control } from '../theme';
import AskBar from '../components/AskBar';
import FilteredProducts from '../components/FilteredProducts';
import Button from '../components/Button';
import Icon from '../components/Icon';
import { getIdea } from '../data/ideas';
import { useListFilters } from '../hooks/useProductFilters';
import type { ListSelection } from '../lib/db/list';
import { ideaFilterState, parseFilterState } from '../lib/productFilters';
import ScreenHeader from '../components/ScreenHeader';
import ScreenTop, { SCREEN_TITLE_THRESHOLD, TOP_BAR_HEIGHT, useScrollTitle } from '../components/ScreenTop';

/** Sökfältet har passerat under toppen (radens luft + fältets höjd). */
const FIELD_THRESHOLD = spacing.sm + control.fieldHeight;

type Params = { q?: string; idea?: string; dialog?: string; filters?: string };

/** Nytt urval (andra parametrar på samma skärm) = nytt filtertillstånd. */
export default function ResultsScreen() {
  const params = useLocalSearchParams<Params>();
  return <Results key={[params.q, params.idea, params.dialog, params.filters].join('|')} params={params} />;
}

function Results({ params }: { params: Params }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const { colors } = useTheme();
  const styles = useStyles();

  const idea = getIdea(params.idea);
  const term = idea?.title ?? (typeof params.q === 'string' ? params.q.trim() : '');
  const fromDialog = params.dialog === '1';
  // Sökningen och idéns urval körs i listmotorn (brief 95), sida för sida.
  const selection = useMemo((): ListSelection => {
    if (idea) {
      const { category, styles, types, newOnly } = ideaFilterState(idea.filter).base;
      return { root: category, styles, types, new_only: newOnly };
    }
    return fromDialog && !term ? {} : { q: term };
  }, [idea, term, fromDialog]);
  const filters = useListFilters(selection, {
    screen: 'search',
    initialState: idea
      ? ideaFilterState(idea.filter).state
      : fromDialog && typeof params.filters === 'string'
        ? parseFilterState(params.filters)
        : undefined,
  });

  // Inga träffar alls på söktermen (inte bara med filtren).
  const noHits = !filters.loading && filters.baseTotal === 0 && filters.total === 0;

  const openDialog = (scoped: boolean) =>
    router.push({ pathname: '/dialog', params: scoped ? { query: term, scope: term } : { query: term } });

  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även fältet eller rubriken; söktermen tonar in
          i toppen (brief 84, som Produktdetalj). */}
      <FilteredProducts
        filters={filters}
        onScroll={onScroll}
        contentTop={insets.top + TOP_BAR_HEIGHT}
        contentBottom={insets.bottom + spacing.xxl}
        header={
          <>
            {fromDialog ? (
              // Tillbaka går till dialogen där man var (den ligger under i stacken).
              <ScreenHeader title="Förslag från dialogen" />
            ) : (
              <View style={styles.topRow}>
                {/* Sök om (brief 54): sökläget ERSÄTTER resultatet, och den nya sökningen
                    ersätter i sin tur sökläget, så att tillbaka går dit man var före
                    första sökningen. "Avbryt" i sökläget återställer detta resultat. */}
                <AskBar
                  inline
                  icon="search"
                  value={term}
                  style={styles.field}
                  onPress={() =>
                    router.replace({
                      pathname: '/search',
                      params: idea ? { q: term, fromIdea: idea.id } : { q: term, fromQ: term },
                    })
                  }
                />
              </View>
            )}
            {fromDialog || noHits ? null : (
              <Pressable
                onPress={() => openDialog(true)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.banner, pressed && styles.bannerPressed]}
              >
                <View style={styles.bannerIcon}>
                  <Icon name="stars" color={colors.textPrimary} size={iconSize.md} />
                </View>
                <View style={styles.bannerText}>
                  <Text style={styles.bannerTitle}>Osäker på vad du behöver?</Text>
                  <Text style={styles.bannerSubtitle} numberOfLines={2}>
                    Få hjälp att hitta rätt
                  </Text>
                </View>
                <Icon name="chevron-right" color={colors.textSecondary} size={iconSize.chevron} />
              </Pressable>
            )}
          </>
        }
        replaceList={
          noHits ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Inga träffar på ”{term}”</Text>
              <Button variant="secondary" icon="stars" onPress={() => openDialog(false)}>
                {`Fråga om ”${term}”`}
              </Button>
            </View>
          ) : undefined
        }
      />
      <ScreenTop
        title={fromDialog ? 'Förslag från dialogen' : term}
        scrollY={scrollY}
        threshold={fromDialog ? SCREEN_TITLE_THRESHOLD : FIELD_THRESHOLD}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.sm,
  },
  field: {
    flex: 1,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.screenMargin,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    backgroundColor: t.colors.surface,
  },
  bannerPressed: {
    backgroundColor: t.colors.pressed,
  },
  bannerIcon: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.full,
    backgroundColor: t.colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: {
    flex: 1,
    gap: 2, // lokal optisk luft: titel → undertext
  },
  bannerTitle: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  bannerSubtitle: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxxl,
  },
  emptyTitle: {
    ...typography.headline,
    color: t.colors.textPrimary,
    textAlign: 'center',
  },
}));
