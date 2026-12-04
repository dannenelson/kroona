// Säljare med produktfil och deras källor (brief 94). Källa för scripts/seed.ts.
// url_secret är namnet på hemligheten med filens adress (Edge Function
// secrets), aldrig själva adressen. Kategorimappningen läses ur
// supabase/mappings/<källa>-categories.csv ("-" = hoppa över).

export type FeedOrganization = {
  slug: string;
  name: string;
  profileType: 'store' | 'brand';
  commercialMode: 'network' | 'direct';
  initial: string;
  description: string;
  /** Dold i appen (brief 95): butiken, dess erbjudanden och produkter som bara den säljer. */
  hidden?: boolean;
  /** Varumärken (slug) som inläsningen skapar och som ska döljas med butiken. */
  hiddenBrands?: string[];
  /** Varumärket organisationen äger (brief 101): dess fil är ägarens (rang 2). */
  ownsBrand?: { slug: string; name: string };
};

export type FeedSource = {
  slug: string;
  organization: string;
  type: 'direct' | 'network' | 'manual';
  format: 'awin_csv';
  urlSecret?: string;
  storagePath?: string;
  network?: string;
  programId?: string;
  /** Urvalet; `thumb_param` = källans storleksparameter för tumnaglar (brief 97). */
  selection?: { per_category: number; images_per_product: number; thumb_param?: { name: string; width: number } };
  mappingFile: string;
};

export const FEED_ORGANIZATIONS: FeedOrganization[] = [
  {
    slug: 'homeroom',
    name: 'Homeroom',
    profileType: 'store',
    commercialMode: 'network',
    initial: 'H',
    description: 'Inredning, möbler och textil. Säljs via Awin.',
  },
  {
    // Påhittad butik för styrda testfall (brief 94).
    slug: 'testbutiken',
    name: 'Testbutiken',
    profileType: 'store',
    commercialMode: 'direct',
    initial: 'T',
    description: 'Påhittad butik för test av inläsningen (demo).',
    hidden: true,
    hiddenBrands: ['testbutikens-egna'],
  },
  {
    // Påhittat varumärke med egen fil, för rangordningen mellan källor (brief 101).
    slug: 'testmarket',
    name: 'Testmärket',
    profileType: 'brand',
    commercialMode: 'direct',
    initial: 'T',
    description: 'Påhittat varumärke för test av fältkällor (demo).',
    hidden: true,
    ownsBrand: { slug: 'testmarket', name: 'Testmärket' },
  },
];

export const FEED_SOURCES: FeedSource[] = [
  {
    slug: 'homeroom-awin',
    organization: 'homeroom',
    type: 'network',
    format: 'awin_csv',
    urlSecret: 'AWIN_HOMEROOM_FEED_URL',
    network: 'awin',
    programId: '12846',
    // HomeRooms bildserver skalar själv (`mw=`): tumnageln hämtas i 540 px (brief 97).
    selection: { per_category: 25, images_per_product: 2, thumb_param: { name: 'mw', width: 540 } },
    mappingFile: 'supabase/mappings/homeroom-categories.csv',
  },
  {
    slug: 'testbutiken',
    organization: 'testbutiken',
    type: 'direct',
    format: 'awin_csv',
    storagePath: 'testbutiken/latest.csv',
    mappingFile: 'supabase/mappings/testbutiken-categories.csv',
  },
  {
    // Varumärkesägarens fil (brief 101), dold som organisationen.
    slug: 'testmarket',
    organization: 'testmarket',
    type: 'direct',
    format: 'awin_csv',
    storagePath: 'testmarket/latest.csv',
    mappingFile: 'supabase/mappings/testmarket-categories.csv',
  },
];
