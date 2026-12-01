import type { CatalogProduct } from '../types/catalog';
import { OFFERS } from './offers';
import { PRODUCT_IMAGES as I } from './productImages';
import { toCardProduct } from '../lib/cardProduct';
import type { Product } from '../types/product';

// Kanoniska produkter (brief 12, omgjord i brief 48): varan utan pris och
// skick. Pris, nytt och begagnat finns på erbjudandena i data/offers.ts.
// DUMMYDATA (Fas 0): en produkt per lokal bild (assets/dummy/products/).
// Namn och märken är påhittade eller lånade för känsla, inte korrekthet;
// hem- och teknikmärkena (Sonora, Ljusverket, Ekens Verkstad, Nordform) finns inte.
// aspectRatio = bildens bredd / höjd (bilderna är 500 px breda).
// rating/reviewCount (brief 60): påhittade kundbetyg; '5' och '13' saknar betyg med avsikt.
const BASE_CATALOG: CatalogProduct[] = [
  {
    id: '1',
    brand: 'Filippa K',
    name: 'Fringe Knit Poncho',
    imageUrl: I.ponchoKnit,
    aspectRatio: 500 / 718,
    sustainabilityScore: 4.5,
    rating: 4.6,
    reviewCount: 128,
    isNewArrival: true,
    category: 'kläder',
    style: 'Skandinavisk',
    gender: 'dam',
    ageGroup: 'vuxen',
    facts: { material: 'Ull och alpacka' },
  },
  {
    id: '2',
    brand: 'Sonora',
    name: 'Retro Headphones',
    imageUrl: I.headphonesRetro,
    aspectRatio: 500 / 333,
    sustainabilityScore: 3.6,
    rating: 4.2,
    reviewCount: 312,
    category: 'elektronik', // tidigare 'möbler' (Elektronik som egen kategori)
    style: 'Urban',
    type: 'teknik',
  },
  {
    id: '3',
    brand: 'Weekday',
    name: 'Black Studio Sneaker i återvunnen mesh', // TESTDATA långt namn, tidigare 'Black Studio Sneaker'
    imageUrl: I.sneakerBlackStudio,
    aspectRatio: 1,
    sustainabilityScore: 3.5,
    rating: 4.4,
    reviewCount: 57,
    category: 'kläder',
    style: 'Urban',
    gender: 'unisex',
    ageGroup: 'ung',
  },
  {
    id: '4',
    brand: 'Ljusverket',
    name: 'Brass Pendant Set',
    imageUrl: I.lampsBrass,
    aspectRatio: 500 / 750,
    // TESTDATA (brief 71): saknar hållbarhetsindex, tidigare 4.4
    rating: 3.9,
    reviewCount: 204,
    isNewArrival: true,
    featured: true,
    category: 'möbler',
    style: 'Skandinavisk',
    type: 'belysning',
    facts: { material: 'Mässing' },
  },
  {
    id: '5',
    brand: 'H&M',
    name: 'Red Runner Sneaker med stötdämpande sula och reflexdetaljer', // TESTDATA långt namn, tidigare 'Red Runner Sneaker'
    imageUrl: I.sneakerRedRunner,
    aspectRatio: 500 / 333,
    // TESTDATA (brief 71): saknar hållbarhetsindex, tidigare 3.3
    category: 'kläder',
    style: 'Sportig',
    gender: 'unisex',
    ageGroup: 'ung',
  },
  {
    id: '6',
    brand: 'J.Lindeberg',
    name: 'Black Low Sneaker',
    imageUrl: I.sneakerBlackLow,
    aspectRatio: 500 / 700,
    sustainabilityScore: 3.9,
    rating: 4.7,
    reviewCount: 846,
    category: 'kläder',
    style: 'Urban',
    gender: 'herr',
    ageGroup: 'vuxen',
    facts: { material: 'Läder' },
  },
  {
    id: '7',
    brand: 'Sonora',
    name: 'Smart Speaker',
    imageUrl: I.speakerSmart,
    aspectRatio: 500 / 750,
    // TESTDATA (brief 71): saknar hållbarhetsindex, tidigare 3.4
    rating: 4.1,
    reviewCount: 433,
    isNewArrival: true,
    category: 'elektronik', // tidigare 'möbler' (Elektronik som egen kategori)
    style: 'Minimalistisk',
    type: 'teknik',
  },
  {
    id: '8',
    brand: 'Lindex',
    name: 'Navy Daypack',
    imageUrl: I.backpackNavy,
    aspectRatio: 500 / 750,
    sustainabilityScore: 4.3,
    rating: 4.8,
    reviewCount: 19,
    category: 'kläder',
    style: 'Skandinavisk',
    gender: 'unisex',
    ageGroup: 'vuxen',
    facts: { material: 'Återvunnen polyester' },
  },
  {
    id: '9',
    brand: 'Sonora',
    name: 'Over-ear Headphones',
    imageUrl: I.headphonesBlack,
    aspectRatio: 500 / 756,
    sustainabilityScore: 3.4,
    rating: 4.0,
    reviewCount: 671,
    category: 'elektronik', // tidigare 'möbler' (Elektronik som egen kategori)
    style: 'Urban',
    type: 'teknik',
  },
  {
    id: '10',
    brand: 'H&M',
    name: 'Classic Sunglasses',
    imageUrl: I.sunglasses,
    aspectRatio: 500 / 764,
    sustainabilityScore: 3.2,
    rating: 3.8,
    reviewCount: 88,
    category: 'kläder',
    style: 'Urban',
    gender: 'unisex',
    ageGroup: 'vuxen',
  },
  {
    id: '11',
    brand: 'Filippa K',
    name: 'Woven Leather Tote',
    imageUrl: I.toteWovenLeather,
    aspectRatio: 500 / 626,
    sustainabilityScore: 4.1,
    rating: 4.5,
    reviewCount: 142,
    category: 'kläder',
    style: 'Minimalistisk',
    gender: 'dam',
    ageGroup: 'vuxen',
    facts: { material: 'Vegetabiliskt garvat läder' },
  },
  {
    id: '12',
    brand: 'J.Lindeberg',
    name: 'Orange Air Sneaker',
    imageUrl: I.sneakerOrange,
    aspectRatio: 500 / 400,
    sustainabilityScore: 3.5,
    rating: 4.3,
    reviewCount: 519,
    isNewArrival: true,
    category: 'kläder',
    style: 'Sportig',
    gender: 'unisex',
    ageGroup: 'ung',
  },
  {
    id: '13',
    brand: 'Lindex',
    name: 'Suede Ankle Boots i vegetabiliskt garvad mocka med dragkedja', // TESTDATA långt namn, tidigare 'Suede Ankle Boots'
    imageUrl: I.bootsSuede,
    aspectRatio: 500 / 326,
    sustainabilityScore: 4.0,
    category: 'kläder',
    style: 'Vintage',
    gender: 'dam',
    ageGroup: 'vuxen',
    facts: { material: 'Mocka' },
  },
  {
    id: '14',
    brand: 'Ekens Verkstad',
    name: 'Bentwood Lounge Chair i böjd ek', // TESTDATA långt namn, tidigare 'Bentwood Lounge Chair'
    imageUrl: I.chairLoungeDark,
    aspectRatio: 500 / 793,
    sustainabilityScore: 4.6,
    rating: 4.9,
    reviewCount: 36,
    category: 'möbler',
    style: 'Skandinavisk',
    type: 'stol',
    facts: { material: 'Böjd ask', madeIn: 'Sverige' },
  },
  {
    id: '15',
    brand: 'Weekday',
    name: 'Leather Backpack',
    imageUrl: I.backpackLeather,
    aspectRatio: 500 / 749,
    sustainabilityScore: 3.8,
    rating: 4.0,
    reviewCount: 265,
    category: 'kläder',
    style: 'Urban',
    gender: 'unisex',
    ageGroup: 'vuxen',
    facts: { material: 'Läder' },
  },
  {
    id: '16',
    brand: 'Ekens Verkstad',
    name: 'Rattan Lounge Chair',
    imageUrl: I.chairRattan,
    aspectRatio: 500 / 625,
    sustainabilityScore: 4.7,
    rating: 4.6,
    reviewCount: 74,
    category: 'möbler',
    style: 'Vintage',
    type: 'stol',
    facts: { material: 'Rotting' },
  },
  {
    id: '17',
    brand: 'Ekens Verkstad',
    name: 'Oak Coffee Table',
    imageUrl: I.tableOakCoffee,
    aspectRatio: 500 / 333,
    sustainabilityScore: 4.8,
    rating: 4.4,
    reviewCount: 23,
    featured: true,
    category: 'möbler',
    style: 'Skandinavisk',
    type: 'bord',
    facts: { material: 'Massiv ek', madeIn: 'Sverige', certification: 'FSC' },
  },
  {
    id: '18',
    brand: 'Filippa K',
    name: 'Saddle Shoulder Bag',
    imageUrl: I.bagSaddle,
    aspectRatio: 500 / 502,
    sustainabilityScore: 4.2,
    rating: 4.7,
    reviewCount: 391,
    category: 'kläder',
    style: 'Minimalistisk',
    gender: 'dam',
    ageGroup: 'vuxen',
    facts: { material: 'Läder' },
  },
  {
    id: '19',
    brand: 'Lindex',
    name: 'Double-breasted Blazer i ullblandning', // TESTDATA långt namn, tidigare 'Double-breasted Blazer'
    imageUrl: I.blazerRed,
    aspectRatio: 500 / 750,
    sustainabilityScore: 3.9,
    rating: 4.1,
    reviewCount: 12,
    isNewArrival: true,
    category: 'kläder',
    style: 'Lyxig',
    gender: 'dam',
    ageGroup: 'vuxen',
  },
  {
    id: '20',
    brand: 'Nordform',
    name: 'White Armchair',
    imageUrl: I.chairArmchairWhite,
    aspectRatio: 500 / 750,
    sustainabilityScore: 4.4,
    rating: 4.5,
    reviewCount: 158,
    category: 'möbler',
    style: 'Skandinavisk',
    type: 'stol',
    facts: { material: 'Bouclé och ek' },
  },
];

