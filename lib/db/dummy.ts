// Dummyvärden som ligger kvar i appen (brief 87). Följarsiffror och förvalt
// följda finns inte i databasen.
// DUMMY: riktiga siffror Fas 1. Förvalt följda flyttas till nya konton i steg C.

/** DUMMY: riktiga siffror Fas 1. Antal följare exklusive användaren, per återförsäljare (slug). */
export const RETAILER_FOLLOWERS: Record<string, number> = {
  'brand-j-lindeberg': 2860,
  'brand-filippa-k': 3410,
  'brand-weekday': 2140,
  'brand-hm': 4870,
  'brand-lindex': 1930,
  'store-nordic-nest': 1560,
  'store-royal-design': 1280,
  'sh-aterbruket': 412,
  'sh-budrummet': 268,
};

/** DUMMY: riktiga siffror Fas 1. Per samling (slug). */
export const COLLECTION_FOLLOWERS: Record<string, number> = {
  '1': 1720,
  '4': 2050,
  '2': 8420,
  '3': 6310,
  'k-smarta-hem': 4980,
  'k-gaming-deluxe': 3760,
  'k-handla-hallbart': 7150,
  'k-second-hand': 5640,
  'k-second-life': 4230,
  'jl-sneakers': 940,
  'fk-host': 1240,
  'fk-vaskor': 860,
  'wd-urban': 730,
  'hm-sommar': 1510,
  'lx-host': 620,
  'nn-vardagsrum': 480,
  'rd-klassiker': 390,
  'pc-maja-ull': 312,
  'pc-maja-fynd': 184,
  'pc-oskar-hem': 257,
  'pc-sara-urban': 143,
};

/** DUMMY: riktiga siffror Fas 1. Per person (slug). */
export const PERSON_FOLLOWERS: Record<string, number> = {
  'p-maja': 1240,
  'p-oskar': 860,
  'p-sara': 2310,
  'p-ali': 540,
  'p-elin': 3080,
};

/** DUMMY: förvalt följda i demot (bara data, logiken byggs i steg C). */
export const DEFAULT_FOLLOWED = new Set<string>([
  'brand-j-lindeberg',
  'brand-filippa-k',
  '1',
  '2',
  'area-hemmakontor',
  'area-mjukt-hem',
]);

/**
 * DUMMY: följs från start när inget är sparat (Kroonas samlingar och
 * varumärkenas regelsamlingar, som COLLECTIONS i data/). Flyttas till nya
 * konton i steg C.
 */
export const INITIALLY_FOLLOWED_COLLECTIONS = [
  '1',
  '4',
  '2',
  '3',
  'k-smarta-hem',
  'k-gaming-deluxe',
  'k-handla-hallbart',
  'k-second-hand',
  'k-second-life',
];
