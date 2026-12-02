import { useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, spacing } from '../../theme';
import Header from '../../components/Header';
import EdgeFade from '../../components/EdgeFade';
import FilterPills from '../../components/FilterPills';
import AskBar from '../../components/AskBar';
import ContinueRow from '../../components/ContinueRow';
import MixRow from '../../components/MixRow';
import CollectionsForYouRow from '../../components/CollectionsForYouRow';
import MoreInYourStyleRow from '../../components/MoreInYourStyleRow';
import AreasRow from '../../components/AreasRow';
import PopularCollectionsRow from '../../components/PopularCollectionsRow';
import RecommendedProductsRow from '../../components/RecommendedProductsRow';
import { tabBarSpace } from '../../components/CustomTabBar';
import { LoadError, ProductGridPlaceholder } from '../../components/LoadState';
import { useCatalog } from '../../lib/db/hooks';

// Rent visuell filterrad (pillar sedan brief 46): byter bara vald pill och
// filtrerar ingenting ännu.
// Etiketterna följer kategoriträdets rötter (brief 94).
const FILTERS = ['Allt', 'Mode', 'Hem & inredning', 'Begagnat'] as const;
type Filter = (typeof FILTERS)[number];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const [filter, setFilter] = useState<Filter>('Allt');
  // Hyllorna läser katalogen från Supabase (brief 87). Medan den hämtas visas
  // platshållare; går den inte att hämta, felläget med Försök igen.
  const catalog = useCatalog();

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top,
          paddingBottom: tabBarSpace(insets.bottom) + spacing.xxl,
        }}
      >
        {/* Hem-toppen (brief 46, ordning brief 63): toppraden + hälsning, AskBar
            (tryckbart fält som öppnar sökläget, brief 53), sedan filterpillarna, som
            hör till innehållet under: fält → pillar 32, pillar → första hyllan 24.
            Toppraden → hälsning 8 (i Header), hälsning → fält 16. */}
        <View style={styles.top}>
          <Header />
          <AskBar placeholder="Vad är du intresserad av idag?" />
        </View>
        <FilterPills items={FILTERS} selected={filter} onSelect={setFilter} style={styles.pills} />
        {/* Hyllor (brief 43), uppifrån och ned. Varje hylla döljer sig själv när
            den saknar innehåll. Borttagna från Hem men kvar i filsystemet:
            ContinueDialogRow, CollectionRow ("Du följer"), DiscoverBrandsRow,
            DiscoveryMosaicCard, HeroRow, DiscoveryPreviewCard. */}
        {catalog.isLoading ? (
          <ProductGridPlaceholder />
        ) : catalog.isError && !catalog.data ? (
          <LoadError onRetry={() => catalog.refetch()} />
        ) : (
          <>
            <ContinueRow />
            <MixRow weekly={false} />
            <CollectionsForYouRow />
            <MoreInYourStyleRow />
            <AreasRow />
            <PopularCollectionsRow />
            <RecommendedProductsRow />
          </>
        )}
      </ScrollView>
      {/* Mjuk kant mot statusfältet (brief 82). */}
      <EdgeFade position="top" />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  top: {
    gap: spacing.lg,
  },
  // Hyllorna har `spacing.xxl` över sig; pillarna drar upp den första till
  // `spacing.xl`, så att pillarna läses ihop med innehållet under.
  pills: {
    flexGrow: 0,
    marginTop: spacing.xxl,
    marginBottom: spacing.xl - spacing.xxl,
  },
}));
