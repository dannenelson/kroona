// "Liknande <produktnamn>" (brief 131), från Visa liknande i produktmenyerna och
// Visa fler vid Liknande på Produktdetalj: samma urval som sektionen, hela listan.
import { useMemo } from 'react';
import { useLocalSearchParams } from 'expo-router';
import SelectionScreen from '../../components/SelectionScreen';
import { useProduct } from '../../lib/db/hooks';
import { similarSelection } from '../../lib/similar';

const NONE = 'Det finns inga liknande produkter just nu.';

export default function SimilarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useProduct(id);
  const product = query.data?.products[0];
  // Väntar på den riktiga produkten (förhandsdata ur ett kort saknar kategori).
  const ready = product && !query.data?.partial ? product : undefined;
  const selection = useMemo(() => (ready ? similarSelection(ready) : undefined), [ready]);
  const title = product ? `Liknande ${product.name}` : 'Liknande';

  return (
    <SelectionScreen
      title={title}
      // Produkten finns inte alls: tomt urval i stället för evig platshållare.
      selection={selection ?? (query.isSuccess && !product ? { similar_to: id } : undefined)}
      emptyText={NONE}
      onRetry={query.isError && !ready ? () => void query.refetch() : undefined}
    />
  );
}
