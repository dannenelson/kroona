// Partnerdetalj (brief 29, wireframes.md §3): en återförsäljares sida. Byggd
// för varumärken; sedan brief 48 öppnas även butiker och andrahandstjänster
// (Nordic Nest, Royal Design m.fl.), med produkter via deras erbjudanden. Nås från varumärkeskort på Hem
// ("Du följer", "Fler varumärken i din stil") och från kuratorraden i
// Samlingsdetalj. Samma hierarkirörelse som Produkt- och Samlingsdetalj
// (partnerScreenOptions i components/product/productTransition.ts).
import { useMemo } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import ProductImage from '../../components/ProductImage';
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useScreenAnimation } from 'react-native-screen-transitions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing, touchTarget, edgeBlur, motion, logo, profileHero, filterList, sectionTitleIcon, listRow } from '../../theme';
import BrandLogo from '../../components/BrandLogo';
import { getRetailer } from '../../lib/catalog';
import { getRetailerCoverImage, getRetailerCollections } from '../../lib/collections';
import { getBrandOrRetailerPage } from '../../lib/brandPages';
import { useBrands } from '../../lib/db/brands';
import { brandFollowKey } from '../../hooks/useBrandFollowItem';
import ListRow from '../../components/ListRow';
import { useAreas, useCollections, useRetailers } from '../../lib/db/hooks';
import { useListTotals, useProductFacets, useProductList, type ListSelection } from '../../lib/db/list';
import { EMPTY_FILTER_STATE } from '../../lib/productFilters';
import { LoadError, ScreenPlaceholder } from '../../components/LoadState';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useParallaxHero } from '../../hooks/useParallaxHero';
import { getRetailerAreas } from '../../lib/retailerAreas';
import { PARTNER_BOUNDARY_GROUP } from '../../components/product/productTransition';
import TopBar, { topBarRightAnchor } from '../../components/TopBar';
import { useAnchoredMenu } from '../../components/AnchoredMenu';
import { useSnackbar } from '../../components/Snackbar';
import { useFollowToggle } from '../../hooks/useFollowToggle';
import EdgeFade from '../../components/EdgeFade';
import SectionTitle from '../../components/SectionTitle';
import PartnerCard from '../../components/PartnerCard';
import FilteredProducts from '../../components/FilteredProducts';
import { useListFilters } from '../../hooks/useProductFilters';
import ProfileHero from '../../components/ProfileHero';
import SustainabilitySection, { MISSING_NOTE_UNOWNED_BRAND } from '../../components/partner/SustainabilitySection';


