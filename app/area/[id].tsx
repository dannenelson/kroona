// Områdesdetalj (brief 54): rubrik, beskrivning, Följ (samma mekanism som
// samlingar och varumärken: nyckeln är områdets id i FollowedCollectionsContext,
// visas i Sparat → Följer → Områden) och produktlistan med filter (brief 77)
// under. Nås från områdeskorten på Hem och Hitta och från Alla områden.
import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing, filterList } from '../../theme';
import FixedTop, { useFixedTop } from '../../components/FixedTop';
import ScreenHeader from '../../components/ScreenHeader';
import FilteredProducts from '../../components/FilteredProducts';
import Pill from '../../components/Pill';
import { useProductFilters } from '../../hooks/useProductFilters';
import { AREAS } from '../../data/areas';
import { getProductsForArea } from '../../lib/catalog';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';

export default function AreaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const top = useFixedTop();
  const styles = useStyles();
  const { isFollowed, toggleFollowed } = useFollowedCollections();
  const area = AREAS.find((a) => a.id === id);
  const products = useMemo(() => (area ? getProductsForArea(area) : []), [area]);
  const filters = useProductFilters(products, { screen: 'area' });

  if (!area) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <ScreenHeader title="Området finns inte" />
      </View>
    );
  }

  const followed = isFollowed(area.id);

  return (
    <View style={styles.container}>
      {/* Innehållet skrollar in bakom den fasta toppen (brief 83). */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: top.height, paddingBottom: insets.bottom + spacing.xxl }}>
        {/* Beskrivning och Följ skrollar med; tillbaka och rubrik ligger fast (brief 83). */}
        <View style={styles.intro}>
          <Text style={styles.description}>{area.description}</Text>
          <View style={styles.metaRow}>
            <Pill variant="filled" selected={followed} onPress={() => toggleFollowed(area.id)}>
              {followed ? 'Följer' : 'Följ'}
            </Pill>
          </View>
        </View>
        <FilteredProducts filters={filters} style={styles.list} />
      </ScrollView>
      <FixedTop onHeight={top.setHeight}>
        <ScreenHeader title={area.name} />
      </FixedTop>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  intro: {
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
  list: {
    marginTop: filterList.rowTop,
  },
}));
