// "Finns i N färger" (brief 114, fast ordning sedan brief 117): modellens
// produkter som säljs, i modellens ordning (slug), samma oavsett vilken färg
// som visas. Den aktuella står där den står, även om den själv inte säljs.
// Färre än två som säljs: ingen rad.
type Sibling = { id: string };

export function colorSiblings<T extends Sibling>(visible: readonly T[], current: T | undefined): T[] {
  if (!current || visible.length < 2) return [];
  const all = visible.some((p) => p.id === current.id) ? visible : [...visible, current];
  return [...all].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
