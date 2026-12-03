// Följer-flödet (brief 59). Pinterest-principen: det man följer och
// inspiration baserad på det blandas jämnt, i slumpad ordning som byts varje
// gång fliken öppnas och vid pull-to-refresh. Sedan brief 96 byggs flödet i
// databasen (follow_feed, lib/db/home.ts); här finns det appen behöver runt det.
import type { Area } from '../types/catalog';
import type { Product } from '../types/product';


/** Det man följer: nycklarna i följ-lagringen (samlingar, varumärken/butiker, områden) och personer. */
export type FollowState = { followedKeys: readonly string[]; followedPeopleIds: readonly string[] };

/** Följda områden, i följ-ordning (för pillarna). */
export function getFollowedAreas(followedKeys: readonly string[], areas: readonly Area[]): Area[] {
  return followedKeys.map((k) => areas.find((a) => a.id === k)).filter((a): a is Area => !!a);
}

/** Om man följer något alls (annars visas tomläget). */
export function followsAnything({ followedKeys, followedPeopleIds }: FollowState): boolean {
  return followedKeys.length > 0 || followedPeopleIds.length > 0;
}





/** Nytt frö för en ny blandning (fliken öppnas, pull-to-refresh). */
export const newFeedSeed = () => Math.floor(Math.random() * 2 ** 31);


/** Bildproportioner i masonry (bredd / höjd): stående 3:4 och 2:3, 4:5, kvadrat. */
export const MASONRY_RATIOS = [3 / 4, 2 / 3, 4 / 5, 1] as const;

/**
 * Kortets bildproportion i masonry. Produktbildens egen proportion om den finns,
 * avrundad till närmaste tillåtna (liggande bilder blir kvadrat och beskärs);
 * annars en stabil proportion härledd från id (samma produkt, samma proportion).
 */
export function masonryRatio(product: Pick<Product, 'id' | 'aspectRatio'>): number {
  if (product.aspectRatio) {
    return MASONRY_RATIOS.reduce((best, r) =>
      Math.abs(r - product.aspectRatio!) < Math.abs(best - product.aspectRatio!) ? r : best,
    );
  }
  let h = 0;
  for (const ch of product.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return MASONRY_RATIOS[h % MASONRY_RATIOS.length];
}

