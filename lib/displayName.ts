// Visningsnamnet (brief 134). Samma regler som i databasen (triggern
// profiles_check_name). Ren funktion, testas i scripts/verify-display-name.ts.
export const DISPLAY_NAME_MAX = 40;

/** Utan mellanslag i början och slutet, och aldrig flera i rad. */
export function normalizeDisplayName(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/** 'ok', 'empty' eller 'length'. Räknar tecken som databasen (en emoji är inte två). */
export function checkDisplayName(text: string): 'ok' | 'empty' | 'length' {
  const length = [...normalizeDisplayName(text)].length;
  return length === 0 ? 'empty' : length > DISPLAY_NAME_MAX ? 'length' : 'ok';
}
