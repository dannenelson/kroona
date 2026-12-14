// Sparat (brief 35, wireframes.md §8, skiss "Kroona Sparat – ny struktur"):
// det man sparat och följer.
// - Header: "Sparat" + "+" (Sheet: Skapa samling). Flikar: Mina listor | Följer (brief 85).
// - Mina listor: "Sparade produkter" (specialrad, INTE en samling; Spara
//   sparar dit), avdelare, sedan egna samlingar. Rader (standard) eller kort,
//   valet sparas lokalt. Långt tryck: Öppna, Dela.
// - Följer: sektioner Varumärken, Personer (brief 37) och Samlingar som rader,
//   max 3 med "Visa alla" (expanderar på plats). Långt tryck: Öppna, Sluta
//   följa. Områden döljs (ingen följ-lagring för områden än).
import { useEffect, useId, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import ProductImage from '../../components/ProductImage';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, fonts, spacing, radius, listRow, iconSize, savedList } from '../../theme';
import { useSavedProducts } from '../../context/SavedProductsContext';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import { ALL_SAVED_ID, ALL_SAVED_NAME, useUserCollections } from '../../context/UserCollectionsContext';
import { useAreas, useCollections, usePeople, useProductsBySlugs, useRetailers } from '../../lib/db/hooks';
import { useBrands } from '../../lib/db/brands';
import { getBrandOrRetailerPage } from '../../lib/brandPages';
import { brandFollowKey } from '../../hooks/useBrandFollowItem';
import { useAreaSummaries, useCollectionSummaries, type Summary } from '../../lib/db/home';
import { useListTotals } from '../../lib/db/list';
import { currentSlug } from '../../data/productSlugs';
import type { Product } from '../../types/product';
import { sortByName } from '../../lib/sortByName';
import {
  getCurator,
  getRetailerCollections,
  getRetailerIdForBrandCollection,
} from '../../lib/collections';
import type { Collection } from '../../types/catalog';
import { cardImage } from '../../lib/catalog';
import type { Area, Person, Retailer, UserCollection } from '../../types/catalog';
import { tabBarSpace } from '../../components/CustomTabBar';
import { useScrollToTopOnTabPress } from '../../hooks/useScrollToTopOnTabPress';
import { ProductGridPlaceholder } from '../../components/LoadState';
import {
  COLLECTION_BOUNDARY_GROUP,
  PARTNER_BOUNDARY_GROUP,
  PROFILE_BOUNDARY_GROUP,
} from '../../components/product/productTransition';
import Avatar from '../../components/Avatar';
import TabHeader from '../../components/TabHeader';
import { REQUIRE_ACCOUNT_TEXT, useRequireAccount } from '../../components/auth/useRequireAccount';
import EdgeFade from '../../components/EdgeFade';
import BrandLogo from '../../components/BrandLogo';
import TextTabs from '../../components/TextTabs';
import IconButton from '../../components/IconButton';
import Button from '../../components/Button';
import ListRow from '../../components/ListRow';
import SegmentedIcons from '../../components/SegmentedIcons';
import Icon, { type IconName } from '../../components/Icon';
import CollectionMosaic from '../../components/CollectionMosaic';
import UserCollectionCard from '../../components/saved/UserCollectionCard';
import { useSheet } from '../../components/Sheet';
import { useFollowToggle } from '../../hooks/useFollowToggle';
import { useUserCollectionMenu } from '../../hooks/useUserCollectionMenu';
import { makeCreateStepOfKind } from '../../components/saved/CreateCollectionStep';
import type { ContextMenuItem } from '../../components/ProductContextMenu';

const TABS = ['Mina listor', 'Följer'] as const;
/** Samlingar eller Önskelistor (brief 83), samma textsegment som typvalet i Skapa. */
type ListKind = UserCollection['kind'];
const LIST_KINDS: { value: ListKind; label: string; text: string }[] = [
  { value: 'collection', label: 'Samlingar', text: 'Samlingar' },
  { value: 'wishlist', label: 'Önskelistor', text: 'Önskelistor' },
];
// Valet hålls under sessionen (inte lagrat).
let sessionListKind: ListKind = 'collection';
type ViewMode = 'rows' | 'cards';
const VIEW_MODES: { value: ViewMode; icon: IconName; label: string }[] = [
  { value: 'rows', icon: 'list', label: 'Rader' },
  { value: 'cards', icon: 'grid', label: 'Kort' },
];
const VIEW_MODE_KEY = '@kroona/savedViewMode';
/** Antal rader per Följer-sektion innan "Visa alla". */
const SECTION_PREVIEW = 3;

