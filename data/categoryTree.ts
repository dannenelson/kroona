// Kategoriträdet (D0, fas05-datamodell "Kategoriträdet", beslutat 2026-12-02).
// Källa för scripts/seed.ts: kategorier med position i tabellens ordning och
// Google-id i category_google_ids. Nivå 1 = kort på Hitta, nivå 2 = flikar och
// nivå 3 = pillar i Kategorivyn (spec-forslag F2).
//
// Slug = namnet i gemener, å/ä → a, ö → o, & och mellanslag → -, dubbla
// bindestreck bort. Samma slugs som i supabase/mappings/homeroom-categories.csv.
// Undantag: "Kuddar & plädar" har slugen kuddar-plader, som i mappningsfilen
// (regeln skulle ge kuddar-pladar).

export type CategoryNode = {
  name: string;
  /** Sätts bara när slugen inte följer regeln. */
  slug?: string;
  /** Googles produktkategori-id (taxonomi 2021-09-21). */
  google?: number[];
  children?: CategoryNode[];
};

export const CATEGORY_TREE: CategoryNode[] = [
  {
    name: 'Mode',
    google: [166, 5181],
    children: [
      {
        name: 'Kläder',
        google: [1604],
        children: [
          { name: 'Toppar & t-shirts', google: [212] },
          { name: 'Skjortor & blusar', google: [212] },
          { name: 'Tröjor & stickat', google: [212] },
          { name: 'Hoodies & sweatshirts', google: [212] },
          { name: 'Ytterkläder', google: [203] },
          { name: 'Byxor & jeans', google: [204] },
          { name: 'Shorts', google: [207] },
          { name: 'Klänningar & kjolar', google: [2271, 1581, 5344] },
          { name: 'Kostym & kavaj', google: [1594] },
          { name: 'Underkläder & sov', google: [213, 208] },
          { name: 'Badkläder', google: [211] },
          { name: 'Träningskläder', google: [5322] },
        ],
      },
      {
        name: 'Skor',
        google: [187],
        // Google delar inte upp skor: butikens product_type avgör.
        children: [{ name: 'Sneakers' }, { name: 'Kängor & boots' }, { name: 'Finskor' }, { name: 'Sandaler' }, { name: 'Tofflor' }],
      },
      {
        name: 'Väskor',
        google: [6551, 5181],
        children: [
          { name: 'Handväskor', google: [3032] },
          { name: 'Ryggsäckar', google: [100] },
          { name: 'Plånböcker', google: [2668] },
          { name: 'Resväskor', google: [107] },
        ],
      },
      {
        name: 'Accessoarer',
        google: [167, 188],
        children: [
          { name: 'Smycken', google: [188] },
          { name: 'Klockor', google: [201] },
          { name: 'Solglasögon', google: [178] },
          { name: 'Mössor & kepsar', google: [173, 2020] },
          { name: 'Halsdukar & sjalar', google: [177] },
          { name: 'Handskar', google: [170] },
          { name: 'Bälten', google: [169] },
        ],
      },
    ],
  },
  {
    name: 'Hem & inredning',
    google: [436, 594, 696, 4171, 638],
    children: [
      {
        name: 'Möbler',
        google: [436],
        children: [
          { name: 'Soffor', google: [460] },
          { name: 'Fåtöljer', google: [6499] },
          { name: 'Stolar', google: [443] },
          { name: 'Bord', google: [6392] },
          { name: 'Förvaring', google: [6356, 464] },
          { name: 'Sängar', google: [6433] },
        ],
      },
      { name: 'Belysning', google: [594] },
      {
        name: 'Textil',
        google: [4171],
        children: [
          { name: 'Mattor', google: [598] },
          { name: 'Gardiner', google: [2882] },
          { name: 'Kuddar & plädar', slug: 'kuddar-plader', google: [4454, 1985] },
          { name: 'Sängkläder', google: [569] },
        ],
      },
      {
        name: 'Dekor',
        google: [696],
        children: [
          { name: 'Vaser', google: [602] },
          { name: 'Ljus & ljusstakar', google: [588, 2784, 4770] },
          { name: 'Tavlor & speglar', google: [9, 595, 597] },
          { name: 'Krukor', google: [721] },
        ],
      },
      { name: 'Kök & servering', google: [638] },
    ],
  },
  // Testkategori i demot, utanför trädet (spec-forslag F2).
  { name: 'Elektronik', children: [{ name: 'Teknik' }] },
];

/** Slug enligt regeln ovan. */
export function categorySlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[&\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Gamla kategorislugs (före brief 94) → nya. Dummyprodukter och områden flyttas, de gamla tas bort. */
export const RENAMED_CATEGORIES: Record<string, string> = {
  stol: 'stolar',
  soffa: 'soffor',
  förvaring: 'forvaring',
  matta: 'mattor',
};
