import { View, ScrollView, StyleSheet } from 'react-native';
import { spacing } from '../theme';
import { usePeople, useRetailers } from '../lib/db/hooks';
import { ShelfPlaceholder } from './LoadState';
import { useFollowedPeople } from '../context/FollowedPeopleContext';
import { useDiscoverBrandTiles } from './DiscoverBrandsRow';
import { hasSustainability } from './partner/SustainabilitySection';
import SectionTitle from './SectionTitle';
import ProfileCard, { PROFILE_CARD_SIZE } from './ProfileCard';

type Circle =
  | { kind: 'brand'; key: string; name: string; initial: string; partnerId: string }
  | { kind: 'person'; key: string; name: string; initial: string; personId: string; handle: string };

/**
 * "Fler i din stil" (brief 43): cirklar (76 px, namn under) för varumärken och
 * personer, blandade. Cirkel betyder identitet: inga samlingar eller innehåll
 * här. Varumärkena väljs som i DiscoverBrandsRow (i din följda stil, inte redan
 * följda); personerna är de du inte följer än. Tryck öppnar Partnerdetalj
 * respektive profil. Hyllan döljs om inget finns.
 * Brief 69: företag med hållbarhetsdata (DUMMYDATA, i dag Återbruket och
 * Budrummet) ligger först, så att hållbarhetssektionen går att hitta i demot.
 */
export default function MoreInYourStyleRow() {
  const { tiles: brandTiles, loading: brandsLoading } = useDiscoverBrandTiles();
  const { isFollowingPerson } = useFollowedPeople();
  // Små listor (organisationer, personer); varumärkenas antal från databasen (brief 96).
  const retailersQuery = useRetailers();
  const peopleQuery = usePeople();
  const RETAILERS = retailersQuery.data ?? [];
  const PEOPLE = peopleQuery.data ?? [];

  const brands: Circle[] = brandTiles.flatMap((tile) => {
    const partnerId = RETAILERS.find((r) => r.retailerType === 'brand' && r.brandName === tile.brand)?.id;
    return partnerId
      ? [{ kind: 'brand', key: `b-${tile.brand}`, name: tile.brand, initial: tile.brand[0].toUpperCase(), partnerId }]
      : [];
  });
  // Hem är redaktionellt: bara de påhittade personerna (brief 144a).
  const people: Circle[] = PEOPLE.filter((p) => p.featured && !isFollowingPerson(p.id)).map((p) => ({
    kind: 'person',
    key: `p-${p.id}`,
    name: p.name,
    initial: p.initial,
    personId: p.id,
    handle: p.handle,
  }));

  const withSustainability: Circle[] = RETAILERS.filter(hasSustainability)
    .filter((r) => !brands.some((b) => b.kind === 'brand' && b.partnerId === r.id))
    .map((r) => ({ kind: 'brand', key: `r-${r.id}`, name: r.name, initial: r.initial, partnerId: r.id }));

  // Först företag med hållbarhetsdata, sedan varannan varumärke, varannan person, resten sist.
  const circles: Circle[] = [...withSustainability];
  for (let i = 0; i < Math.max(brands.length, people.length); i++) {
    if (brands[i]) circles.push(brands[i]);
    if (people[i]) circles.push(people[i]);
  }

  if (brandsLoading || retailersQuery.isPending || peopleQuery.isPending) {
    return <ShelfPlaceholder card={{ width: PROFILE_CARD_SIZE, height: PROFILE_CARD_SIZE }} round count={4} />;
  }
  if (circles.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionTitle title="Fler i din stil" style={styles.title} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {circles.map((c) =>
          c.kind === 'brand' ? (
            <ProfileCard key={c.key} name={c.name} initial={c.initial} partnerId={c.partnerId} />
          ) : (
            <ProfileCard key={c.key} name={c.name} initial={c.initial} personId={c.personId} handle={c.handle} />
          ),
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.xxl,
  },
  title: {
    paddingHorizontal: spacing.screenMargin,
  },
  scroll: {
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.lg,
  },
});