/** Rader eller kort, sparat lokalt (AsyncStorage). Standard: rader. */
function useViewMode(): [ViewMode, (m: ViewMode) => void] {
  const [mode, setMode] = useState<ViewMode>('rows');
  useEffect(() => {
    AsyncStorage.getItem(VIEW_MODE_KEY)
      .then((v) => {
        if (v === 'rows' || v === 'cards') setMode(v);
      })
      .catch(() => {});
  }, []);
  const set = (m: ViewMode) => {
    setMode(m);
    AsyncStorage.setItem(VIEW_MODE_KEY, m).catch(() => {});
  };
  return [mode, set];
}

/** Mosaikbilder för en egen lista: produkterna slås upp via slug (saknade hoppas över). */
const imagesFor = (ids: string[], PRODUCTS: readonly Product[]) =>
  ids
    .map((id) => cardImage(PRODUCTS.find((p) => p.id === currentSlug(id))))
    .filter((u): u is string => !!u)
    .slice(0, 4);

const countLabel = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function SavedScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  const router = useRouter();
  const sheet = useSheet();
  const { savedProducts } = useSavedProducts();
  const { userCollections } = useUserCollections();
  // Produkterna i de egna listorna hämtas via slug (brief 96: bara de som
  // visas, inte hela katalogen). Listorna är små.
  const listSlugs = useMemo(() => userCollections.flatMap((c) => c.productIds), [userCollections]);
  // Egna listor: även produkter som inte längre säljs (brief 111).
  const PRODUCTS = useProductsBySlugs(listSlugs, { includeUnavailable: true }).products;
  // A–Ö i svensk ordning vid visning (brief 42); Sparade produkter ligger fast först.
  // Segmentet Samlingar | Önskelistor (brief 83) väljer vilken lista som visas.
  const [listKind, setListKindState] = useState<ListKind>(sessionListKind);
  const setListKind = (k: ListKind) => {
    sessionListKind = k;
    setListKindState(k);
  };
  const items = useMemo(
    () => sortByName(userCollections, (c) => c.name).filter((c) => c.kind === listKind),
    [userCollections, listKind],
  );
  const [tab, setTab] = useState<(typeof TABS)[number]>('Mina listor');
  const [viewMode, setViewMode] = useViewMode();
  // "+" och tomläget öppnar Skapa med typen i segmentet förvald.
  // Egna listor kräver ett riktigt konto (brief 91): en gäst loggar in först,
  // sedan öppnas Skapa (som ersätter inloggningsarket).
  const requireAccount = useRequireAccount();
  const openCreate = () =>
    requireAccount(REQUIRE_ACCOUNT_TEXT.list, () => sheet.open(makeCreateStepOfKind(listKind)), {
      mode: 'open',
      closeAfter: false,
    });
  const wishlists = listKind === 'wishlist';

  const cardWidth = (width - spacing.screenMargin * 2 - spacing.gutter) / 2;
  // Redigera egna samlingar (Fas 0, lokalt): samma meny från långt tryck och
  // från "mer"-knappen på raden, delad med ⋯ på Samlingsdetalj (brief 74).
  const userCollectionMenu = useUserCollectionMenu();
  const collectionMenu = (c: UserCollection, thumb?: string) => userCollectionMenu(c, { thumbUri: thumb });
  // Önskelista: gåva och "Önskelista · N" i stället för lås och Privat (alltid privat, brief 75).
  const visibility = (c: UserCollection) => {
    const n = countLabel(c.productIds.filter((id) => PRODUCTS.some((p) => p.id === currentSlug(id))).length, 'produkt', 'produkter');
    if (c.kind === 'wishlist') return { subtitle: `Önskelista · ${n}`, icon: 'gift' as IconName };
    return {
      subtitle: `${c.visibility === 'public' ? 'Publik' : 'Privat'} · ${n}`,
      icon: (c.visibility === 'public' ? undefined : 'lock') as IconName | undefined,
    };
  };
  const savedSubtitle = countLabel(savedProducts.length, 'produkt', 'produkter');
  // Tryck på Sparat när Sparat redan visas: till toppen (brief 126). Båda
  // text-flikarna (Mina listor, Följer) ligger i samma skrollvy.
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnTabPress(scrollRef);

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: tabBarSpace(insets.bottom), flexGrow: 1 }}
      >
        {/* Rubrikraden på samma plats som de andra flikarna (brief 83). */}
        <TabHeader
          title="Sparat"
          right={
            <IconButton tone="theme" name="plus" accessibilityLabel={wishlists ? 'Ny önskelista' : 'Ny samling'} onPress={openCreate} />
          }
          style={styles.header}
        />
        <TextTabs items={TABS} selected={tab} onSelect={setTab} style={styles.tabs} />

        {tab === 'Mina listor' ? (
          <>
            {/* Sparade produkter överst, alltid som rad oavsett vyväljaren (brief 85),
                24 under flikarnas understrykning; sedan avdelare, verktygsraden och listan. */}
            {/* Mjuk fråga om inloggning för gäster (brief 89). */}
            <View style={styles.savedRow}>
              <SavedProductsRow subtitle={savedSubtitle} />
            </View>
            <View style={styles.divider} />
            <View style={styles.toolbar}>
              <SegmentedIcons items={LIST_KINDS} selected={listKind} onSelect={setListKind} />
              <SegmentedIcons items={VIEW_MODES} selected={viewMode} onSelect={setViewMode} />
            </View>

            {items.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>{wishlists ? 'Inga önskelistor än' : 'Inga samlingar än'}</Text>
                <Button variant="secondary" onPress={openCreate}>
                  {wishlists ? 'Skapa önskelista' : 'Skapa samling'}
                </Button>
              </View>
            ) : viewMode === 'rows' ? (
              <View>
                {items.map((c) => (
                  <CollectionListRow
                    key={c.id}
                    id={c.id}
                    title={c.name}
                    subtitle={visibility(c).subtitle}
                    subtitleIcon={visibility(c).icon}
                    images={imagesFor(c.productIds, PRODUCTS)}
                    menuItems={collectionMenu(c, imagesFor(c.productIds, PRODUCTS)[0])}
                    menuButton
                  />
                ))}
              </View>
            ) : (
              <View style={styles.grid}>
                {items.map((c) => (
                  <UserCollectionCard
                    key={c.id}
                    id={c.id}
                    name={c.name}
                    subtitle={visibility(c).subtitle}
                    subtitleIcon={visibility(c).icon}
                    images={imagesFor(c.productIds, PRODUCTS)}
                    width={cardWidth}
                    menuItems={collectionMenu(c, imagesFor(c.productIds, PRODUCTS)[0])}
                  />
                ))}
              </View>
            )}
          </>
        ) : (
          <FollowingTab />
        )}
      </ScrollView>
      {/* Mjuk kant mot statusfältet (brief 82). */}
      <EdgeFade position="top" />
    </View>
  );
}

