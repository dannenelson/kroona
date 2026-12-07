// Startförslag i dialogen (brief 53, per kategorigrupp sedan brief 107). Visas
// som pillar när konversationen är tom. Dialogen öppnad från en kategori får
// förslagen för kategorins nivå 1 i trädet (data/categoryTree.ts); annat eller
// okänt (ingen avgränsning, en sökterm, Elektronik) får de allmänna.
// Ändra texterna här.
import { CATEGORY_TREE, type CategoryNode } from './categoryTree';

/** Förslag per nivå 1, med rotens namn som nyckel. */
export const GROUP_STARTERS: Record<string, string[]> = {
  // Kläder, skor, väskor, accessoarer.
  Mode: ['Till vardags', 'Till fest', 'Något varmt', 'Under 1 000 kr'],
  // Möbler, belysning, textil, dekor, kök.
  'Hem & inredning': ['Till vardagsrummet', 'Liten yta', 'Som present', 'Under 3 000 kr'],
};

/** Allmänna förslag. */
export const GENERAL_STARTERS = ['Bröllopspresent', 'Inreda ett litet kök', 'Något till en kollega'];

function contains(node: CategoryNode, name: string): boolean {
  return node.name.toLowerCase() === name || (node.children ?? []).some((c) => contains(c, name));
}

/**
 * Förslagen för en avgränsning. Avgränsningen är kategorins namn (som i
 * dialogens topp och i arkivet), så kategorin slås upp på namnet i trädet.
 */
export function startersFor(scope: string | undefined): string[] {
  if (!scope) return GENERAL_STARTERS;
  const name = scope.trim().toLowerCase();
  const root = CATEGORY_TREE.find((r) => contains(r, name));
  return (root && GROUP_STARTERS[root.name]) ?? GENERAL_STARTERS;
}
