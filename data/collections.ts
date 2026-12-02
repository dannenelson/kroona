// Samlingarna som källa för scripts/seed.ts. Appen läser dem från Supabase sedan
// brief 87; hjälparna ligger i lib/collections.ts och tar datan som argument.
import type { Collection } from '../types/catalog';
import { CATALOG } from './products';

// Samlingarnas omslag tas från en av produkternas bilder (brief 48).
const PRODUCTS_BY_ID: Record<string, string> = Object.fromEntries(CATALOG.map((p) => [p.id, p.imageUrl]));

// Typerna ligger i types/catalog.ts sedan brief 87 (appen läser samlingarna från Supabase).
export type { Collection, CollectionCurator, CollectionFilter } from '../types/catalog';

const img = (id: string) => PRODUCTS_BY_ID[id];

export const COLLECTIONS: Collection[] = [
  {
    id: '1',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 1720, // DUMMYDATA
    kind: 'collection',
    name: 'J.Lindeberg',
    tag: 'Varumärke',
    imageUrl: img('6'),
    filter: { type: 'brand', value: 'J.Lindeberg' },
    curator: { kind: 'retailer', id: 'brand-j-lindeberg' },
  },
  {
    id: '4',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 2050, // DUMMYDATA
    kind: 'collection',
    name: 'Filippa K',
    tag: 'Varumärke',
    imageUrl: img('1'),
    filter: { type: 'brand', value: 'Filippa K' },
    curator: { kind: 'retailer', id: 'brand-filippa-k' },
  },
  {
    id: '2',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 8420, // DUMMYDATA
    kind: 'collection',
    name: 'Skandinavisk stil',
    tag: 'Tema',
    imageUrl: img('17'),
    filter: { type: 'style', value: 'Skandinavisk' },
    curator: { kind: 'kroona' },
  },
  {
    id: '3',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 6310, // DUMMYDATA
    kind: 'collection',
    name: 'Urban stil',
    tag: 'Tema',
    imageUrl: img('15'),
    filter: { type: 'style', value: 'Urban' },
    curator: { kind: 'kroona' },
  },
  // Kroonas redaktionella samlingar med logotyp (brief 48, logotyper i data/logos.ts).
  {
    id: 'k-smarta-hem',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 4980, // DUMMYDATA
    kind: 'collection',
    name: 'Smarta hem',
    tag: 'Tema',
    imageUrl: img('7'),
    filter: { type: 'products', ids: ['7', '4', '9', '2'] },
    curator: { kind: 'kroona' },
  },
  {
    id: 'k-gaming-deluxe',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 3760, // DUMMYDATA
    kind: 'collection',
    name: 'Gaming Deluxe',
    tag: 'Tema',
    imageUrl: img('9'),
    filter: { type: 'products', ids: ['9', '2', '7', '14'] },
    curator: { kind: 'kroona' },
  },
  {
    id: 'k-handla-hallbart',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 7150, // DUMMYDATA
    kind: 'collection',
    name: 'Handla hållbart',
    tag: 'Tema',
    imageUrl: img('16'),
    // De sju produkterna med högst hållbarhetspoäng (4,3–4,8).
    filter: { type: 'products', ids: ['17', '16', '14', '1', '4', '20', '8'] },
    curator: { kind: 'kroona' },
  },
  {
    id: 'k-second-hand',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 5640, // DUMMYDATA
    kind: 'collection',
    name: 'Second Hand',
    tag: 'Tema',
    imageUrl: img('19'),
    // Kläder som också finns begagnade.
    filter: { type: 'products', ids: ['1', '11', '13', '19', '10'] },
    curator: { kind: 'kroona' },
  },
  {
    id: 'k-second-life',
    // Förvalt följd för nya konton (collections.default_followed, brief 88).
    defaultFollowed: true,
    followers: 4230, // DUMMYDATA
    kind: 'collection',
    name: 'Second Life',
    tag: 'Tema',
    imageUrl: img('16'),
    // Hemprodukter som också finns begagnade.
    filter: { type: 'products', ids: ['16', '14', '17', '2'] },
    curator: { kind: 'kroona' },
  },
];