/** "Sparade produkter": bokmärke i upphöjd ruta (rad 56/r14), brief 41; alltid som rad sedan brief 85. */
function SavedProductsTile({ size, tileRadius }: { size: number; tileRadius: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.savedTile, { width: size, height: size, borderRadius: tileRadius }]}>
      <Icon name="bookmark" color={styles.savedIcon.color} size={iconSize.lg} />
    </View>
  );
}

/** Specialraden "Sparade produkter" överst, med zoom till samma vy som samlingar. */
function SavedProductsRow({ subtitle }: { subtitle: string }) {
  const router = useRouter();
  const b = `${ALL_SAVED_ID}_${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <ListRow
      title={ALL_SAVED_NAME}
      subtitle={subtitle}
      thumb={<SavedProductsTile size={listRow.thumb} tileRadius={radius.card} />}
      thumbRadius={radius.card}
      boundary={{ id: b, group: COLLECTION_BOUNDARY_GROUP }}
      onPress={() => router.push({ pathname: '/collection/[id]', params: { id: ALL_SAVED_ID, b } })}
    />
  );
}

/** Samling som rad: mosaikthumb 56/r14 (kompakt 48/r12), zoom till Samlingsdetalj. */
function CollectionListRow({
  id,
  title,
  subtitle,
  subtitleIcon,
  images,
  menuItems,
  menuButton = false,
  compact = false,
}: {
  id: string;
  title: string;
  subtitle: string;
  subtitleIcon?: IconName;
  images: string[];
  menuItems: ContextMenuItem[];
  /** "Mer"-knapp till höger som öppnar samma meny (egna samlingar). */
  menuButton?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const styles = useStyles();
  const b = `${id}_${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const size = compact ? listRow.compactThumb : listRow.thumb;
  const thumbRadius = compact ? radius.control : radius.card;
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      subtitleIcon={subtitleIcon}
      compact={compact}
      thumb={
        <CollectionMosaic
          images={images}
          style={[styles.thumbMosaic, { width: size, height: size, borderRadius: thumbRadius }]}
        />
      }
      thumbRadius={thumbRadius}
      boundary={{ id: b, group: COLLECTION_BOUNDARY_GROUP }}
      onPress={() => router.push({ pathname: '/collection/[id]', params: { id, b } })}
      menuItems={menuItems}
      menuImageUri={images[0]}
      menuButton={menuButton}
    />
  );
}

