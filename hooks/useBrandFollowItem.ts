// Menyvalet "Följ <märke>" / "Sluta följa <märke>" (brief 72), delat av
// produktkortets kontextmeny och mer-menyn på Produktdetalj. Samma följ-lagring
// som företagsprofilen (FollowedCollectionsContext + brandFollowKey).
// Återförsäljare, varumärken och samlingar från lib/db; null tills de hämtats.
// Sedan brief 112 har alla varumärken en sida och går att följa (även de utan
// ägare). Ikonen följer läget (brief 67). Långa namn kortas med ellipsis av
// menyraden (MenuRow, en rad). Valet bekräftas med följ-snackbaren (brief 73).
import { useFollowedCollections } from '../context/FollowedCollectionsContext';
import { getRetailerFollowKey } from '../lib/collections';
import { getBrandPage } from '../lib/brandPages';
import { useCollections, useRetailers } from '../lib/db/hooks';
import { useBrands } from '../lib/db/brands';
import { useFollowToggle } from './useFollowToggle';
import type { ContextMenuItem } from '../components/ProductContextMenu';
import type { Collection, Retailer } from '../types/catalog';

/** Nyckeln i följ-lagringen för en sida: varumärken utan ägare följs med sin slug. */
export function brandFollowKey(page: Retailer, retailers: readonly Retailer[], collections: readonly Collection[]): string {
  return page.unowned ? page.id : getRetailerFollowKey(page.id, retailers, collections);
}

export function useBrandFollowItem(brand: string): ContextMenuItem | null {
  const { isFollowed, toggleFollowed } = useFollowedCollections();
  const followToggle = useFollowToggle();
  const retailers = useRetailers().data;
  const brands = useBrands().data;
  const collections = useCollections().data?.collections;
  if (!retailers || !brands || !collections) return null;
  const profile = getBrandPage(brand, retailers, brands);
  if (!profile) return null;
  const key = brandFollowKey(profile, retailers, collections);
  const followed = isFollowed(key);
  return {
    label: followed ? `Sluta följa ${profile.name}` : `Följ ${profile.name}`,
    icon: followed ? 'company-check' : 'company-add',
    onPress: () => followToggle({ followed, company: true, name: profile.name, toggle: () => toggleFollowed(key) }),
  };
}
