// Spara (brief 40, 41, 61, Instagram-mönstret):
// - Tryck = snabbspar: växlar produkten i Sparade produkter, med snackbar
//   "<produkt> lades till i sparade produkter · Ändra" (Ändra öppnar kortet)
//   och vid borttagning "<produkt> togs bort från sparade produkter".
//   Produkt- och samlingsnamn i fetstil (Snackbar `subject`/`object`).
// - Långt tryck (eller menyvalet "Spara i …") = kortet "Spara i …" (Sheet
//   presentation 'card'): rubrik med länken "Ny samling" till höger, och en
//   lista där "Sparade produkter" alltid ligger överst följt av egna samlingar
//   och önskelistor. Ny samling öppnar Skapa samling i samma kort; Spara där
//   skapar samlingen och lägger produkten i den.
// - Två lägen (brief 127): **ett val** (standard): tryck på en lista sparar
//   produkten där, stänger kortet och visar "Sparad i <lista> · Ändra".
//   **Flerval** (från Ändra, eller när produkten redan ligger i någon lista):
//   val-cirklarna växlar direkt och flera går. Raden Sparade produkter växlar
//   alltid utan att stänga.
// När kortet stängs visas en snackbar om produkten lagts till någonstans
// ("<produkt> lades till i <samling>" eller "… i N samlingar"); bara
// borttagningar ger ingen snackbar.
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { makeStyles, spacing, radius, control, listRow, iconSize, typography } from '../../theme';
import { useUserCollections } from '../../context/UserCollectionsContext';
import { ALL_SAVED_ID, ALL_SAVED_NAME } from '../../context/UserCollectionsContext';
import { useSavedProducts } from '../../context/SavedProductsContext';
import { useQueryClient } from '@tanstack/react-query';
import { useProductsBySlugs } from '../../lib/db/hooks';
import { currentSlug } from '../../data/productSlugs';
import { cachedProductSummary } from '../../lib/db/list';
import { sortByName } from '../../lib/sortByName';
import { SheetContent, SheetScrollView, useSheet, useSheetInsets, type SheetStep } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import ListRow from '../ListRow';
import CollectionMosaic from '../CollectionMosaic';
import { makeCreateCollectionStep } from './CreateCollectionStep';
import { REQUIRE_ACCOUNT_TEXT, useRequireAccount } from '../auth/useRequireAccount';
import { useSession } from '../../lib/session';
import Icon from '../Icon';
import { cardImage } from '../../lib/catalog';

/** Namn och bild till snackbarerna (kortet skickar sina egna). */
export type ProductSummary = { name: string; imageUrl: string };

/** Samlingar (inkl. Sparade produkter) produkten lagts till i under ett öppet kort (id → namn). */
type Session = Map<string, string>;

/** Valet i ett-val-läget: listan som trycktes (brief 127). */
type Picked = { current?: { id: string; name: string } };

const countLabel = (n: number) => `${n} ${n === 1 ? 'produkt' : 'produkter'}`;

/** Sant om produkten ligger i Sparade produkter eller i någon egen samling (fylld Spara-ikon). */
export function useIsSaved(productId: string) {
  const { isSaved } = useSavedProducts();
  const { userCollections } = useUserCollections();
  return isSaved(productId) || userCollections.some((c) => c.productIds.includes(productId));
}

