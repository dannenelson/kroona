// Felen från ordfiltret och riktlinjerna i databasen (brief 145). Utan
// importer, så att alla delar av lib/db kan använda dem.

/** Texterna för felen från databasen; går att byta här. */
export const MODERATION_TEXT = {
  bannedWords: 'Texten innehåller ord som inte är tillåtna.',
  guidelines: 'Godkänn Kroonas riktlinjer för att publicera.',
};

/** Ordfiltret sa nej (23514, meddelandet banned_words). */
/** Raden vid det som Kroona har dolt (brief 145); bara ägaren ser den. */
export const HIDDEN_TEXT = {
  line: 'Dold av Kroona. Den bröt mot riktlinjerna.',
  link: 'Riktlinjer',
  /** Delen i notisen och på den egna profilen. */
  parts: { name: 'visningsnamn', bio: 'bio', avatar: 'profilbild', cover: 'omslagsbild', collection: 'samling' } as Record<string, string>,
};

/** Meddelandet ur ett fel från Supabase, ett Error eller något annat. */
const messageOf = (error: unknown): string =>
  typeof error === 'object' && error !== null && typeof (error as { message?: unknown }).message === 'string'
    ? (error as { message: string }).message
    : '';

export function isBannedWords(error: unknown): boolean {
  return messageOf(error).includes('banned_words');
}

/** Riktlinjerna är inte godkända (42501, meddelandet guidelines_required). */
export function isGuidelinesRequired(error: unknown): boolean {
  return messageOf(error).includes('guidelines_required');
}

/** Felet som text för användaren, eller null om det är ett annat fel. */
export function moderationErrorText(error: unknown): string | null {
  if (isBannedWords(error)) return MODERATION_TEXT.bannedWords;
  if (isGuidelinesRequired(error)) return MODERATION_TEXT.guidelines;
  return null;
}

