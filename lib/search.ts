// Sökförslag (brief 53). Själva sökningen görs av listmotorn i databasen
// (brief 95: list_products med `q`, samma regler som den gamla sökningen här,
// som nu ligger i scripts/lib/legacy.ts som facit för db:verify).
import type { Area, Collection } from '../types/catalog';




// Sökförslag (brief 53): möbeltyper, områden och samlingsnamn. Bara förslag
// som själva ger träffar tas med, så att ett förslag aldrig leder till en tom
// lista; det kontrolleras av listmotorn (search_suggestions, brief 95).
const TYPE_TERMS = ['Stolar', 'Bord', 'Belysning', 'Teknik', 'Förvaring', 'Soffor', 'Mattor', 'Textil', 'Dekor'];

/** Det som sökförslagen hämtar namn ur. */
export type SuggestionSource = {
  areas: readonly Area[];
  collections: readonly Collection[];
  retailerCollections: readonly Collection[];
};

/** Kandidaterna till sökförslag (utan dubbletter), före kontrollen av träffar. */
export function suggestionCandidates({ areas, collections, retailerCollections }: SuggestionSource): string[] {
  const all = [...TYPE_TERMS, ...areas.map((a) => a.name), ...collections.map((c) => c.name), ...retailerCollections.map((c) => c.name)];
  const seen = new Set<string>();
  return all.filter((t) => {
    const key = t.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Upp till `limit` förslag som matchar texten; de som börjar med texten först. */
export function searchSuggestions(text: string, terms: readonly string[], limit = 4): string[] {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const scored = terms
    .map((t) => {
      const l = t.toLowerCase();
      const score = l.startsWith(q) ? 2 : l.split(/\s+/).some((w) => w.startsWith(q)) ? 1 : l.includes(q) ? 0.5 : 0;
      return { t, score };
    })
    .filter((x) => x.score > 0 && x.t.toLowerCase() !== q);
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.t);
}
