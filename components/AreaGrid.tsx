import { View, useWindowDimensions, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { spacing, radius, findCards } from '../theme';
import { useAreas } from '../lib/db/hooks';
import { useAreaSummaries } from '../lib/db/home';
import EditorialCard from './EditorialCard';
import type { Area } from '../types/catalog';

const countLabel = (n: number) => `${n} ${n === 1 ? 'produkt' : 'produkter'}`;

/** Områden med minst en produkt: antal och första produktens bild (area_summaries, brief 96). */
export function useAreaItems(): { items: { area: Area; count: number; image?: string }[]; loading: boolean } {
  const areasQuery = useAreas();
  const summaries = useAreaSummaries();
  const items = (areasQuery.data ?? [])
    .map((area) => {
      const s = summaries.data?.get(area.id);
      return { area, count: s?.count ?? 0, image: s?.images[0] || undefined };
    })
    .filter((x) => x.count > 0);
  return { items, loading: areasQuery.isPending || summaries.isPending };
}

/**
 * Områdeskort i 2-kolumnsgrid (brief 53, 54): 92 höga, bredden räknas fram
 * inom skärmmarginalen, titel + "N produkter" vänsterställda på bilden.
 * Tryck öppnar Områdesdetalj. Används på Hitta (sex första) och Alla områden.
 */
export default function AreaGrid({ limit }: { limit?: number }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const cardWidth = (width - spacing.screenMargin * 2 - spacing.gutter) / 2;
  const { items: all } = useAreaItems();
  const items = limit ? all.slice(0, limit) : all;
  return (
    <View style={styles.grid}>
      {items.map(({ area, count, image }) => (
        <EditorialCard
          key={area.id}
          variant="portraitSmall"
          size={{ width: cardWidth, height: findCards.areaHeight, radius: radius.editorialSmall }}
          align="start"
          title={area.name}
          subtitle={countLabel(count)}
          imageUrl={image}
          onPress={() => openArea(router, area)}
        />
      ))}
    </View>
  );
}

export function openArea(router: ReturnType<typeof useRouter>, area: Area) {
  router.push({ pathname: '/area/[id]', params: { id: area.id } });
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.gutter,
  },
});