// Varumärkenas och butikernas egna kollektioner (brief 29, omgjorda i brief 48),
// visas på Partnerdetalj. DUMMYDATA (Fas 0): namn och urval är påhittade; i Fas 1+
// skapar återförsäljarna dem själva. Bara kollektioner med minst 2 produkter.
export const RETAILER_COLLECTIONS: Collection[] = [
  {
    id: 'jl-sneakers',
    followers: 940, // DUMMYDATA
    kind: 'collection',
    name: 'Sneakers',
    tag: 'Kollektion',
    imageUrl: img('12'),
    filter: { type: 'products', ids: ['6', '12'] },
    curator: { kind: 'retailer', id: 'brand-j-lindeberg' },
  },
  {
    id: 'fk-host',
    followers: 1240, // DUMMYDATA
    kind: 'collection',
    name: 'Höstgarderob',
    tag: 'Kollektion',
    imageUrl: img('1'),
    filter: { type: 'products', ids: ['1', '11', '18'] },
    curator: { kind: 'retailer', id: 'brand-filippa-k' },
  },
  {
    id: 'fk-vaskor',
    followers: 860, // DUMMYDATA
    kind: 'collection',
    name: 'Väskor',
    tag: 'Kollektion',
    imageUrl: img('11'),
    filter: { type: 'products', ids: ['11', '18'] },
    curator: { kind: 'retailer', id: 'brand-filippa-k' },
  },
  {
    id: 'wd-urban',
    followers: 730, // DUMMYDATA
    kind: 'collection',
    name: 'Urban vardag',
    tag: 'Kollektion',
    imageUrl: img('15'),
    filter: { type: 'products', ids: ['3', '15'] },
    curator: { kind: 'retailer', id: 'brand-weekday' },
  },
  {
    id: 'hm-sommar',
    followers: 1510, // DUMMYDATA
    kind: 'collection',
    name: 'Sommarfavoriter',
    tag: 'Kollektion',
    imageUrl: img('5'),
    filter: { type: 'products', ids: ['5', '10'] },
    curator: { kind: 'retailer', id: 'brand-hm' },
  },
  {
    id: 'lx-host',
    followers: 620, // DUMMYDATA
    kind: 'collection',
    name: 'Höst i stan',
    tag: 'Kollektion',
    imageUrl: img('19'),
    filter: { type: 'products', ids: ['19', '13', '8'] },
    curator: { kind: 'retailer', id: 'brand-lindex' },
  },
  {
    id: 'nn-vardagsrum',
    followers: 480, // DUMMYDATA
    kind: 'collection',
    name: 'Vardagsrummet',
    tag: 'Kollektion',
    imageUrl: img('17'),
    filter: { type: 'products', ids: ['17', '20', '4', '16'] },
    curator: { kind: 'retailer', id: 'store-nordic-nest' },
  },
  {
    id: 'rd-klassiker',
    followers: 390, // DUMMYDATA
    kind: 'collection',
    name: 'Designklassiker',
    tag: 'Kollektion',
    imageUrl: img('14'),
    filter: { type: 'products', ids: ['14', '20', '4'] },
    curator: { kind: 'retailer', id: 'store-royal-design' },
  },
];

// Personers publika samlingar (brief 37, omgjorda i brief 48), visas på profilvyn
// och under "Populära samlingar" på Hem. DUMMYDATA (Fas 0): påhittade personer och urval.
export const PEOPLE_COLLECTIONS: Collection[] = [
  {
    id: 'pc-maja-ull',
    followers: 312, // DUMMYDATA
    kind: 'collection',
    name: 'Höstlook i ull och mocka',
    tag: 'Samling',
    imageUrl: img('1'),
    filter: { type: 'products', ids: ['1', '13', '19', '11'] },
    curator: { kind: 'user', id: 'p-maja' },
  },
  {
    id: 'pc-maja-fynd',
    followers: 184, // DUMMYDATA
    kind: 'collection',
    name: 'Bästa begagnade fynden',
    tag: 'Samling',
    imageUrl: img('16'),
    filter: { type: 'products', ids: ['16', '14', '10', '13'] },
    curator: { kind: 'user', id: 'p-maja' },
  },
  {
    id: 'pc-oskar-hem',
    followers: 257, // DUMMYDATA
    kind: 'collection',
    name: 'Litet hem, stora favoriter',
    tag: 'Samling',
    imageUrl: img('17'),
    filter: { type: 'products', ids: ['17', '20', '4', '7'] },
    curator: { kind: 'user', id: 'p-oskar' },
  },
  {
    id: 'pc-sara-urban',
    followers: 143, // DUMMYDATA
    kind: 'collection',
    name: 'Urban på budget',
    tag: 'Samling',
    imageUrl: img('3'),
    filter: { type: 'products', ids: ['3', '10', '15', '5'] },
    curator: { kind: 'user', id: 'p-sara' },
  },
];

/** Alla samlingar som kan öppnas i Samlingsdetalj. */
export const ALL_COLLECTIONS: Collection[] = [...COLLECTIONS, ...RETAILER_COLLECTIONS, ...PEOPLE_COLLECTIONS];
