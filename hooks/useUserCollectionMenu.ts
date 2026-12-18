// Menyn för en egen samling (Fas 0, lokalt): Redigera (namn och synlighet, brief 75),
// Redigera innehåll, Dela (önskelistor: Dela önskelista, brief 137),
// Ta bort samling. Delas av Sparat (långt tryck och mer-knappen på raden) och
// ⋯-menyn på Samlingsdetalj (brief 74), så att flödena bara finns på ett ställe.
// Ta bort bekräftas med systemets dialogruta och följs av en snackbar.
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useUserCollections } from '../context/UserCollectionsContext';
import { useSheet } from '../components/Sheet';
import { useSnackbar } from '../components/Snackbar';
import { makeEditCollectionStep } from '../components/saved/EditCollectionStep';
import { makeShareWishlistStep } from '../components/wishlist/ShareWishlistStep';
import type { ContextMenuItem } from '../components/ProductContextMenu';
import type { UserCollection } from '../types/catalog';

type Options = {
  /** Miniatyr i Dela-snackbaren. */
  thumbUri?: string;
  /** Redigera innehåll; standard öppnar Samlingsdetalj i redigeringsläge. */
  onEditContent?: () => void;
  /** Efter att samlingen tagits bort (t.ex. tillbaka från Samlingsdetalj). */
  onDeleted?: () => void;
};

export function useUserCollectionMenu(): (c: UserCollection, options?: Options) => ContextMenuItem[] {
  const router = useRouter();
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const { deleteCollection } = useUserCollections();

  const confirmDelete = (c: UserCollection, onDeleted?: () => void) =>
    Alert.alert(`Ta bort ${c.name}?`, `${c.kind === 'wishlist' ? 'Önskelistan' : 'Samlingen'} tas bort. Produkterna finns kvar.`, [
      { text: 'Avbryt', style: 'cancel' },
      {
        text: 'Ta bort',
        style: 'destructive',
        onPress: () => {
          deleteCollection(c.id);
          onDeleted?.();
          snackbar.show({ icon: 'removed', subject: c.name, text: 'togs bort' });
        },
      },
    ]);

  return (c, { thumbUri, onEditContent, onDeleted } = {}) => [
    { label: 'Redigera', icon: 'edit', onPress: () => sheet.open(makeEditCollectionStep(c)) },
    {
      label: 'Redigera innehåll',
      icon: 'grid',
      onPress:
        onEditContent ?? (() => router.push({ pathname: '/collection/[id]', params: { id: c.id, edit: '1' } })),
    },
    // Önskelistor delas (brief 137, §11a); för samlingar är Dela kvar som platshållare.
    {
      label: 'Dela',
      icon: 'share',
      onPress:
        c.kind === 'wishlist'
          ? () => sheet.open(makeShareWishlistStep(c))
          : () => snackbar.show({ icon: 'share', text: 'Delning kommer senare', thumbUri }),
    },
    {
      label: c.kind === 'wishlist' ? 'Ta bort önskelista' : 'Ta bort samling',
      icon: 'trash',
      onPress: () => confirmDelete(c, onDeleted),
    },
  ];
}
