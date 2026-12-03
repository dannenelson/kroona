// Läsbara slugs för dummyprodukterna (brief 95), samma regel som för inlästa
// produkter i brief 94: varumärke och namn, gemener, å/ä → a, ö → o, övrigt → -.
// data/ använder fortfarande id 1–20 internt; seed översätter med den här
// tabellen. De gamla slugsen leder vidare (product_slug_redirects), så att
// arkivet i telefonen och länkar med "7" fortsätter fungera.
export const PRODUCT_SLUGS: Record<string, string> = {
  '1': 'filippa-k-fringe-knit-poncho',
  '2': 'sonora-retro-headphones',
  '3': 'weekday-black-studio-sneaker-i-atervunnen-mesh',
  '4': 'ljusverket-brass-pendant-set',
  '5': 'h-m-red-runner-sneaker-med-stotdampande-sula-och-reflexdetaljer',
  '6': 'j-lindeberg-black-low-sneaker',
  '7': 'sonora-smart-speaker',
  '8': 'lindex-navy-daypack',
  '9': 'sonora-over-ear-headphones',
  '10': 'h-m-classic-sunglasses',
  '11': 'filippa-k-woven-leather-tote',
  '12': 'j-lindeberg-orange-air-sneaker',
  '13': 'lindex-suede-ankle-boots-i-vegetabiliskt-garvad-mocka-med-dragkedja',
  '14': 'ekens-verkstad-bentwood-lounge-chair-i-bojd-ek',
  '15': 'weekday-leather-backpack',
  '16': 'ekens-verkstad-rattan-lounge-chair',
  '17': 'ekens-verkstad-oak-coffee-table',
  '18': 'filippa-k-saddle-shoulder-bag',
  '19': 'lindex-double-breasted-blazer-i-ullblandning',
  '20': 'nordform-white-armchair',
};

/** Slugen i dag för en slug som kan vara gammal (arkivet i telefonen, länkar). */
export const currentSlug = (slug: string): string => PRODUCT_SLUGS[slug] ?? slug;