export default function PartnerScreen() {
  // `b` = boundary-id för det kort man öppnade från (zoomen går från/till det).
  const { id, b } = useLocalSearchParams<{ id: string; b?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  const { isFollowed, toggleFollowed } = useFollowedCollections();
  const anchoredMenu = useAnchoredMenu();
  const snackbar = useSnackbar();
  const followToggle = useFollowToggle();

  // Katalogdata från Supabase (brief 87). Produkterna sida för sida ur
  // listmotorn (brief 95): ett varumärkes alla produkter, eller allt en
  // butik/tjänst har erbjudanden på.
  const retailersQuery = useRetailers();
  const collectionsQuery = useCollections();
  const allAreas = useAreas().data;
  // Varumärken utan ägare (brief 112): sidan byggs ur varumärket (id = dess slug).
  const brandsQuery = useBrands();
  const retailer =
    retailersQuery.data && brandsQuery.data ? getBrandOrRetailerPage(id, retailersQuery.data, brandsQuery.data) : undefined;
  const selection = useMemo(
    (): ListSelection =>
      retailer?.retailerType === 'brand' ? { brand: retailer.brandName } : { seller: retailer?.id },
    [retailer],
  );
  const collections = useMemo(
    () => (retailer && collectionsQuery.data ? getRetailerCollections(retailer.id, collectionsQuery.data.retailerCollections) : []),
    [retailer, collectionsQuery.data],
  );
  // Filter (brief 77): Varumärke och Butik visas aldrig. För en butik eller tjänst
  // räknar filtren (skick, pris, lager, nedsatt) bara på dess egna erbjudanden
  // (listmotorns `seller`).
  const filters = useListFilters(selection, { screen: 'partner', hideBrandAndStore: true }, !!retailer);
  // Listan utan filter: första produktens bild (covern) och kategorierna.
  const firstPage = useProductList(selection, EMPTY_FILTER_STATE, 'recommended', !!retailer);
  const baseFacets = useProductFacets(selection, EMPTY_FILTER_STATE, !!retailer).data;
  // Områdena där minst en av företagets produkter ingår.
  const areaTotals = useListTotals((allAreas ?? []).map((a) => ({ ...selection, area: a.id })), !!retailer);
  const areaNames = (allAreas ?? []).filter((_, i) => (areaTotals[i] ?? 0) > 0).map((a) => a.name);
  // Samlingskortens antal.
  const collectionTotals = useListTotals(collections.map((c) => ({ collection: c.id })));
  // Retailer har ingen egen bild (se getRetailerCoverImage).
  const coverUrl =
    retailer && retailersQuery.data && collectionsQuery.data
      ? (getRetailerCoverImage(retailer.id, {
          retailers: retailersQuery.data,
          collections: collectionsQuery.data.collections,
        }) ?? firstPage.items?.[0]?.fullImageUrl ?? firstPage.items?.[0]?.imageUrl)
      : undefined;

  // Lägre cover (brief 65): `profileHero`, samma som Samlingsdetalj.
  const coverHeight = (width / profileHero.aspect) * profileHero.heightShare;
  const barHeight = touchTarget + spacing.sm * 2;
  const threshold = coverHeight - insets.top - barHeight;
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const parallaxStyle = useParallaxHero(scrollY, coverHeight);
  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [threshold - spacing.xl, threshold], [0, 1], Extrapolation.CLAMP),
  }));

  // Innehållet under covern tonas in på slutet av övergången (som övriga detaljvyer).
  const reduceMotion = useReduceMotion();
  const screenAnimation = useScreenAnimation();
  const revealStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? 1
      : interpolate(
          screenAnimation.value.current.transitionProgress,
          [motion.detailRevealFrom, 1],
          [0, 1],
          Extrapolation.CLAMP,
        ),
  }));

  const back = () => router.back();

  if (retailersQuery.isLoading || collectionsQuery.isLoading || brandsQuery.isLoading) {
    return (
      <View style={styles.container}>
        <ScreenPlaceholder />
        <View style={[styles.topChrome, { paddingTop: insets.top }]}>
          <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        </View>
      </View>
    );
  }
  if (retailersQuery.isError || collectionsQuery.isError || brandsQuery.isError) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <LoadError
          onRetry={() => {
            retailersQuery.refetch();
            collectionsQuery.refetch();
            brandsQuery.refetch();
          }}
        />
      </View>
    );
  }

  if (!retailer) {
    return (
      <View style={[styles.container, styles.empty, { paddingTop: insets.top }]}>
        <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
        <Text style={styles.emptyText}>Återförsäljaren finns inte.</Text>
      </View>
    );
  }

  // Varumärken utan ägare följs med sin slug (brief 112).
  const followKey = brandFollowKey(retailer, retailersQuery.data ?? [], collectionsQuery.data?.collections ?? []);
  const followed = isFollowed(followKey);
  // Områden härleds ur företagets produkter (lib/retailerAreas.ts).
  const retailerAreas = getRetailerAreas(retailer, baseFacets?.picks.categories ?? {}, areaNames);
  // ⋯-meny uppe till höger (brief 74), förankrad vid knappen: Följ/Sluta följa
  // <namn> (följ-snackbaren, eftersom det är ett menyval) och Dela (platshållare).
  // Medvetet kort; fylls på senare.
  const openMenu = () =>
    anchoredMenu.open({
      anchor: topBarRightAnchor(width, insets.top),
      items: [
        {
          label: followed ? `Sluta följa ${retailer.name}` : `Följ ${retailer.name}`,
          icon: followed ? 'company-check' : 'company-add',
          onPress: () => followToggle({ followed, company: true, name: retailer.name, toggle: () => toggleFollowed(followKey) }),
        },
        { label: 'Dela', icon: 'share', onPress: () => snackbar.show({ icon: 'share', text: 'Delning kommer senare', thumbUri: coverUrl }) },
      ],
    });
  // Säljs hos (alla varumärken, brief 112, Daniel 2026-12-07): butikerna som säljer
  // varumärkets produkter, ur listans fasett Butik (synliga säljare), tryckbara till
  // butikens sida. Varumärket självt räknas inte (J.Lindeberg säljer själv).
  const sellers =
    retailer.retailerType === 'brand'
      ? (baseFacets?.lists.retailers ?? []).flatMap((v) => {
          const r = getRetailer(v.value, retailersQuery.data ?? []);
          return r && r.id !== retailer.id ? [r] : [];
        })
      : [];
  const presence = [
    ...(retailer.presence.online ? ['E-handel'] : []),
    ...(retailer.presence.stores.length > 0 ? [`Butiker: ${retailer.presence.stores.join(', ')}`] : []),
  ];

  return (
    <View style={styles.container}>
      {/* Listan är skärmens skrollvy (brief 95); hero och texterna ligger överst i den. */}
      <FilteredProducts
        filters={filters}
        transitionAware
        onScroll={onScroll}
        contentBottom={insets.bottom + spacing.xxxl}
        // Rubriken Produkter → filterraden, som förut.
        headerGap={filterList.rowTop - spacing.sm - sectionTitleIcon.marginBottom}
        replaceList={filters.baseTotal === 0 ? <View /> : undefined}
        header={
      <>
        {/* Profil-hero (brief 65, gemensam med Samlingsdetalj): covern är målet för
            zoomen från varumärkeskortet. Rund logotyp + namn, områden, Följ. */}
        <ProfileHero
          boundary={{ id: b ?? retailer.id, group: PARTNER_BOUNDARY_GROUP }}
          width={width}
          height={coverHeight}
          parallaxStyle={parallaxStyle}
          cover={coverUrl ? <ProductImage uri={coverUrl} style={{ width, height: coverHeight }} /> : null}
          title={retailer.name}
          leading={<BrandLogo retailerId={retailer.id} initial={retailer.initial} size={logo.heroCircle} />}
          subtitle={retailerAreas.length > 0 ? retailerAreas.join(' · ') : undefined}
          follow={{
            followed,
            onPress: () => toggleFollowed(followKey),
            // Dummyantalet + 1 när användaren följer (brief 74).
            count: retailer.followers + (followed ? 1 : 0),
          }}
        />

        <Reanimated.View style={[styles.body, revealStyle]}>

          {/* Varumärke utan ägare (brief 112): ingen Om, det som saknas syns som frånvaro. */}
          {!retailer.unowned && (
          <>
          <SectionTitle
            title={
              retailer.retailerType === 'brand'
                ? 'Om varumärket'
                : retailer.retailerType === 'store'
                  ? 'Om butiken'
                  : 'Om tjänsten'
            }
            leadingIcon="info"
            style={styles.sectionTitle}
          />
          <View style={styles.textBlock}>
            <Text style={styles.paragraph}>{retailer.description}</Text>
            <Text style={styles.paragraph}>{retailer.values}</Text>
          </View>
          </>
          )}

          {/* Hållbarhet (brief 69–70): alltid; "Ej redovisat" utan index, certifikat och initiativ bara när de finns. */}
          <SustainabilitySection
            retailer={retailer}
            indexSeed={retailer.id}
            titleStyle={styles.sectionTitle}
            missingNote={retailer.unowned ? MISSING_NOTE_UNOWNED_BRAND : undefined}
          />

          {sellers.length > 0 && (
            <>
              <SectionTitle title="Säljs hos" leadingIcon="shopping-bag" style={styles.sectionTitle} />
              {/* Samma rader som Varumärken i Sparat → Följer: logotyp eller initialer, namn. */}
              {sellers.map((r) => (
                <ListRow
                  key={r.id}
                  title={r.name}
                  compact
                  thumb={<BrandLogo retailerId={r.id} initial={r.initial} size={listRow.compactThumb} />}
                  thumbRadius={listRow.compactThumb / 2}
                  onPress={() => router.push({ pathname: '/partner/[id]', params: { id: r.id } })}
                />
              ))}
            </>
          )}

          {presence.length > 0 && (
            <>
              <SectionTitle title="Finns" leadingIcon="map-pin" style={styles.sectionTitle} />
              <View style={styles.textBlock}>
                {presence.map((line) => (
                  <Text key={line} style={styles.paragraph}>
                    {line}
                  </Text>
                ))}
              </View>
            </>
          )}

          {collections.length > 0 && (
            <>
              <SectionTitle title="Samlingar" leadingIcon="folders" count={collections.length} style={styles.sectionTitle} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
                {collections.map((c) => (
                  <PartnerCard
                    key={c.id}
                    id={c.id}
                    name={c.name}
                    tag={c.tag}
                    imageUrl={c.imageUrl}
                    itemCount={collectionTotals[collections.indexOf(c)] ?? 0}
                    variant="style"
                  />
                ))}
              </ScrollView>
            </>
          )}

          {filters.baseTotal === 0 ? null : (
            // Antalet står i resultatraden (brief 78), inte i rubriken.
            <SectionTitle title="Produkter" leadingIcon="product" style={styles.sectionTitle} />
          )}
        </Reanimated.View>
      </>
        }
      />

      <EdgeFade
        // Bara blur, ingen mörk toning över bilden överst (samma blurlager och styrka).
        variant="clear"
        statusTint
        position="top"
        height={insets.top + barHeight + spacing.lg}
        blurHeight={insets.top + edgeBlur.topExtra}
      />
      <View style={[styles.topChrome, { paddingTop: insets.top }]} pointerEvents="box-none">
        <Reanimated.Text numberOfLines={1} style={[styles.topTitle, { top: insets.top }, titleStyle]}>
          {retailer.name}
        </Reanimated.Text>
        <TopBar
          tone="photo"
          left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }}
          right={[{ name: 'more-horizontal', accessibilityLabel: 'Fler val', onPress: openMenu }]}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  empty: {
    gap: spacing.lg,
  },
  emptyText: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
  // Temats bakgrund: hero-bilden glider in bakom innehållet (parallax).
  body: {
    paddingTop: spacing.sm,
    backgroundColor: t.colors.bg,
  },
  sectionTitle: {
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.sm,
  },
  // Rubriken "Produkter" → filterraden: totalt filterList.rowTop (brief 79).
  textBlock: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.sm,
  },
  paragraph: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  shelf: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.gutter,
  },
  topChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topTitle: {
    ...typography.body,
    fontFamily: typography.headline.fontFamily,
    position: 'absolute',
    left: spacing.screenMargin + touchTarget + spacing.sm,
    right: spacing.screenMargin + touchTarget + spacing.sm,
    height: touchTarget + spacing.sm * 2,
    lineHeight: touchTarget + spacing.sm * 2,
    textAlign: 'center',
    color: t.colors.textPrimary,
  },
}));
