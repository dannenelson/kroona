import { useId, type ReactNode } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { spacing, overlay, editorialCard, findCards, radius } from '../theme';
import Icon, { type IconName } from './Icon';
import { useUserCollections } from '../context/UserCollectionsContext';
import { useArchive } from '../context/ArchiveContext';
import { useOpenArchiveEntry } from './ArchiveRow';
import type { ArchiveEntry } from '../lib/archive';
import { useProductsBySlugs } from '../lib/db/hooks';
import { useFirstSearchHits } from '../lib/db/home';
import { useSharedWishlists } from '../lib/db/wishlists';
import { COLLECTION_BOUNDARY_GROUP } from './product/productTransition';
import SectionTitle from './SectionTitle';
import EditorialCard from './EditorialCard';
import CollectionMosaic from './CollectionMosaic';
import { currentSlug } from '../data/productSlugs';
import { cardImage } from '../lib/catalog';

/** Högst så många kort. */
const MAX_CARDS = 4;

/** Mindre liggande kort: idékortets mått och radie (240 × 160, r20), ca 1,5 kort syns i bredd. */
const CARD_SIZE = { ...findCards.idea, radius: radius.editorialMedium };

const countLabel = (n: number) => `${n} ${n === 1 ? 'produkt' : 'produkter'}`;

/** Typikon före titeln (brief 63), vit på toningen: dialog `stars`, sökning
 *  `search`, samling `folder`, önskelista `gift` (produkt `tag` och företag `shield` när de finns). */
const typeIcon = (name: IconName) => <Icon name={name} color={overlay.onPhoto} size={editorialCard.typeIcon} />;

/** Stabil toning per post: samma id/text ger alltid samma toning (enkel hash). */
function gradientFor(key: string) {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return overlay.continueGradients[h % overlay.continueGradients.length];
}

/** Toning i stället för bild (kort utan produktbild), diagonal. */
function GradientCover({ seed }: { seed: string }) {
  const [from, to] = gradientFor(seed);
  return (
    <LinearGradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
  );
}

/** Första produkten i en sparad dialog (slug; kan vara en gammal, brief 95). */
const firstDialogProduct = (entry: ArchiveEntry) =>
  entry.kind === 'dialog' ? entry.messages.flatMap((m) => m.productIds ?? [])[0] : undefined;

type Card = { key: string; at: number; node: ReactNode };

/**
 * "Fortsätt där du var" (brief 43, 66 med uppföljning): liggande redaktionella
 * kort för det man senast använt, över alla typer: sparade dialoger
 * (återupptas med historiken), fritextsökningar (öppnar resultatet) och den
 * senast öppnade egna samlingen och senast använda delade önskelista (2026-12-21:
 * när man gick med eller öppnade den; bara om den finns kvar i Delat med mig).
 * Sorterat på senast använd, högst 4. Bild:
 * produktens (första träffen/första produkten), annars en stabil toning.
 * Hyllan döljs om inget finns att visa.
 */
