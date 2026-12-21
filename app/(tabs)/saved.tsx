// Sparat (brief 35, wireframes.md §8, skiss "Kroona Sparat – ny struktur"):
// det man sparat och följer.
// - Header: "Sparat" + "+" (Sheet: Skapa samling). Flikar: Mina listor | Följer (brief 85).
// - Mina listor: "Sparade produkter" (specialrad, INTE en samling; Spara
//   sparar dit), avdelare, sedan egna samlingar. Rader (standard) eller kort,
//   valet sparas lokalt. Långt tryck: Öppna, Dela.
// - Följer: sektioner per typ, de tre senast följda och "Visa alla (N)" till
//   en egen listvy (brief 127, components/saved/FollowingList.tsx).
// - Info till höger om segmentet Samlingar | Önskelistor: vad de är och hur man
//   sparar (brief 127, 129).
import { useEffect, useId, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, fonts, spacing, radius, listRow, iconSize, savedList, segmented, touchTarget } from '../../theme';
import { useSavedProducts } from '../../context/SavedProductsContext';
import { ALL_SAVED_ID, ALL_SAVED_NAME, useUserCollections } from '../../context/UserCollectionsContext';
import { useProductsBySlugs } from '../../lib/db/hooks';
import { currentSlug } from '../../data/productSlugs';
import type { Product } from '../../types/product';
import { sortByName } from '../../lib/sortByName';
import { cardImage } from '../../lib/catalog';
import type { UserCollection } from '../../types/catalog';
import { tabBarSpace } from '../../components/CustomTabBar';
import { useScrollToTopOnTabPress } from '../../hooks/useScrollToTopOnTabPress';
import { COLLECTION_BOUNDARY_GROUP } from '../../components/product/productTransition';
import TabHeader from '../../components/TabHeader';
import { REQUIRE_ACCOUNT_TEXT, useRequireAccount } from '../../components/auth/useRequireAccount';
import EdgeFade from '../../components/EdgeFade';
import TextTabs from '../../components/TextTabs';
import IconButton from '../../components/IconButton';
import Button from '../../components/Button';
import ListRow from '../../components/ListRow';
import SegmentedIcons from '../../components/SegmentedIcons';
import Icon, { type IconName } from '../../components/Icon';
import CollectionListRow from '../../components/saved/CollectionListRow';
import { FollowingTab } from '../../components/saved/FollowingList';
import { useOpenListInfo } from '../../components/saved/ListInfoSheet';
import UserCollectionCard from '../../components/saved/UserCollectionCard';
import { useSheet } from '../../components/Sheet';
import { useUserCollectionMenu } from '../../hooks/useUserCollectionMenu';
import { makeCreateStepOfKind } from '../../components/saved/CreateCollectionStep';
import { isShared, useSharedWishlists, useWishlistSharing, type SharedWishlist } from '../../lib/db/wishlists';
import { useSharedWishlistMenu } from '../../hooks/useSharedWishlistMenu';
import { getSavedListKind, onSavedListKind, onShowShared, setSavedListKind, takeSharedRequest } from '../../lib/savedListKind';

const TABS = ['Mina listor', 'Delat med mig', 'Följer'] as const;
type Tab = (typeof TABS)[number];
/** Samlingar eller Önskelistor (brief 83), samma textsegment som typvalet i Skapa. */
type ListKind = UserCollection['kind'];
const LIST_KINDS: { value: ListKind; label: string; text: string }[] = [
  { value: 'collection', label: 'Samlingar', text: 'Samlingar' },
  { value: 'wishlist', label: 'Önskelistor', text: 'Önskelistor' },
];

