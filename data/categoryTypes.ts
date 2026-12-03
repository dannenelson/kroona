import type { FurnitureType, ProductCategory } from '../types/product';

// Kategoriträdet (brief 94) → appens ProductCategory och FurnitureType. Delas
// av lib/db/map.ts och seed (categories.app_type, brief 95), så att listmotorn
// i databasen filtrerar och söker på samma typ som appen visar.

/** Rötterna → appens ProductCategory (Hem & inredning motsvarar möbler). */
export const ROOT_CATEGORY: Record<string, ProductCategory> = {
  mode: 'kläder',
  'hem-inredning': 'möbler',
  elektronik: 'elektronik',
};

/**
 * Kategori i trädet → appens FurnitureType (pillarna "typ" i Kategorivyn och
 * områdenas urval). Kategorier utan typ (Sängar, Möbler i allmänhet, Kök &
 * servering, Mode) får ingen.
 */
export const CATEGORY_TYPE: Record<string, FurnitureType> = {
  stolar: 'stol',
  fatoljer: 'stol',
  soffor: 'soffa',
  bord: 'bord',
  forvaring: 'förvaring',
  belysning: 'belysning',
  mattor: 'matta',
  textil: 'textil',
  gardiner: 'textil',
  'kuddar-plader': 'textil',
  sangklader: 'textil',
  dekor: 'dekor',
  vaser: 'dekor',
  'ljus-ljusstakar': 'dekor',
  'tavlor-speglar': 'dekor',
  krukor: 'dekor',
  teknik: 'teknik',
};
