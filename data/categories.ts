import { PRODUCT_IMAGES as I } from './productImages';
import { USED_CATEGORY } from './usedCategory';

// Rotkorten på Hitta (brief 53, 54, 94): Mode, Hem & inredning och Elektronik
// med kortbild (en produktbild i Storage), plus Begagnat. Källa för
// scripts/seed.ts (rotkategoriernas bilder); trädet ligger i
// data/categoryTree.ts. Begagnat-kortet ligger i data/usedCategory.ts (ingen
// kategori i databasen).

export type CategoryId = 'mode' | 'hem-inredning' | 'elektronik' | 'begagnat';

export interface Category {
  id: CategoryId;
  name: string;
  /** Kortbild på Hitta (ett enda foto). */
  image: string;
}

export const CATEGORIES: Category[] = [
  { id: 'mode', name: 'Mode', image: I.blazerRed },
  { id: 'hem-inredning', name: 'Hem & inredning', image: I.chairArmchairWhite },
  { id: 'elektronik', name: 'Elektronik', image: I.speakerSmart },
  { id: USED_CATEGORY.id, name: USED_CATEGORY.name, image: I.chairRattan },
];
