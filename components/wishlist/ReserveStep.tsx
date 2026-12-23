// Reservera (brief 137, wireframes.md §11d.4–5): sheet "Reservera <produkt>?"
// (önskemålen som märkta rader under "Önskemål", WishDetails, sedan 2026-12-21)
// med ägarens önskemål, antal (bara när fler än en är lediga) och texten om
// vem som ser reservationen. Ett nytt anrop ersätter den egna reservationen
// (brief 136), så samma sheet ändrar antalet.
// Svaren: ok → snackbaren "Du har reserverat <produkt>"; taken → "Någon hann
// före. Den är redan reserverad." och läget läses om; unavailable → "Den säljs
// inte längre."; denied → det allmänna felet.
import { useState } from 'react';
import { Text, View } from 'react-native';
import { makeStyles, typography, spacing } from '../../theme';
import { SheetContent, useSheet, type SheetStep } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import { usePausedSnackbar } from '../usePausedSnackbar';
import Button from '../Button';
import QuantityStepper from './QuantityStepper';
import {
  reserve,
  unreserve,
  useRefreshState,
  type ItemState,
  type SharedWishlist,
} from '../../lib/db/wishlists';
import WishDetails from './WishDetails';

export const RESERVE_TEXT = {
  title: (product: string) => `Reservera ${product}?`,
  // Stegarens rubrik (2026-12-21: "Du reserverar", tidigare "Antal", som krockade med önskemålens Antal).
  quantity: 'Du reserverar',
  info: (firstName: string) => `De andra som listan är delad med ser att den är reserverad. ${firstName} ser det inte.`,
  reserve: 'Reservera',
  done: 'Du har reserverat',
  taken: 'Någon hann före. Den är redan reserverad.',
  unavailable: 'Den säljs inte längre.',
  error: 'Något gick fel. Kontrollera uppkopplingen och försök igen.',
};

/** Ägarens förnamn: första ordet i visningsnamnet. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

type Target = { list: SharedWishlist; productId: string; productName: string; thumbUri?: string; state: ItemState };

export function makeReserveStep(target: Target): SheetStep {
  return {
    title: RESERVE_TEXT.title(target.productName),
    presentation: 'card',
    render: () => <ReserveForm {...target} />,
  };
}

function ReserveForm({ list, productId, productName, thumbUri, state }: Target) {
  const styles = useStyles();
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const showPaused = usePausedSnackbar();
  const refresh = useRefreshState();
  // Det som är ledigt för mig: allt som inte andra har reserverat.
  const available = state.quantity - (state.reservedTotal - state.reservedByMe);
  const [quantity, setQuantity] = useState(Math.max(1, Math.min(available, state.reservedByMe || 1)));
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const result = await reserve(list.uuid, productId, quantity);
      sheet.close();
      if (result === 'ok') snackbar.show({ icon: 'saved', text: RESERVE_TEXT.done, object: productName, thumbUri });
      else if (result === 'taken') snackbar.show({ icon: 'error', text: RESERVE_TEXT.taken, thumbUri });
      else if (result === 'unavailable') snackbar.show({ icon: 'error', text: RESERVE_TEXT.unavailable, thumbUri });
      else if (result === 'paused') showPaused();
      else snackbar.show({ icon: 'error', text: RESERVE_TEXT.error });
    } catch (e) {
      console.warn('Reservationen misslyckades', e instanceof Error ? e.message : e);
      sheet.close();
      snackbar.show({ icon: 'error', text: RESERVE_TEXT.error });
    } finally {
      setBusy(false);
      void refresh(list.uuid);
    }
  };

  return (
    <SheetContent
      footer={
        <Button disabled={busy} onPress={() => void submit()}>
          {RESERVE_TEXT.reserve}
        </Button>
      }
    >
      <View style={styles.form}>
        <WishDetails wish={list.wishes[productId]} />
        {available > 1 ? (
          <View style={styles.group}>
            <Text style={styles.label}>{RESERVE_TEXT.quantity}</Text>
            <QuantityStepper value={quantity} max={available} onChange={setQuantity} label={RESERVE_TEXT.quantity} />
          </View>
        ) : null}
        <Text style={styles.info}>{RESERVE_TEXT.info(firstName(list.ownerName))}</Text>
      </View>
    </SheetContent>
  );
}

/** Reservera och Ångra för en delad lista, för kortet och Produktdetalj. */
export function useReservationActions(list: SharedWishlist | undefined) {
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const refresh = useRefreshState();
  return {
    openReserve: (productId: string, productName: string, state: ItemState, thumbUri?: string) => {
      if (list) sheet.open(makeReserveStep({ list, productId, productName, thumbUri, state }));
    },
    undo: async (productId: string) => {
      if (!list) return;
      try {
        await unreserve(list.uuid, productId);
      } catch (e) {
        console.warn('Kunde inte ångra reservationen', e instanceof Error ? e.message : e);
        snackbar.show({ icon: 'error', text: RESERVE_TEXT.error });
      } finally {
        void refresh(list.uuid);
      }
    },
  };
}

const useStyles = makeStyles((t) => ({
  // Som sheeten Önskemål: spacing.xl mellan grupperna, spacing.sm mellan rubrik och kontroll.
  form: {
    gap: spacing.xl,
  },
  group: {
    gap: spacing.sm,
  },
  label: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  info: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
}));
