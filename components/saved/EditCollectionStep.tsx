// Redigera en egen samling (brief 75, ersätter Byt namn): Sheet-steg med samma
// namnfält som Skapa samling och raden "Håll samlingen privat", förinställd
// efter samlingens läge. Spara är avstängt när namnet är tomt eller inget har
// ändrats; Avbryt = stäng lagret (X). Typen går inte att ändra; en önskelista
// är alltid privat och har bara namnfältet.
// Snackbar (fetstilta namn): namnbyte "<gammalt> heter nu <nytt>", annars
// "<namn> är nu privat/publik". Ändras båda visas snackbaren för namnet.
import { useState } from 'react';
import { Text, TextInput } from 'react-native';
import { useUserCollections } from '../../context/UserCollectionsContext';
import { SheetContent, useSheet, type SheetStep } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import Button from '../Button';
import { MAX_NAME, PrivateToggleRow, useCollectionNameStyles } from './CreateCollectionStep';
import type { UserCollection } from '../../types/catalog';
import { usePublicGate } from '../auth/usePublicGate';

/** Utkastet hör till steget, så att det står kvar efter inloggningsarket (Publik, brief 89). */
type Draft = { name: string; isPrivate: boolean };

export function makeEditCollectionStep(collection: UserCollection): SheetStep {
  const draft: Draft = { name: collection.name, isPrivate: collection.visibility === 'private' };
  return {
    title: collection.kind === 'wishlist' ? 'Redigera önskelista' : 'Redigera samling',
    render: () => <EditCollectionStep collection={collection} draft={draft} />,
  };
}

function EditCollectionStep({ collection, draft }: { collection: UserCollection; draft: Draft }) {
  const styles = useCollectionNameStyles();
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const { updateCollection } = useUserCollections();
  const { requestPublic, beforeSavePublic } = usePublicGate();
  const [name, setNameState] = useState(draft.name);
  const [isPrivate, setIsPrivateState] = useState(draft.isPrivate);
  const setName = (v: string) => {
    draft.name = v;
    setNameState(v);
  };
  const setIsPrivate = (v: boolean) => {
    draft.isPrivate = v;
    setIsPrivateState(v);
  };
  // Publik kräver ett riktigt konto: en gäst får inloggningsarket först (brief 89).
  const changePrivate = (v: boolean) => (v ? setIsPrivate(true) : requestPublic(() => setIsPrivate(false)));
  const [focused, setFocused] = useState(false);
  const trimmed = name.trim();
  const wishlist = collection.kind === 'wishlist';
  const visibility: UserCollection['visibility'] = isPrivate ? 'private' : 'public';
  const nameChanged = trimmed !== collection.name;
  const visibilityChanged = visibility !== collection.visibility;
  const canSave = trimmed.length > 0 && (nameChanged || visibilityChanged);

  // Blir samlingen publik bekräftas handle först, första gången (brief 89).
  const save = () => {
    if (!canSave) return;
    if (visibilityChanged && visibility === 'public') beforeSavePublic(apply);
    else apply();
  };

  const apply = () => {
    updateCollection(collection.id, { name: trimmed, visibility });
    sheet.close();
    if (nameChanged) {
      snackbar.show({ icon: 'edited', subject: collection.name, text: 'heter nu', object: trimmed });
    } else {
      snackbar.show({ icon: isPrivate ? 'private' : 'public', subject: trimmed, text: isPrivate ? 'är nu privat' : 'är nu publik' });
    }
  };

  return (
    <SheetContent
      footer={
        <Button disabled={!canSave} onPress={save}>
          Spara
        </Button>
      }
    >
      <Text style={styles.label} nativeID="edit-collection-label">
        {wishlist ? 'Namn på önskelistan' : 'Namn på samlingen'}
      </Text>
      <TextInput
        value={name}
        onChangeText={setName}
        maxLength={MAX_NAME}
        placeholder={wishlist ? 'Min önskelista' : 'Min samling'}
        placeholderTextColor={styles.placeholder.color}
        returnKeyType="done"
        onSubmitEditing={save}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectionColor={styles.input.color}
        accessibilityLabelledBy="edit-collection-label"
        accessibilityLabel={wishlist ? 'Namn på önskelistan' : 'Namn på samlingen'}
        style={[styles.input, focused && styles.inputFocused]}
      />
      {wishlist ? null : <PrivateToggleRow value={isPrivate} onChange={changePrivate} />}
    </SheetContent>
  );
}
