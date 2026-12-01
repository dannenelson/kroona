import { PRODUCT_IMAGES as I } from './productImages';
import { USED_CATEGORY } from './usedCategory';

// Kategorier (brief 53, 54): Kläder, Möbler och Elektronik, med kortbild.
// Källa för scripts/seed.ts (rotkategorierna och deras bilder). Appen läser
// kategorierna från Supabase sedan brief 87; Begagnat-kortet ligger i
// data/usedCategory.ts (ingen kategori i databasen).

export type CategoryId = 'klader' | 'mobler' | 'elektronik' | 'begagnat';

export interface Category {
  id: CategoryId;
  name: string;
  /** Kortbild på Hitta (ett enda foto). */
  image: string;
}

export const CATEGORIES: Category[] = [
  { id: 'klader', name: 'Kläder', image: I.blazerRed },
  { id: 'mobler', name: 'Möbler', image: I.chairArmchairWhite },
  { id: 'elektronik', name: 'Elektronik', image: I.speakerSmart },
  { id: USED_CATEGORY.id, name: USED_CATEGORY.name, image: I.chairRattan },
];
