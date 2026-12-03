// Kategorikortet Begagnat (brief 54, 87). Begagnat är ingen kategori i
// databasen utan en egenskap hos erbjudandet: listan räknas fram ur
// erbjudandena (produkter med minst ett begagnat erbjudande). Kortet och
// nivå 3-etiketterna ligger därför kvar i data/. Inga importer, så att appen
// inte drar in katalogdatan.
export const USED_CATEGORY = {
  id: 'begagnat',
  name: 'Begagnat',
  /** Kortbilden: produkt 16:s bild (rottingfåtöljen), som förut. Mappen i
   *  Storage heter fortfarande efter data-id:t (products/16/1.jpeg). */
  imageProductFolder: '16',
} as const;

/** Nivå 3 i Begagnat: kategorierna, i den här ordningen. */
export const USED_CATEGORY_LEVELS = ['kläder', 'möbler', 'elektronik'] as const;
