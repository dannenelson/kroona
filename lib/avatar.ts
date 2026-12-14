// Genererade personavatarer (brief 123): färg ur användarens id, en initial ur
// visningsnamnet. Rena funktioner, så att de går att testa i Node
// (scripts/verify-avatar.ts).

/**
 * Stabilt index 0..count-1 för ett id: FNV-1a (32 bitar) över teckenkoderna,
 * modulo antalet färger. Samma id ger alltid samma färg; namnet påverkar inte.
 */
export function avatarColorIndex(id: string, count: number): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % count;
}

const VALID = /[\p{L}\p{N}]/u;

/**
 * En initial, med versal: första bokstaven eller siffran i det första värdet
 * som har någon (visningsnamnet, sedan handle). Tecken som "@" och emoji hoppas
 * över. Inget giltigt tecken: undefined (personikonen visas).
 */
export function avatarInitial(...candidates: (string | null | undefined)[]): string | undefined {
  for (const text of candidates) {
    if (!text) continue;
    for (const ch of text) {
      if (VALID.test(ch)) return ch.toLocaleUpperCase('sv-SE');
    }
  }
  return undefined;
}