export default function ContinueRow() {
  const router = useRouter();
  const openEntry = useOpenArchiveEntry();
  const { lastOpenedCollection, lastOpenedAt, lastShared } = useUserCollections();
  // Delad önskelista: bara om den finns i Delat med mig (lämnad, borttagen som
  // mottagare eller avslutad delning: inget kort).
  const sharedLists = useSharedWishlists().lists;
  const shared = lastShared ? sharedLists.find((l) => l.uuid === lastShared.id) : undefined;
  const { entries } = useArchive();
  // Bara det korten visar hämtas (brief 96): dialogernas första produkt och den
  // senaste samlingens produkter via slug, sökningarnas första träff ur listmotorn.
  const shown = entries.slice(0, MAX_CARDS);
  const slugs = [
    ...shown.flatMap((e) => firstDialogProduct(e) ?? []),
    ...(lastOpenedCollection?.productIds ?? []),
    ...(shared?.productIds ?? []),
  ];
  const lookup = useProductsBySlugs(slugs);
  const PRODUCTS = lookup.products;
  const searches = shown.map((e) => (e.kind === 'dialog' ? '' : e.query));
  const searchHits = useFirstSearchHits(searches.filter(Boolean));
  const imageFor = (e: ArchiveEntry): string | undefined => {
    if (e.kind === 'dialog') {
      const id = firstDialogProduct(e);
      // Arkivet kan ha dummyprodukternas gamla slugs ("7"), brief 95.
      return id === undefined ? undefined : cardImage(PRODUCTS.find((p) => p.id === currentSlug(id)));
    }
    return searchHits[searches.filter(Boolean).indexOf(e.query)]?.imageUrl;
  };
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const boundaryId = `${lastOpenedCollection?.id}_${uid}`;
  const sharedBoundaryId = `${shared?.slug}_s${uid}`;
  const mosaicOf = (ids: string[]) =>
    ids
      .map((id) => cardImage(PRODUCTS.find((p) => p.id === currentSlug(id))))
      .filter((u): u is string => !!u)
      .slice(0, 4);
  const visibleCount = (ids: string[]) => ids.filter((id) => PRODUCTS.some((p) => p.id === currentSlug(id))).length;

  const archiveCards: Card[] = shown.map((e) => {
    const isDialog = e.kind === 'dialog';
    const image = imageFor(e);
    return {
      key: e.id,
      at: e.at,
      node: (
        <EditorialCard
          key={e.id}
          variant="landscape"
          size={CARD_SIZE}
          status={isDialog ? 'Pågående dialog' : 'Senaste sökning'}
          title={isDialog ? e.title : e.query}
          titleIcon={typeIcon(isDialog ? 'stars' : 'search')}
          subtitle={isDialog ? 'Fortsätt dialogen' : 'Visa resultat'}
          imageUrl={image}
          // Toningen härleds ur dialogens id eller sökordet (samma sökning, samma toning).
          cover={image ? undefined : <GradientCover seed={isDialog ? e.id : e.query.toLowerCase()} />}
          onPress={() => openEntry(e)}
        />
      ),
    };
  });

  const collectionImages = mosaicOf(lastOpenedCollection?.productIds ?? []);
  const isWishlist = lastOpenedCollection?.kind === 'wishlist';

  const collectionCard: Card[] = lastOpenedCollection
    ? [
        {
          key: `c-${lastOpenedCollection.id}`,
          // Senast öppnad: tiden sparas sedan uppföljningen av brief 66; en
          // öppning från tidigare saknar tid (0) och hamnar sist.
          at: lastOpenedAt,
          node: (
            <EditorialCard
              key="collection"
              variant="landscape"
              size={CARD_SIZE}
              // Egen önskelista: "Önskelista" och gift, aldrig som en samling (2026-12-21).
              status={isWishlist ? 'Önskelista' : 'Senast öppnad'}
              title={lastOpenedCollection.name}
              titleIcon={typeIcon(isWishlist ? 'gift' : 'folder')}
              subtitle={countLabel(visibleCount(lastOpenedCollection.productIds))}
              cover={
                collectionImages.length > 0 ? (
                  <CollectionMosaic images={collectionImages} style={StyleSheet.absoluteFill} />
                ) : (
                  <GradientCover seed={lastOpenedCollection.id + lastOpenedCollection.name} />
                )
              }
              boundary={{ id: boundaryId, group: COLLECTION_BOUNDARY_GROUP }}
              onPress={() =>
                router.push({ pathname: '/collection/[id]', params: { id: lastOpenedCollection.id, b: boundaryId } })
              }
            />
          ),
        },
      ]
    : [];

  const sharedImages = mosaicOf(shared?.productIds ?? []);
  const sharedCard: Card[] =
    shared && lastShared
      ? [
          {
            key: `s-${shared.uuid}`,
            at: lastShared.at,
            node: (
              <EditorialCard
                key="shared"
                variant="landscape"
                size={CARD_SIZE}
                status={`Önskelista · Från ${shared.ownerName}`}
                title={shared.name}
                titleIcon={typeIcon('gift')}
                subtitle={countLabel(visibleCount(shared.productIds))}
                cover={
                  sharedImages.length > 0 ? (
                    <CollectionMosaic images={sharedImages} style={StyleSheet.absoluteFill} />
                  ) : (
                    <GradientCover seed={shared.uuid + shared.name} />
                  )
                }
                boundary={{ id: sharedBoundaryId, group: COLLECTION_BOUNDARY_GROUP }}
                onPress={() => router.push({ pathname: '/collection/[id]', params: { id: shared.slug, b: sharedBoundaryId } })}
              />
            ),
          },
        ]
      : [];

  const cards = [...archiveCards, ...collectionCard, ...sharedCard].sort((a, b) => b.at - a.at).slice(0, MAX_CARDS);

  if (cards.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionTitle title="Fortsätt där du var" style={styles.title} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {cards.map((c) => c.node)}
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
    gap: spacing.gutter,
  },
});
