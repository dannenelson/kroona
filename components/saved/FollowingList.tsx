// Det man följer (brief 35, 127): Sparat → Följer visar de tre senast följda per
// typ och "Visa alla" vid rubriken (brief 128) öppnar en egen listvy (app/following/[type].tsx) med
// samma rader. Mer-knappen och långt tryck har samma meny: Sluta följa och Dela.
import { useId } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { makeStyles, typography, spacing, radius, listRow, touchTarget, motion } from '../../theme';
import { useFollowedCollections } from '../../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../../context/FollowedPeopleContext';
import { useFollowing, type Following } from '../../hooks/useFollowing';
import { useFollowToggle } from '../../hooks/useFollowToggle';
import { useAreaSummaries, useCollectionSummaries } from '../../lib/db/home';
import { useListTotals } from '../../lib/db/list';
import { getCurator, getRetailerCollections } from '../../lib/collections';
import { FOLLOW_TYPES, type FollowType, type FollowedCompany } from '../../lib/following';
import type { Area, Collection, Person } from '../../types/catalog';
import { PARTNER_BOUNDARY_GROUP, PROFILE_BOUNDARY_GROUP } from '../product/productTransition';
import type { ContextMenuItem } from '../ProductContextMenu';
import type { IconName } from '../Icon';
import Avatar from '../Avatar';
import BrandLogo from '../BrandLogo';
import Button from '../Button';
import ListRow from '../ListRow';
import { LoadError, ProductGridPlaceholder } from '../LoadState';
import ProductImage from '../ProductImage';
import { useSnackbar } from '../Snackbar';
import CollectionListRow from './CollectionListRow';
import { profileParam } from '../../lib/ownProfile';

/** Antal rader per typ i Sparat innan "Visa alla". */
const SECTION_PREVIEW = 3;