/** Öppnar "Spara i …" för en produkt (långt tryck på Spara, menyvalet "Spara i …", "Ändra"). */
export function useOpenSaveSheet() {
  const sheet = useSheet();
  const requireAccount = useRequireAccount();
  const snackbar = useSnackbar();
  const router = useRouter();
  const { userCollections, addProductToCollection } = useUserCollections();
  // Namn och bild från kortet, annars ur listan man står i (redan hämtad).
  // Brief 95: läser inte hela katalogen (kroken finns på varje produktkort).
  const client = useQueryClient();
  const openSaveSheet = (productId: string, info?: ProductSummary, forceMulti = false) => {
    const product = info ?? cachedProductSummary(client, productId);
    if (!product) return;
    const session: Session = new Map();
    const picked: Picked = {};
    // Läget bestäms när kortet öppnas och ligger fast medan det är öppet.
    const multi = forceMulti || userCollections.some((c) => c.productIds.includes(productId));
    sheet.open({
      title: 'Spara i …',
      presentation: 'card',
      // Ny samling: Skapa samling i samma kort (full höjd, chevron tillbaka);
      // Spara där skapar samlingen och lägger produkten i den.
      headerAction: {
        label: 'Ny samling',
        // Egna listor kräver ett riktigt konto (brief 91): en gäst loggar in i
        // ett pushat steg, sedan Skapa.
        onPress: () =>
          requireAccount(
            REQUIRE_ACCOUNT_TEXT.list,
            () =>
              sheet.push(
                makeCreateCollectionStep((id, name) => {
                  addProductToCollection(id, productId);
                  session.set(id, name);
                }),
              ),
            { mode: 'push' },
          ),
      },
      render: () => <SaveSheetStep productId={productId} session={session} picked={picked} multi={multi} />,
      onClose: () => {
        if (picked.current) {
          snackbar.show({
            icon: 'saved',
            text: 'Sparad i',
            object: picked.current.name,
            thumbUri: product.imageUrl,
            badge: 'add',
            action: { label: 'Ändra', onPress: () => openSaveSheet(productId, product, true) },
          });
          return;
        }
        if (session.size === 0) return;
        const [[id, name]] = [...session.entries()];
        const visa = { label: 'Visa', onPress: () => router.push({ pathname: '/collection/[id]', params: { id } }) };
        snackbar.show(
          session.size === 1
            ? id === ALL_SAVED_ID
              ? { icon: 'saved', subject: product.name, text: ADDED_TEXT, thumbUri: product.imageUrl, badge: 'add', action: visa }
              : { icon: 'saved', subject: product.name, text: 'lades till i', object: name, thumbUri: product.imageUrl, badge: 'add', action: visa }
            : {
                icon: 'saved',
                subject: product.name,
                text: `lades till i ${session.size} samlingar`,
                thumbUri: product.imageUrl,
                badge: 'add',
                action: { label: 'Visa', onPress: () => router.navigate('/saved') },
              },
        );
      },
    } satisfies SheetStep);
  };
  return openSaveSheet;
}

type StepProps = { productId: string; session: Session; picked: Picked; multi: boolean };

function SaveSheetStep(props: StepProps) {
  return (
    <SheetContent edgeToEdge>
      <SaveList {...props} />
    </SheetContent>
  );
}

// Snackbar-texterna för Sparade produkter (brief 61); namnet står före i fetstil.
const ADDED_TEXT = 'lades till i sparade produkter';
const REMOVED_TEXT = 'togs bort från sparade produkter';

/**
 * Spara-gesten (brief 41, 61), samma på alla ställen: `quickSave` (tryck) växlar
 * produkten i Sparade produkter och visar "<produkt> lades till i sparade
 * produkter · Ändra" eller "<produkt> togs bort från sparade produkter";
 * `openSheet` (långt tryck) öppnar kortet.
 * `saved` = fylld bokmärkesikon (Sparade produkter eller någon samling),
 * `inSavedProducts` = i Sparade produkter.
 */
export function useSaveActions(productId: string, info?: ProductSummary) {
  const snackbar = useSnackbar();
  const { isSaved, toggleSaved } = useSavedProducts();
  const openSaveSheet = useOpenSaveSheet();
  const saved = useIsSaved(productId);
  const inSavedProducts = isSaved(productId);
  const client = useQueryClient();
  const openSheet = () => openSaveSheet(productId, info);
  const quickSave = () => {
    toggleSaved(productId);
    const product = info ?? cachedProductSummary(client, productId);
    const subject = product?.name ?? 'Produkten';
    snackbar.show(
      inSavedProducts
        ? { icon: 'removed', subject, text: REMOVED_TEXT, thumbUri: product?.imageUrl, badge: 'remove' }
        : { icon: 'saved', subject, text: ADDED_TEXT, thumbUri: product?.imageUrl, badge: 'add', action: { label: 'Ändra', onPress: openSheet } },
    );
  };
  return { saved, inSavedProducts, quickSave, openSheet };
}

/**
 * Listan i kortet: Sparade produkter överst, sedan egna samlingar och
 * önskelistor (brief 75; en liten etikett före varje grupp när båda finns,
 * önskelistor med gåva). Skrollar med kortets gest.
 */
