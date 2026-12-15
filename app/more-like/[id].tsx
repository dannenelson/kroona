// "Mer som <namn>" (brief 127), från "Hitta fler" på en egen samling eller
// önskelista: produkter i samma kategorier eller från samma varumärken, utom de
// som redan ligger i listan. Urvalet görs av listmotorn (like_products).
import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import SelectionScreen from '../../components/SelectionScreen';
import { useUserCollections } from '../../context/UserCollectionsContext';
import { currentSlug } from '../../data/productSlugs';
import type { ListSelection } from '../../lib/db/list';

export default function MoreLikeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const collection = useUserCollections().getUserCollection(id);
  // Urvalet ligger fast medan vyn är öppen: sparar man en produkt härifrån i
  // samlingen ska listan inte laddas om och hoppa. Nästa gång är den borta.
  const [selection, setSelection] = useState<ListSelection>();
  if (!selection && collection) setSelection({ like_products: collection.productIds.map(currentSlug).sort() });

  return (
    <SelectionScreen
      title={collection ? `Mer som ${collection.name}` : 'Mer som samlingen'}
      selection={selection}
      emptyText="Det finns inga fler liknande produkter just nu."
    />
  );
}