/** Följer: Varumärken och Samlingar som rader i sektioner (brief 35). */
function FollowingTab() {
  const styles = useStyles();
  const router = useRouter();
  const { followedCollectionIds, toggleFollowed } = useFollowedCollections();
  const { followedPeopleIds, toggleFollowPerson } = useFollowedPeople();
  // "Sluta följa" ligger i radernas meny: bekräftas med följ-snackbaren (brief 73).
  const followToggle = useFollowToggle();
  // Små listor från Supabase (brief 87); antal och omslag från databasens
  // sammanfattningar (brief 96), inte hela katalogen.
  const retailersQuery = useRetailers();
  const collectionsQuery = useCollections();
  const areasQuery = useAreas();
  const peopleQuery = usePeople();
  // Varumärken utan ägare (brief 112) följs med sin slug.
  const brandsQuery = useBrands();
  const collectionSummaries = useCollectionSummaries().data;
  const areaSummaries = useAreaSummaries().data;
  const catalog = useMemo(
    () =>
      retailersQuery.data && collectionsQuery.data && areasQuery.data && peopleQuery.data && brandsQuery.data
        ? {
            brands: brandsQuery.data,
            retailers: retailersQuery.data,
            collections: collectionsQuery.data.collections,
            retailerCollections: collectionsQuery.data.retailerCollections,
            allCollections: collectionsQuery.data.all,
            areas: areasQuery.data,
            people: peopleQuery.data,
          }
        : undefined,
    [retailersQuery.data, collectionsQuery.data, areasQuery.data, peopleQuery.data, brandsQuery.data],
  );
  const people = useMemo(
    () =>
      sortByName(
        followedPeopleIds.flatMap((id) => catalog?.people.find((p) => p.id === id) ?? []),
        (p: Person) => p.name,
      ),
    [followedPeopleIds, catalog],
  );

  // Varumärken: följda direkt (återförsäljar-id) eller via sin varumärkessamling.
  // Samlingar: teman och kollektioner (inte varumärkens filtersamlingar).
  // Områden (brief 54): följs med områdets id i samma mängd som samlingar och varumärken.
  const { brands, collections, areas } = useMemo(() => {
    const brandMap = new Map<string, Retailer>();
    const cols: Collection[] = [];
    const areaList: Area[] = [];
    if (!catalog) return { brands: [], collections: cols, areas: areaList };
    for (const key of followedCollectionIds) {
      const area = catalog.areas.find((a) => a.id === key);
      if (area) {
        areaList.push(area);
        continue;
      }
      const c = catalog.allCollections.find((x) => x.id === key);
      if (c && c.filter.type !== 'brand') {
        cols.push(c);
        continue;
      }
      const retailerId = c ? getRetailerIdForBrandCollection(c, catalog.retailers) : key;
      const r = retailerId ? getBrandOrRetailerPage(retailerId, catalog.retailers, catalog.brands) : undefined;
      if (r && r.retailerType === 'brand') brandMap.set(r.id, r);
    }
    // A–Ö (brief 42); "Visa alla" visar då de tre första alfabetiskt först.
    return {
      brands: sortByName([...brandMap.values()], (r) => r.name),
      collections: sortByName(cols, (c) => c.name),
      areas: sortByName(areaList, (a) => a.name),
    };
  }, [followedCollectionIds, catalog]);
  // Varumärkenas antal produkter (när de saknar egna samlingar).
  const brandTotals = useListTotals(brands.map((r) => (r.brandName ? { brand: r.brandName } : { seller: r.id })));

  if (!catalog) return <ProductGridPlaceholder />;

  if (brands.length === 0 && people.length === 0 && collections.length === 0 && areas.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Det du följer samlas här.</Text>
        <Button onPress={() => router.navigate('/find')}>Utforska</Button>
      </View>
    );
  }

  return (
    <View>
      <Section
        title="Varumärken"
        items={brands}
        render={(r) => {
          const nCollections = getRetailerCollections(r.id, catalog.retailerCollections).length;
          return (
            <BrandRow
              key={r.id}
              retailer={r}
              subtitle={
                nCollections > 0
                  ? countLabel(nCollections, 'samling', 'samlingar')
                  : countLabel(brandTotals[brands.indexOf(r)] ?? 0, 'produkt', 'produkter')
              }
              onUnfollow={() =>
                followToggle({
                  followed: true,
                  company: true,
                  name: r.name,
                  toggle: () => toggleFollowed(brandFollowKey(r, catalog.retailers, catalog.collections)),
                })
              }
            />
          );
        }}
      />
      <Section
        title="Personer"
        items={people}
        render={(p) => (
          <PersonRow
            key={p.id}
            person={p}
            onUnfollow={() => followToggle({ followed: true, name: p.name, toggle: () => toggleFollowPerson(p.id) })}
          />
        )}
      />
      <Section
        title="Områden"
        items={areas}
        render={(a) => (
          <AreaRow
            key={a.id}
            area={a}
            summary={areaSummaries?.get(a.id)}
            onUnfollow={() => followToggle({ followed: true, name: a.name, toggle: () => toggleFollowed(a.id) })}
          />
        )}
      />
      <Section
        title="Samlingar"
        items={collections}
        render={(c) => {
          const curator = getCurator(c, catalog).name;
          const images = (collectionSummaries?.get(c.id)?.images ?? []).filter(Boolean).slice(0, 4);
          return (
            <CollectionListRow
              key={c.id}
              id={c.id}
              title={c.name}
              subtitle={`Av ${curator}`}
              images={images}
              compact
              menuItems={[
                {
                  label: 'Öppna',
                  icon: 'chevron-right',
                  navigation: true,
                  onPress: () => router.push({ pathname: '/collection/[id]', params: { id: c.id } }),
                },
                {
                  label: 'Sluta följa',
                  icon: 'user-add',
                  onPress: () =>
                    followToggle({
                      followed: true,
                      name: c.name,
                      toggle: () => toggleFollowed(c.id),
                      thumbUri: c.imageUrl ?? images[0],
                    }),
                },
              ]}
            />
          );
        }}
      />
    </View>
  );
}

