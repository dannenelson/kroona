// Menyvalet "Följ <märke>" / "Sluta följa <märke>" (brief 72), delat av
// produktkortets kontextmeny och mer-menyn på Produktdetalj. Samma följ-lagring
// som företagsprofilen (FollowedCollectionsContext + getRetailerFollowKey).
// Återförsäljare och samlingar från lib/db (brief 87); null tills de hämtats.
// Bara när märket har en profil; annars null. Ikonen följer läget (brief 67).
// Långa namn kortas med ellipsis av menyraden (MenuRow, en rad). Valet
// bekräftas med följ-snackbaren (brief 73), utan miniatyr (logotypen är vektor).
import { useFollowedCollections } from '../context/FollowedCollectionsContext';
import { getRetailerFollowKey } from '../lib/collections';
import { getRetailerForBrand } from '../lib/catalog';
import { useCollections, useRetailers } from '../lib/db/hooks';
import { useFollowToggle } from './useFollowToggle';
import type { ContextMenuItem } from '../components/ProductContextMenu';

export function useBrandFollowItem(brand: string): ContextMenuItem | null {
  const { isFollowed, toggleFollowed } = useFollowedCollections();
  const followToggle = useFollowToggle();
  const retailers = useRetailers().data;
  const collections = useCollections().data?.collections;
  if (!retailers || !collections) return null;
  const profile = getRetailerForBrand(brand, retailers);
  if (!profile) return null;
  const key = getRetailerFollowKey(profile.id, retailers, collections);
  const followed = isFollowed(key);
  return {
    label: followed ? `Sluta följa ${profile.name}` : `Följ ${profile.name}`,
    icon: followed ? 'company-check' : 'company-add',
    onPress: () => followToggle({ followed, company: true, name: profile.name, toggle: () => toggleFollowed(key) }),
  };
}
