// Områdesdetalj (brief 54): rubrik, beskrivning, Följ (samma mekanism som
// samlingar och varumärken: nyckeln är områdets id i FollowedCollectionsContext,
// visas i Sparat → Följer → Områden) och produktlistan med filter (brief 77)
// under. Nås från områdeskorten på Hem och Hitta och från Alla områden.
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing } from '../../theme';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../../components/ScreenTop';
import ScreenHeader from '../../components/ScreenHeader';
import FilteredProducts from '../../components/FilteredProducts';
import Pill from '../../components/Pill';
import { useListFilters } from '../../hooks/useProductFilters';
import { useAreas } from '../../lib/db/hooks';
import { LoadError, ProductGridPlaceholder } from '../../components/LoadState';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';

export default function AreaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  const { isFollowed, toggleFollowed } = useFollowedCollections();
  // Området från Supabase (brief 87); produkterna sida för sida ur listmotorn (brief 95).
  const areasQuery = useAreas();
  const area = areasQuery.data?.find((a) => a.id === id);
  const selection = useMemo(() => ({ area: id }), [id]);
  const filters = useListFilters(selection, { screen: 'area' }, !!area);

  if (areasQuery.isLoading || (areasQuery.isError && !areasQuery.data)) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + TOP_BAR_HEIGHT }]}>
        {areasQuery.isError ? <LoadError onRetry={() => areasQuery.refetch()} /> : <ProductGridPlaceholder />}
        <ScreenTop title="" scrollY={scrollY} />
      </View>
    );
  }

  if (!area) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + TOP_BAR_HEIGHT }]}>
        <ScreenHeader title="Området finns inte" />
        <ScreenTop title="Området finns inte" scrollY={scrollY} />
      </View>
    );
  }

  const followed = isFollowed(area.id);

  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84, som Produktdetalj). */}
      <FilteredProducts
        filters={filters}
        onScroll={onScroll}
        contentTop={insets.top + TOP_BAR_HEIGHT}
        contentBottom={insets.bottom + spacing.xxl}
        header={
          <>
            <ScreenHeader title={area.name} />
            <View style={styles.intro}>
              <Text style={styles.description}>{area.description}</Text>
              <View style={styles.metaRow}>
                <Pill variant="filled" selected={followed} onPress={() => toggleFollowed(area.id)}>
                  {followed ? 'Följer' : 'Följ'}
                </Pill>
              </View>
            </View>
          </>
        }
      />
      <ScreenTop title={area.name} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  // Beskrivning och Följ under rubriken (samma luft som i ScreenHeader tidigare).
  intro: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.md,
  },
  description: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  // Följ står kvar under beskrivningen; antalet ligger nu i resultatraden (brief 77).
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
}));