/** Sektion med rubrik och "Visa alla" (bara vid fler än 3), expanderar på plats. */
function Section<T>({ title, items, render }: { title: string; items: T[]; render: (item: T) => ReactNode }) {
  const styles = useStyles();
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0) return null;
  const shown = expanded ? items : items.slice(0, SECTION_PREVIEW);
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
        {items.length > SECTION_PREVIEW && (
          <Pressable accessibilityRole="button" hitSlop={spacing.md} onPress={() => setExpanded((e) => !e)}>
            <Text style={styles.showAll}>{expanded ? 'Visa färre' : 'Visa alla'}</Text>
          </Pressable>
        )}
      </View>
      {shown.map(render)}
    </View>
  );
}

/** Varumärke som rad: rund avatar 48 (logotyp på platta, annars initialer, brief 47), zoom till Partnerdetalj. */
function BrandRow({ retailer, subtitle, onUnfollow }: { retailer: Retailer; subtitle: string; onUnfollow: () => void }) {
  const router = useRouter();
  const b = `${retailer.id}_${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const size = listRow.compactThumb;
  return (
    <ListRow
      title={retailer.name}
      subtitle={subtitle}
      compact
      thumb={<BrandLogo retailerId={retailer.id} initial={retailer.initial} size={size} />}
      thumbRadius={size / 2}
      boundary={{ id: b, group: PARTNER_BOUNDARY_GROUP }}
      onPress={() => router.push({ pathname: '/partner/[id]', params: { id: retailer.id, b } })}
      menuItems={[
        {
          label: 'Öppna',
          icon: 'chevron-right',
          navigation: true,
          onPress: () => router.push({ pathname: '/partner/[id]', params: { id: retailer.id } }),
        },
        { label: 'Sluta följa', icon: 'company-check', onPress: onUnfollow },
      ]}
    />
  );
}

/** Område som rad (brief 54): första produktens bild som thumb 48, antal produkter, öppnar Områdesdetalj. */
function AreaRow({ area, summary, onUnfollow }: { area: Area; summary?: Summary; onUnfollow: () => void }) {
  const router = useRouter();
  const styles = useStyles();
  const size = listRow.compactThumb;

  const open = () => router.push({ pathname: '/area/[id]', params: { id: area.id } });
  return (
    <ListRow
      title={area.name}
      subtitle={countLabel(summary?.count ?? 0, 'produkt', 'produkter')}
      compact
      thumb={
        <ProductImage
          uri={summary?.images[0] || undefined}
          style={[styles.thumbMosaic, { width: size, height: size, borderRadius: radius.card }]}
        />
      }
      thumbRadius={radius.card}
      onPress={open}
      menuImageUri={summary?.images[0] || undefined}
      menuItems={[
        { label: 'Öppna', icon: 'chevron-right', navigation: true, onPress: open },
        { label: 'Sluta följa', icon: 'user-add', onPress: onUnfollow },
      ]}
    />
  );
}

/** Person som rad (brief 37): rund avatar 48, "@handle", zoom till profilvyn. */
function PersonRow({ person, onUnfollow }: { person: Person; onUnfollow: () => void }) {
  const router = useRouter();
  const b = `${person.id}_${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const size = listRow.compactThumb;
  return (
    <ListRow
      title={person.name}
      subtitle={`@${person.handle}`}
      compact
      thumb={<Avatar personId={person.userId ?? person.id} name={person.name} handle={person.handle} imageUrl={person.avatarUrl} size={size} />}
      thumbRadius={size / 2}
      boundary={{ id: b, group: PROFILE_BOUNDARY_GROUP }}
      onPress={() => router.push({ pathname: '/profile/[id]', params: { id: person.id, b } })}
      menuItems={[
        {
          label: 'Öppna',
          icon: 'chevron-right',
          navigation: true,
          onPress: () => router.push({ pathname: '/profile/[id]', params: { id: person.id } }),
        },
        { label: 'Sluta följa', icon: 'user-check', onPress: onUnfollow },
      ]}
    />
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  header: {
    marginBottom: spacing.md,
  },
  title: {
    ...typography.title1,
    color: t.colors.textPrimary,
  },
  tabs: {
    flexGrow: 0,
  },
  // Flikarnas understrykning → Sparade produkter (brief 85).
  savedRow: {
    marginTop: savedList.tabsToSaved,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.md,
  },
  divider: {
    height: 1, // hårlinje som skissens avdelare
    marginHorizontal: spacing.screenMargin,
    marginVertical: spacing.xs,
    backgroundColor: t.colors.sep,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.gutter,
    rowGap: spacing.xl,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.sm,
  },
  savedTile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
    backgroundColor: t.colors.surfaceRaised,
  },
  savedIcon: {
    color: t.colors.textPrimary,
  },
  thumbMosaic: {
    borderCurve: 'continuous',
  },
  section: {
    paddingTop: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenMargin,
    paddingBottom: spacing.xs,
  },
  sectionTitle: {
    ...typography.title2,
    color: t.colors.textPrimary,
  },
  showAll: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxl,
  },
  emptyText: {
    ...typography.body,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
}));