type ViewMode = 'rows' | 'cards';
const VIEW_MODES: { value: ViewMode; icon: IconName; label: string }[] = [
  { value: 'rows', icon: 'list', label: 'Rader' },
  { value: 'cards', icon: 'grid', label: 'Kort' },
];
const VIEW_MODE_KEY = '@kroona/savedViewMode';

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
  const openListInfo = useOpenListInfo();
  const { savedProducts } = useSavedProducts();
  const { userCollections } = useUserCollections();
  // Produkterna i de egna listorna hämtas via slug (brief 96: bara de som
  // visas, inte hela katalogen). Listorna är små.
  // Delat med mig (brief 137, §11c.7; egen flik efter testet): listor som andra delat.
  const sharedQuery = useSharedWishlists();
  const shared = sharedQuery.lists;
  const listSlugs = useMemo(
    () => [...userCollections.flatMap((c) => c.productIds), ...shared.flatMap((l) => l.productIds)],
    [userCollections, shared],
  );
  // Egna listor: även produkter som inte längre säljs (brief 111).
  const PRODUCTS = useProductsBySlugs(listSlugs, { includeUnavailable: true }).products;
  // A–Ö i svensk ordning vid visning (brief 42); Sparade produkter ligger fast först.
  // Segmentet Samlingar | Önskelistor (brief 83) väljer vilken lista som visas.
  // Valet hålls under sessionen (lib/savedListKind.ts).
  const [listKind, setListKindState] = useState<ListKind>(getSavedListKind);
  const setListKind = (k: ListKind) => setSavedListKind(k);
  const items = useMemo(
    () => sortByName(userCollections, (c) => c.name).filter((c) => c.kind === listKind),
    [userCollections, listKind],
  );
  const [tab, setTab] = useState<Tab>(() => (takeSharedRequest() ? 'Delat med mig' : 'Mina listor'));
  useEffect(
    () =>
      onSavedListKind((k) => {
        setListKindState(k);
        setTab('Mina listor');
      }),
    [],
  );
  // "Visa" efter att man gått med i en delad lista: fliken Delat med mig.
  useEffect(
    () =>
      onShowShared(() => {
        takeSharedRequest();
        setTab('Delat med mig');
      }),
    [],
  );
  // Fliken syns bara med minst en delad lista; lämnar man den sista: Mina listor.
  const hasShared = shared.length > 0;
  const tabs = useMemo(() => TABS.filter((t) => t !== 'Delat med mig' || hasShared), [hasShared]);
  const sharedLoaded = sharedQuery.isFetched;
  useEffect(() => {
    if (tab === 'Delat med mig' && sharedLoaded && !hasShared) setTab('Mina listor');
  }, [tab, sharedLoaded, hasShared]);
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
  const sharedMenu = useSharedWishlistMenu();
  const sharedSubtitle = (l: SharedWishlist) =>
    `Från ${l.ownerName} · ${countLabel(
      l.productIds.filter((id) => PRODUCTS.some((p) => p.id === currentSlug(id))).length,
      'produkt',
      'produkter',
    )}`;

  const cardWidth = (width - spacing.screenMargin * 2 - spacing.gutter) / 2;
  // Redigera egna samlingar (Fas 0, lokalt): samma meny från långt tryck och
  // från "mer"-knappen på raden, delad med ⋯ på Samlingsdetalj (brief 74).
  const userCollectionMenu = useUserCollectionMenu();
  const collectionMenu = (c: UserCollection, thumb?: string) => userCollectionMenu(c, { thumbUri: thumb });
  // Önskelista: gåva och "Önskelista · N" i stället för lås och Privat (alltid privat, brief 75).
  // Delad önskelista (brief 137, §11a.3): "Önskelista · N produkter · Delad".
  const sharing = useWishlistSharing();
  const visibility = (c: UserCollection) => {
    const n = countLabel(c.productIds.filter((id) => PRODUCTS.some((p) => p.id === currentSlug(id))).length, 'produkt', 'produkter');
    if (c.kind === 'wishlist') {
      return { subtitle: `Önskelista · ${n}${isShared(sharing.get(c.id)) ? ' · Delad' : ''}`, icon: 'gift' as IconName };
    }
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
        <TextTabs items={tabs} selected={tab} onSelect={setTab} style={styles.tabs} />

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
              <View style={styles.kindGroup}>
                <SegmentedIcons items={LIST_KINDS} selected={listKind} onSelect={setListKind} />
                <IconButton
                  name="info"
                  variant="bare"
                  accessibilityLabel="Om samlingar och önskelistor"
                  onPress={openListInfo}
                  style={styles.info}
                />
              </View>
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
        ) : tab === 'Delat med mig' ? (
          <>
            {/* Delat med mig (rättelse efter brief 137): listor som andra delat,
                samma rad- och kortvy som Mina listor. */}
            <View style={[styles.toolbar, styles.toolbarEnd]}>
              <SegmentedIcons items={VIEW_MODES} selected={viewMode} onSelect={setViewMode} />
            </View>
            {viewMode === 'rows' ? (
              <View>
                {shared.map((l) => (
                  <CollectionListRow
                    key={l.slug}
                    id={l.slug}
                    title={l.name}
                    subtitle={sharedSubtitle(l)}
                    subtitleIcon="gift"
                    images={imagesFor(l.productIds, PRODUCTS)}
                    menuItems={sharedMenu(l)}
                    menuButton
                  />
                ))}
              </View>
            ) : (
              <View style={styles.grid}>
                {shared.map((l) => (
                  <UserCollectionCard
                    key={l.slug}
                    id={l.slug}
                    name={l.name}
                    subtitle={sharedSubtitle(l)}
                    subtitleIcon="gift"
                    images={imagesFor(l.productIds, PRODUCTS)}
                    width={cardWidth}
                    menuItems={sharedMenu(l)}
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
  // Segmentet och info intill; luften däremellan är knappens egen tryckyta.
  kindGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Tryckytan 44 är högre än segmentet: raden behåller segmentets höjd.
  info: {
    marginVertical: -(touchTarget - (segmented.itemHeight + segmented.padding * 2)) / 2,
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
  // Delat med mig: bara vyväljaren, högerställd som i Mina listor.
  toolbarEnd: {
    justifyContent: 'flex-end',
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