const countLabel = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Fliken Följer i Sparat. */
export function FollowingTab() {
  const styles = useStyles();
  const router = useRouter();
  const { data, isError, refetch } = useFollowing();

  if (!data) return isError ? <LoadError onRetry={refetch} /> : <ProductGridPlaceholder />;

  const sections = FOLLOW_TYPES.filter(({ type }) => data.byType[type].length > 0);
  if (sections.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Det du följer samlas här.</Text>
        <Button onPress={() => router.navigate('/find')}>Utforska</Button>
      </View>
    );
  }
  return (
    <View>
      {sections.map(({ type, title }) => {
        const count = data.byType[type].length;
        return (
          <View key={type} style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                {title}
              </Text>
              {count > SECTION_PREVIEW ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Visa alla, ${title}`}
                  hitSlop={(touchTarget - typography.label.lineHeight) / 2}
                  onPress={() => router.push({ pathname: '/following/[type]', params: { type } })}
                  style={({ pressed }) => pressed && styles.showAllPressed}
                >
                  <Text style={styles.showAll}>Visa alla</Text>
                </Pressable>
              ) : null}
            </View>
            <FollowingRows type={type} data={data} limit={SECTION_PREVIEW} />
          </View>
        );
      })}
    </View>
  );
}

/** Raderna för en typ, senast följd först. */
export function FollowingRows({ type, data, limit }: { type: FollowType; data: Following; limit?: number }) {
  const { byType } = data;
  switch (type) {
    case 'brands':
    case 'stores':
      return <CompanyRows companies={byType[type].slice(0, limit)} data={data} />;
    case 'people':
      return byType.people.slice(0, limit).map((p) => <PersonRow key={p.id} person={p} />);
    case 'areas':
      return byType.areas.slice(0, limit).map((a) => <AreaRow key={a.id} area={a} />);
    case 'collections':
      return byType.collections
        .slice(0, limit)
        .map((c) => <FollowedCollectionRow key={c.id} collection={c} curator={getCurator(c, data).name} />);
  }
}

/** Menyn för något man följer: Sluta följa <namn> (följ-snackbaren) och Dela (platshållare). */
function useFollowingMenu() {
  const followToggle = useFollowToggle();
  const snackbar = useSnackbar();
  return (item: {
    name: string;
    icon: IconName;
    toggle: () => void;
    company?: boolean;
    thumbUri?: string;
  }): ContextMenuItem[] => [
    {
      label: `Sluta följa ${item.name}`,
      icon: item.icon,
      onPress: () =>
        followToggle({
          followed: true,
          name: item.name,
          toggle: item.toggle,
          company: item.company,
          thumbUri: item.thumbUri,
        }),
    },
    {
      label: 'Dela',
      icon: 'share',
      onPress: () => snackbar.show({ icon: 'share', text: 'Delning kommer senare', thumbUri: item.thumbUri }),
    },
  ];
}

/** Varumärken och butiker: antal samlingar, annars antal produkter (hos butiken: det den säljer). */
function CompanyRows({ companies, data }: { companies: FollowedCompany[]; data: Following }) {
  const totals = useListTotals(
    companies.map(({ page }) => (page.brandName ? { brand: page.brandName } : { seller: page.id })),
  );
  return companies.map((c, i) => {
    const collections = getRetailerCollections(c.page.id, data.retailerCollections).length;
    return (
      <CompanyRow
        key={c.page.id}
        company={c}
        subtitle={
          collections > 0
            ? countLabel(collections, 'samling', 'samlingar')
            : countLabel(totals[i] ?? 0, 'produkt', 'produkter')
        }
      />
    );
  });
}

/** Företag som rad: rund logotyp 48 (annars initialer, brief 47), zoom till Partnerdetalj. */
function CompanyRow({ company: { page, keys }, subtitle }: { company: FollowedCompany; subtitle: string }) {
  const router = useRouter();
  const { toggleFollowed } = useFollowedCollections();
  const menu = useFollowingMenu();
  const b = `${page.id}_${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const size = listRow.compactThumb;
  return (
    <ListRow
      title={page.name}
      subtitle={subtitle}
      compact
      thumb={<BrandLogo retailerId={page.id} initial={page.initial} size={size} />}
      thumbRadius={size / 2}
      boundary={{ id: b, group: PARTNER_BOUNDARY_GROUP }}
      onPress={() => router.push({ pathname: '/partner/[id]', params: { id: page.id, b } })}
      menuItems={menu({
        name: page.name,
        icon: 'company-check',
        company: true,
        toggle: () => keys.forEach(toggleFollowed),
      })}
      menuButton
    />
  );
}

/** Person som rad (brief 37): rund avatar 48, "@handle", zoom till profilvyn. */
function PersonRow({ person }: { person: Person }) {
  const router = useRouter();
  const { toggleFollowPerson } = useFollowedPeople();
  const menu = useFollowingMenu();
  const b = `${person.id}_${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const size = listRow.compactThumb;
  return (
    <ListRow
      title={person.name}
      subtitle={`@${person.handle}`}
      compact
      thumb={
        <Avatar
          personId={person.userId ?? person.id}
          name={person.name}
          handle={person.handle}
          imageUrl={person.avatarUrl}
          size={size}
        />
      }
      thumbRadius={size / 2}
      boundary={{ id: b, group: PROFILE_BOUNDARY_GROUP }}
      onPress={() => router.push({ pathname: '/profile/[id]', params: { id: profileParam(person), b } })}
      menuItems={menu({ name: person.name, icon: 'user-check', toggle: () => toggleFollowPerson(person.id) })}
      menuButton
    />
  );
}

/** Område som rad (brief 54): första produktens bild som thumb 48, öppnar Områdesdetalj. */
function AreaRow({ area }: { area: Area }) {
  const router = useRouter();
  const styles = useStyles();
  const { toggleFollowed } = useFollowedCollections();
  const menu = useFollowingMenu();
  const summary = useAreaSummaries().data?.get(area.id);
  const image = summary?.images[0] || undefined;
  const size = listRow.compactThumb;
  return (
    <ListRow
      title={area.name}
      subtitle={countLabel(summary?.count ?? 0, 'produkt', 'produkter')}
      compact
      thumb={
        <ProductImage uri={image} style={[styles.thumb, { width: size, height: size, borderRadius: radius.card }]} />
      }
      thumbRadius={radius.card}
      onPress={() => router.push({ pathname: '/area/[id]', params: { id: area.id } })}
      menuImageUri={image}
      menuItems={menu({ name: area.name, icon: 'user-add', toggle: () => toggleFollowed(area.id) })}
      menuButton
    />
  );
}

/** Kroonas, ett företags eller en persons samling som rad. */
function FollowedCollectionRow({ collection, curator }: { collection: Collection; curator: string }) {
  const { toggleFollowed } = useFollowedCollections();
  const menu = useFollowingMenu();
  const images = (useCollectionSummaries().data?.get(collection.id)?.images ?? []).filter(Boolean).slice(0, 4);
  return (
    <CollectionListRow
      id={collection.id}
      title={collection.name}
      subtitle={`Av ${curator}`}
      images={images}
      compact
      menuItems={menu({
        name: collection.name,
        icon: 'user-add',
        toggle: () => toggleFollowed(collection.id),
        thumbUri: collection.imageUrl || images[0],
      })}
      menuButton
    />
  );
}

const useStyles = makeStyles((t) => ({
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
  showAllPressed: {
    opacity: motion.pressedOpacity,
  },
  showAll: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  thumb: {
    borderCurve: 'continuous',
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