// DUMMYDATA (brief 77): storlek, färg och material för filtren, så att alla
// filter syns i demot. Ersätts av riktiga varianter och fakta i Fas 0.5.
// Kläder har XS–XL, skor EU-storlekar, väskor och glasögon ingen storlek,
// möbler och elektronik inga. `material` fyller bara i det som saknas i `facts`.
const LETTER = ['XS', 'S', 'M', 'L', 'XL'];
const DUMMY_ATTRIBUTES: Record<string, { sizes?: string[]; colors: string[]; material?: string }> = {
  '1': { sizes: LETTER, colors: ['Beige', 'Vit'] },
  '2': { colors: ['Brun'], material: 'Aluminium och läder' },
  '3': { sizes: ['38', '39', '40', '41', '42', '43', '44'], colors: ['Svart', 'Grå'], material: 'Återvunnen mesh' },
  '4': { colors: ['Beige'] },
  '5': { sizes: ['37', '38', '39', '40', '41', '42'], colors: ['Röd'], material: 'Mesh och gummi' },
  '6': { sizes: ['40', '41', '42', '43', '44', '45'], colors: ['Svart'] },
  '7': { colors: ['Grå', 'Vit'], material: 'Tyg och plast' },
  '8': { colors: ['Blå'] },
  '9': { colors: ['Svart'], material: 'Plast och aluminium' },
  '10': { colors: ['Svart', 'Grön'], material: 'Acetat' },
  '11': { colors: ['Brun'] },
  '12': { sizes: ['38', '39', '40', '41', '42', '43'], colors: ['Röd', 'Vit'], material: 'Mesh och mocka' },
  '13': { sizes: ['36', '37', '38', '39', '40', '41'], colors: ['Brun'] },
  '14': { colors: ['Brun'] },
  '15': { colors: ['Svart'] },
  '16': { colors: ['Beige'] },
  '17': { colors: ['Brun'] },
  '18': { colors: ['Brun', 'Svart'] },
  '19': { sizes: ['XS', 'S', 'M', 'L'], colors: ['Röd'], material: 'Ullblandning' },
  '20': { colors: ['Vit', 'Grå'] },
};

export const CATALOG: CatalogProduct[] = BASE_CATALOG.map((p) => {
  const extra = DUMMY_ATTRIBUTES[p.id];
  if (!extra) return p;
  const { material, ...rest } = extra;
  return {
    ...p,
    ...rest,
    facts: material && !p.facts?.material ? { ...p.facts, material } : p.facts,
  };
});

// Kortformatet som komponenterna läser (price, isNew, isUsed), härlett från erbjudandena.
export const PRODUCTS: Product[] = CATALOG.map((p) => toCardProduct(p, OFFERS));

const KNOWN_IDS = new Set(CATALOG.map((p) => p.id));

/**
 * Produkt-id:n som finns i katalogen (brief 48). Sparade samlingar kan ha
 * gamla id:n från före katalogbytet; de hoppas tyst över i antal och listor.
 */
export function knownProductIds(ids: readonly string[]): string[] {
  return ids.filter((id) => KNOWN_IDS.has(id));
}
