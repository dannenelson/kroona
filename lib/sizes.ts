// Storlek och Mått (brief 109, 110). Varianternas storlek tolkas vid inläsningen
// (private.parse_size i databasen) till en normaliserad nyckel: Storlek är
// kläder ("M", "S/M", tal som "32" och "W32 L34"), skor ("42", "42.5") och
// "One size"; Mått är B×L i cm ("160x230") och diameter ("ø200"). Här:
// sorteringen för egna listor i telefonen, och etiketterna. Listmotorns
// fasetter kommer redan sorterade (variants.size_sort) och sorteras inte om.

export type SizeFacet = 'sizes' | 'dimensions';

const LADDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

/** Sorteringsvärdet för en nyckel (som variants.size_sort). Okända sist. */
export function sizeSortValue(facet: SizeFacet, key: string): number {
  if (facet === 'sizes') {
    // Bokstäver → tal → W/L → (skor) → One size. Ett ensamt tal kan vara ett
    // klädtal eller en skostorlek; båda sorteras stigande på talet.
    if (key === 'One size') return 9000;
    const [a, b] = key.split('/').map((t) => LADDER.indexOf(t) + 1);
    if (a > 0) return 100 + (10 * (a + (b > 0 ? b : a))) / 2;
    const wl = key.match(/^W(\d+) L(\d+)$/);
    if (wl) return 300 + Number(wl[1]) + Number(wl[2]) / 100;
    const n = Number(key);
    return Number.isFinite(n) ? 200 + n : Number.MAX_SAFE_INTEGER;
  }
  const round = key.match(/^ø(\d+(?:\.\d+)?)$/);
  if (round) {
    const d = Number(round[1]);
    return Math.round((Math.PI / 4) * d * d * 100) / 100 * 100000 + d;
  }
  const rect = key.match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/);
  if (rect) {
    const w = Number(rect[1]);
    const l = Number(rect[2]);
    return Math.round(w * l * 100) / 100 * 100000 + w;
  }
  return Number.MAX_SAFE_INTEGER;
}

/** Nycklarna i storleksordning (samma värde: nyckeln i bokstavsordning). */
export function sortSizeKeys(facet: SizeFacet, keys: readonly string[]): string[] {
  return [...keys].sort((a, b) => sizeSortValue(facet, a) - sizeSortValue(facet, b) || a.localeCompare(b, 'sv'));
}

/** Decimal med komma, som i svensk text. */
const num = (n: string) => n.replace('.', ',');

/** Måttets etikett i Filter-sheeten: "160 × 230", runda "Ø 200". */
export function dimensionLabel(key: string): string {
  const round = key.match(/^ø(.+)$/);
  if (round) return `Ø ${num(round[1])}`;
  const rect = key.match(/^(.+)x(.+)$/);
  return rect ? `${num(rect[1])} × ${num(rect[2])}` : key;
}

/** Storlekens etikett: skostorlekar med decimalkomma, övriga som de är. */
export function sizeLabel(key: string): string {
  return /^\d/.test(key) ? num(key) : key;
}