function SaveList({ productId, session, picked, multi }: StepProps) {
  const styles = useStyles();
  const sheet = useSheet();
  const insets = useSheetInsets();
  const { savedProducts, isSaved, toggleSaved } = useSavedProducts();
  const { userCollections, addProductToCollection, removeProductFromCollection } = useUserCollections();
  // Produkterna i de egna listorna via slug (brief 96: inte hela katalogen; listorna är små).
  // Egna samlingar: även produkter som inte längre säljs (brief 111).
  const PRODUCTS = useProductsBySlugs(userCollections.flatMap((c) => c.productIds), { includeUnavailable: true }).products;
  const inSavedProducts = isSaved(productId);
  const sorted = sortByName(userCollections, (c) => c.name);
  // En gäst ser bara Sparade produkter (brief 91: egna listor kräver konto).
  const { isAnonymous } = useSession();
  const groups = isAnonymous
    ? []
    : [
        { label: 'Samlingar', items: sorted.filter((c) => c.kind === 'collection') },
        { label: 'Önskelistor', items: sorted.filter((c) => c.kind === 'wishlist') },
      ].filter((g) => g.items.length > 0);

  const check = (on: boolean) => (
    <View style={[styles.check, on ? styles.checkOn : styles.checkOff]}>
      {on ? <Icon name="check" color={styles.checkMark.color} size={iconSize.xs + spacing.xs} /> : null}
    </View>
  );

  return (
    <SheetScrollView
      style={styles.list}
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <ListRow
        compact
        title={ALL_SAVED_NAME}
        subtitle={countLabel(savedProducts.length)}
        thumb={
          <View style={styles.savedTile}>
            <Icon name="bookmark" color={styles.savedIcon.color} size={iconSize.md} />
          </View>
        }
        thumbRadius={radius.control}
        onPress={() => {
          toggleSaved(productId);
          if (inSavedProducts) session.delete(ALL_SAVED_ID);
          else session.set(ALL_SAVED_ID, ALL_SAVED_NAME);
        }}
        accessibilityLabel={`${ALL_SAVED_NAME}, ${inSavedProducts ? 'tillagd' : 'inte tillagd'}`}
        accessibilityState={{ checked: inSavedProducts }}
        trailing={check(inSavedProducts)}
      />
      {groups.map((g) => (
        <View key={g.label}>
          {groups.length > 1 ? <Text style={styles.groupLabel}>{g.label}</Text> : null}
          {g.items.map((c) => {
            const added = c.productIds.includes(productId);
            const images = c.productIds
              .map((id) => cardImage(PRODUCTS.find((p) => p.id === currentSlug(id))))
              .filter((u): u is string => !!u)
              .slice(0, 4);
            const n = countLabel(c.productIds.filter((id) => PRODUCTS.some((p) => p.id === currentSlug(id))).length);
            const wishlist = c.kind === 'wishlist';
            return (
              <ListRow
                key={c.id}
                compact
                title={c.name}
                subtitle={wishlist ? `Önskelista · ${n}` : `${c.visibility === 'public' ? 'Publik' : 'Privat'} · ${n}`}
                subtitleIcon={wishlist ? 'gift' : undefined}
                thumb={
                  <CollectionMosaic
                    images={images}
                    style={[styles.thumb, { width: listRow.compactThumb, height: listRow.compactThumb }]}
                  />
                }
                thumbRadius={radius.control}
                onPress={() => {
                  if (!multi) {
                    // Ett val: spara och stäng. Ett andra tryck medan kortet glider ut räknas inte.
                    if (picked.current) return;
                    picked.current = { id: c.id, name: c.name };
                    addProductToCollection(c.id, productId);
                    sheet.close();
                    return;
                  }
                  if (added) {
                    removeProductFromCollection(c.id, productId);
                    session.delete(c.id);
                  } else {
                    addProductToCollection(c.id, productId);
                    session.set(c.id, c.name);
                  }
                }}
                accessibilityLabel={multi ? `${c.name}, ${added ? 'tillagd' : 'inte tillagd'}` : `Spara i ${c.name}`}
                accessibilityState={multi ? { checked: added } : undefined}
                // Cirkeln betyder flerval; i ett-val-läget stänger trycket kortet.
                trailing={multi ? check(added) : undefined}
              />
            );
          })}
        </View>
      ))}
    </SheetScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  list: {
    flex: 1,
  },
  savedTile: {
    width: listRow.compactThumb,
    height: listRow.compactThumb,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.surfaceRaised,
  },
  savedIcon: {
    color: t.colors.textPrimary,
  },
  // Etikett före varje grupp när både samlingar och önskelistor finns (brief 75).
  groupLabel: {
    ...typography.label,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  thumb: {
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  check: {
    width: control.checkSize,
    height: control.checkSize,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOff: {
    borderWidth: 1.5, // lokal linjetjocklek, som referensens ring
    borderColor: t.colors.textTertiary,
  },
  checkOn: {
    backgroundColor: t.colors.textPrimary,
  },
  checkMark: {
    color: t.colors.bg,
  },
}));
