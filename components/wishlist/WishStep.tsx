// Detaljer per rad (brief 137, wireframes.md §11b; hette Önskemål till 2026-12-21): ägarens önskemål på en
// produkt i den egna önskelistan. Storlek (pillar ur produktens varianter, bara
// när det finns fler än en, "Valfri" förvald), Antal (stegare 1–10) och
// Kommentar (högst 140 tecken). Spara skriver till collection_items.
// Efter testet (2026-12-21): hjälptext överst, rubriker i `label` och
// `spacing.xl` mellan grupperna, `spacing.sm` mellan rubrik och kontroll.
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { makeStyles, typography, spacing, wishlist as wishlistTokens } from '../../theme';
import { SheetContent, useSheet, type SheetStep } from '../Sheet';
import Button from '../Button';
import Pill from '../Pill';
import QuantityStepper from './QuantityStepper';
import { useFieldStyles } from '../fieldStyles';
import { useUserCollections } from '../../context/UserCollectionsContext';
import { productUuid } from '../../lib/db/userData';
import { supabase } from '../../lib/supabase';
import type { UserCollection, Wish } from '../../types/catalog';

export const WISH_TEXT = {
  /** Sheetens titel (ägaren, 2026-12-21: "Detaljer", tidigare "Önskemål"). */
  title: 'Detaljer',
  /** Menyval och länkar: utan detaljer / med detaljer. */
  add: 'Lägg till detaljer',
  edit: 'Ändra detaljer',
  /** Mottagarens rubrik (WishDetails), oförändrad. */
  recipientTitle: 'Önskemål',
  /** Ägarens rubrik i ramen på Produktdetalj. */
  yours: 'Dina detaljer',
  size: 'Storlek',
  any: 'Valfri',
  quantity: 'Antal',
  intro: 'Ange storlek, antal eller en kommentar, så blir det rätt. Alla du delar listan med ser det.',
  note: 'Kommentar',
  notePlaceholder: 'T.ex. helst den mörka',
  save: 'Spara',
  /** Kortets tryckbara text när produkten har flera storlekar och ingen är vald (bara ägaren). */
  chooseSize: 'Välj storlek',
};

const DEFAULT_WISH: Wish = { variantId: null, size: null, quantity: 1, note: null };

/** Har raden några detaljer (storlek, antal över 1 eller kommentar)? */
export const hasWish = (wish: Wish | undefined) => !!formatWish(wish);

/** "Lägg till detaljer" utan detaljer, annars "Ändra detaljer". */
export const wishActionLabel = (wish: Wish | undefined) => (hasWish(wish) ? WISH_TEXT.edit : WISH_TEXT.add);

/** Önskemålen som en rad på kortet: "M · 2 st · helst den mörka". Tomma värden visas inte. */
export function formatWish(wish: Wish | undefined): string | undefined {
  if (!wish) return undefined;
  const parts = [wish.size, wish.quantity > 1 ? `${wish.quantity} st` : null, wish.note].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

export function makeWishStep(collection: UserCollection, productId: string, productName: string): SheetStep {
  return {
    title: WISH_TEXT.title,
    render: () => <WishForm collection={collection} productId={productId} productName={productName} />,
  };
}

type SizeOption = { variantId: string; size: string };

/** Produktens storlekar (en variant per storlek), i storleksordning. */
async function fetchSizes(productSlug: string): Promise<SizeOption[]> {
  const id = await productUuid(productSlug);
  if (!id) return [];
  const { data, error } = await supabase
    .from('variants')
    .select('id, size, size_sort')
    .eq('product_id', id)
    .not('size', 'is', null)
    .order('size_sort', { nullsFirst: false })
    .order('size');
  if (error) throw new Error(error.message);
  const seen = new Set<string>();
  return (data as { id: string; size: string }[]).flatMap((v) => {
    if (seen.has(v.size)) return [];
    seen.add(v.size);
    return [{ variantId: v.id, size: v.size }];
  });
}

function WishForm({ collection, productId }: { collection: UserCollection; productId: string; productName: string }) {
  const styles = useStyles();
  const fields = useFieldStyles();
  const sheet = useSheet();
  const { setWish, getUserCollection } = useUserCollections();
  const current = getUserCollection(collection.id)?.wishes?.[productId] ?? DEFAULT_WISH;
  const sizes = useQuery({ queryKey: ['variantSizes', productId], queryFn: () => fetchSizes(productId) });
  const [variantId, setVariantId] = useState<string | null>(current.variantId);
  const [quantity, setQuantity] = useState(current.quantity);
  const [note, setNote] = useState(current.note ?? '');
  const [focused, setFocused] = useState(false);
  const options = sizes.data ?? [];

  const save = () => {
    const trimmed = note.trim();
    setWish(collection.id, productId, {
      variantId,
      size: options.find((o) => o.variantId === variantId)?.size ?? (variantId === current.variantId ? current.size : null),
      quantity,
      note: trimmed ? trimmed : null,
    });
    sheet.close();
  };

  return (
    <SheetContent footer={<Button onPress={save}>{WISH_TEXT.save}</Button>}>
      <View style={styles.form}>
      <Text style={styles.intro}>{WISH_TEXT.intro}</Text>
      {options.length > 1 ? (
        <View style={styles.group}>
          <Text style={styles.label}>{WISH_TEXT.size}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            <Pill size="filter" haptics="selection" selected={variantId === null} onPress={() => setVariantId(null)}>
              {WISH_TEXT.any}
            </Pill>
            {options.map((o) => (
              <Pill
                key={o.variantId}
                size="filter"
                haptics="selection"
                selected={variantId === o.variantId}
                onPress={() => setVariantId(o.variantId)}
              >
                {o.size}
              </Pill>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View style={styles.group}>
        <Text style={styles.label}>{WISH_TEXT.quantity}</Text>
        <QuantityStepper value={quantity} max={wishlistTokens.quantityMax} onChange={setQuantity} label={WISH_TEXT.quantity} />
      </View>
      <View style={styles.group}>
        <Text style={styles.label} nativeID="wish-note-label">
          {WISH_TEXT.note}
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          maxLength={wishlistTokens.noteMax}
          placeholder={WISH_TEXT.notePlaceholder}
          placeholderTextColor={fields.placeholder.color}
          returnKeyType="done"
          onSubmitEditing={save}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={fields.input.color}
          accessibilityLabelledBy="wish-note-label"
          accessibilityLabel={WISH_TEXT.note}
          style={[fields.input, focused && fields.inputFocused]}
        />
        <Text style={styles.count}>{`${note.trim().length}/${wishlistTokens.noteMax}`}</Text>
      </View>
      </View>
    </SheetContent>
  );
}

const useStyles = makeStyles((t) => ({
  form: {
    gap: spacing.xl,
  },
  intro: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  // Gruppens rubrik: label i primärfärg, spacing.sm till kontrollen.
  label: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  group: {
    gap: spacing.sm,
  },
  pills: {
    gap: spacing.sm,
  },
  count: {
    ...typography.caption,
    color: t.colors.textTertiary,
    alignSelf: 'flex-end',
    marginTop: spacing.xs,
  },
}));
