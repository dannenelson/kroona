// Översättning från databasens rader till appens typer (brief 87), så att
// komponenterna inte behöver ändras. Allt som skiljer databasen från dagens
// typer hanteras här:
// - Produktens kategori och typ: ett löv i kategoriträdet → category + type.
// - Storlekar och färger kommer från varianterna.
// - Nya erbjudanden ligger per variant i databasen; här grupperas de per säljare
//   till ett erbjudande (lägsta pris, bästa lager), som Produktdetalj visar i dag.
// - Pris i ören → kronor. Lagret low/out → few_left/out_of_stock; null (källan anger inget, brief 114) → inget.
// - Nyhet räknas fram: först sedd inom 30 dagar.
import { sortSizeKeys, type SizeFacet } from '../sizes';
import { socialEntries } from '../social';
import type {
  Area,
  Collection,
  CatalogProduct,
  Offer,
  OfferConditionGrade,
  OfferStock,
  Person,
  Retailer,
} from '../../types/catalog';
import type { ClothingAgeGroup, ClothingGender, FurnitureType, ProductCategory, ProductStyle } from '../../types/product';
import { COLOR_ORDER } from '../../data/colors';
import { CATEGORY_TYPE, ROOT_CATEGORY } from '../../data/categoryTypes';
import { COLLECTION_FOLLOWERS, PERSON_FOLLOWERS, RETAILER_FOLLOWERS } from './dummy';

const NEW_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

// Rötter och typer delas med seed (brief 95): data/categoryTypes.ts.
/** Produktens kategori i databasen (bladet), t.ex. för Liknande. */
export function categorySlugOf(product: { categorySlug?: string; category: ProductCategory }): string {
  return product.categorySlug ?? rootCategorySlug(product.category);
}

/** Rotkategorins slug för en ProductCategory (kläder → mode). */
export function rootCategorySlug(category: ProductCategory): string {
  return Object.keys(ROOT_CATEGORY).find((k) => ROOT_CATEGORY[k] === category) ?? category;
}

// ---------------------------------------------------------------------------
// Rader (det som frågorna i lib/db väljer ut)
// ---------------------------------------------------------------------------

/** En kategori med upp till två led föräldrar (trädet har tre nivåer, brief 94). */
type CategoryRef = { slug: string; parent: { slug: string; parent?: { slug: string } | null } | null };

/** Rotens slug: sista ledet uppåt. */
function rootSlugOf(ref: CategoryRef): string {
  return ref.parent?.parent?.slug ?? ref.parent?.slug ?? ref.slug;
}

export type OfferRow = {
  /** Erbjudandets id i databasen; klicket går via det (brief 103). */
  id: string;
  seller_item_id: string;
  /** Källan (inlästa erbjudanden, brief 94); null för seedens. */
  source_id: string | null;
  condition_type: 'new' | 'used';
  condition_grade: OfferConditionGrade | null;
  condition_text: string | null;
  price_mode: 'fixed' | 'auction';
  price_minor: number;
  original_price_minor: number | null;
  /** Null: källan anger inget lager (brief 114). */
  stock: 'in_stock' | 'low' | 'out' | null;
  shipping: string | null;
  status: 'active' | 'expired' | 'error';
  seller: { slug: string } | null;
};

export type ProductRow = {
  slug: string;
  name: string;
  /** Modellen (färgsyskon, brief 99); "Finns i N färger" på Produktdetalj (brief 114). */
  model_id: string | null;
  first_seen_at: string;
  /** Kom med i källans första inläsning: aldrig Nyhet (brief 95). */
  initial_load: boolean;
  is_featured: boolean;
  sustainability_score: number | null;
  rating: number | null;
  review_count: number | null;
  gender: ClothingGender | null;
  age_group: ClothingAgeGroup | null;
  material: string | null;
  country_of_origin: string | null;
  brand: { slug: string; name: string };
  category: CategoryRef;
  style: { name: string } | null;
  images: { url: string; thumb_url: string | null; position: number; aspect_ratio: number | null }[];
  variants: { size_kind: string | null; size_key: string | null; color: string | null }[];
  certifications: { certification: { name: string } | null }[];
  offers: OfferRow[];
};

// Länken hämtas inte: köp-knappen går via Edge Function go (brief 103).
export const OFFER_SELECT = `id, seller_item_id, source_id, condition_type, condition_grade, condition_text, price_mode,
  price_minor, original_price_minor, stock, shipping, status, seller:organizations(slug)`;

/** Allt en produkt behöver (kort, detalj, filter): bilder, varianter, certifikat och erbjudanden. */
export const PRODUCT_SELECT = `slug, name, model_id, first_seen_at, initial_load, is_featured, sustainability_score, rating, review_count,
  gender, age_group, material, country_of_origin,
  brand:brands!inner(slug, name),
  category:categories!inner(slug, parent:parent_id(slug, parent:parent_id(slug))),
  style:styles(name),
  images:product_images(url, thumb_url, position, aspect_ratio),
  variants(size_kind, size_key, color),
  certifications:product_certifications(certification:certifications(name)),
  offers(${OFFER_SELECT})`;

export type OrganizationRow = {
  slug: string;
  name: string;
  profile_type: Retailer['retailerType'];
  description: string | null;
  values_text: string | null;
  initial: string | null;
  logo_url: string | null;
  is_online: boolean;
  stores: string[];
  sustainability_score: number | null;
  sustainability_initiatives: { title: string; description: string }[];
  /** DUMMYDATA (brief 117). */
  rating: number | string | null;
  review_count: number | null;
  brands: { name: string }[];
  certifications: {
    certification: { slug: string; name: string; issuer: string | null; explanation: string | null } | null;
  }[];
};

export const ORGANIZATION_SELECT = `slug, name, profile_type, description, values_text, initial, logo_url,
  is_online, stores, sustainability_score, sustainability_initiatives, rating, review_count,
  brands(name),
  certifications:organization_certifications(certification:certifications(slug, name, issuer, explanation))`;

export type CollectionRow = {
  id: string;
  slug: string;
  name: string;
  tag: string | null;
  cover_url: string | null;
  logo_url: string | null;
  position: number;
  owner_is_kroona: boolean;
  owner_user_id: string | null;
  selection_mode: 'handpicked' | 'rule';
  /** Förvalt följd för nya konton (brief 88). */
  default_followed: boolean;
  owner_org: { slug: string } | null;
  rule_brand: { name: string } | null;
  rule_style: { name: string } | null;
  items: { position: number; product: { slug: string } | null }[];
};

export const COLLECTION_SELECT = `id, slug, name, tag, cover_url, logo_url, position, owner_is_kroona, owner_user_id,
  selection_mode, default_followed,
  owner_org:organizations(slug),
  rule_brand:brands(name),
  rule_style:styles(name),
  items:collection_items(position, product:products(slug))`;

export type ProfileRow = {
  id: string;
  slug: string | null;
  name: string;
  handle: string | null;
  bio: string | null;
  initial: string | null;
  avatar_url: string | null;
  /** Omslagsbild (brief 143). */
  cover_url: string | null;
  /** Sociala kanaler (brief 143): tjänst → användarnamn. */
  social: unknown;
  /** Riktig följarsiffra (profile_view, brief 144b). Saknas i listorna. */
  followers?: number;
};

export const PROFILE_SELECT = 'id, slug, name, handle, bio, initial, avatar_url, cover_url, social';

export type AreaRow = {
  slug: string;
  name: string;
  description: string | null;
  position: number;
  categories: { category: CategoryRef | null }[];
  styles: { style: { name: string } | null }[];
};

export const AREA_SELECT = `slug, name, description, position,
  categories:area_categories(category:categories(slug, parent:parent_id(slug, parent:parent_id(slug)))),
  styles:area_styles(style:styles(name))`;

// ---------------------------------------------------------------------------
// Hjälpare
// ---------------------------------------------------------------------------

/**
 * Katalogens ordning (brief 94, ersätter numeriska slugs): utvalda först,
 * sedan nyast (first_seen_at, på millisekunden), sedan namn och sist slug
 * (samma namn finns i flera varianter). Samma ordning som listmotorns
 * catalog_rank (brief 95).
 */
export function byCatalogOrder(
  a: { id?: string; featured?: boolean; firstSeenAt?: string; name: string },
  b: { id?: string; featured?: boolean; firstSeenAt?: string; name: string },
): number {
  if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;
  const ta = a.firstSeenAt ? Date.parse(a.firstSeenAt) : 0;
  const tb = b.firstSeenAt ? Date.parse(b.firstSeenAt) : 0;
  if (ta !== tb) return tb - ta;
  const byName = a.name.localeCompare(b.name, 'sv');
  if (byName !== 0 || !a.id || !b.id) return byName;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Varianternas tolkade storlekar (brief 109): Storlek och Mått var för sig, i storleksordning. */
function sizeKeys(variants: ProductRow['variants'], facet: SizeFacet): string[] {
  const kinds = facet === 'sizes' ? ['apparel', 'shoe', 'one_size'] : ['dimension', 'diameter'];
  return sortSizeKeys(facet, distinct(variants.filter((v) => v.size_kind && kinds.includes(v.size_kind)).map((v) => v.size_key)));
}

const distinct = <T,>(values: (T | null)[]) => [...new Set(values.filter((v): v is T => v !== null))];

const STOCK: Record<NonNullable<OfferRow['stock']>, OfferStock> = { in_stock: 'in_stock', low: 'few_left', out: 'out_of_stock' };

/**
 * Erbjudandets lager över varianterna (brief 114), försiktigt så att knapphet
 * aldrig hittas på: I lager om någon variant är det; annars okänt om någon
 * variant saknar uppgift; annars Få kvar om någon har det; annars Slut.
 */
export function groupStock(stocks: readonly (OfferRow['stock'])[]): OfferStock | undefined {
  if (stocks.includes('in_stock')) return 'in_stock';
  if (stocks.includes(null)) return undefined;
  if (stocks.includes('low')) return 'few_left';
  return stocks.length ? 'out_of_stock' : undefined;
}

/** Kategori i trädet → appens category + type (typ bara där den finns). */
function categoryOf(ref: CategoryRef): { category: ProductCategory; type?: FurnitureType } {
  const type = CATEGORY_TYPE[ref.slug];
  return type ? { category: ROOT_CATEGORY[rootSlugOf(ref)], type } : { category: ROOT_CATEGORY[rootSlugOf(ref)] };
}

// ---------------------------------------------------------------------------
// Översättningar
// ---------------------------------------------------------------------------

export function toCatalogProduct(row: ProductRow, now = Date.now()): CatalogProduct {
  const images = [...row.images].sort((a, b) => a.position - b.position);
  const { category, type } = categoryOf(row.category);
  const sizes = sizeKeys(row.variants, 'sizes');
  const dimensions = sizeKeys(row.variants, 'dimensions');
  const colors = distinct(row.variants.map((v) => v.color)).sort((a, b) => COLOR_ORDER.indexOf(a) - COLOR_ORDER.indexOf(b));
  const certification = row.certifications.find((c) => c.certification)?.certification?.name;
  const facts =
    row.material || row.country_of_origin || certification
      ? {
          ...(row.material ? { material: row.material } : {}),
          ...(row.country_of_origin ? { madeIn: row.country_of_origin } : {}),
          ...(certification ? { certification } : {}),
        }
      : undefined;
  const product: CatalogProduct = {
    id: row.slug,
    brand: row.brand.name,
    name: row.name,
    imageUrl: images[0]?.url ?? '',
    category,
    categorySlug: row.category.slug,
    firstSeenAt: row.first_seen_at,
    style: (row.style?.name ?? '') as ProductStyle,
  };
  if (images[0]?.aspect_ratio != null) product.aspectRatio = Number(images[0].aspect_ratio);
  if (images.length > 1) product.images = images.slice(1).map((i) => i.url);
  if (images[0]?.thumb_url) product.thumbUrl = images[0].thumb_url;
  if (row.is_featured) product.featured = true;
  if (row.sustainability_score != null) product.sustainabilityScore = Number(row.sustainability_score);
  if (row.rating != null) product.rating = Number(row.rating);
  if (row.review_count != null) product.reviewCount = row.review_count;
  if (!row.initial_load && now - new Date(row.first_seen_at).getTime() < NEW_DAYS * DAY) product.isNewArrival = true;
  if (row.gender) product.gender = row.gender;
  if (row.age_group) product.ageGroup = row.age_group;
  if (type) product.type = type;
  if (facts) product.facts = facts;
  if (sizes.length) product.sizes = sizes;
  if (dimensions.length) product.dimensions = dimensions;
  if (colors.length) product.colors = colors;
  if (row.model_id) product.modelId = row.model_id;
  return product;
}

/**
 * Erbjudanden för en produkt i dagens form. Nya ligger per variant i databasen
 * och grupperas per säljare (seller_item_id före ':' är dagens id). Begagnade
 * är redan ett per annons. Bara aktiva erbjudanden visas.
 */
export function toOffers(productSlug: string, rows: OfferRow[]): Offer[] {
  const active = rows.filter((r) => r.status === 'active' && r.seller);
  const groups = new Map<string, OfferRow[]>();
  for (const r of active) {
    // Inlästa erbjudanden (brief 94, med källa): ett per säljare och skick, med
    // lägsta priset över varianterna. Seedens: id före ':' som förut.
    const id = r.source_id ? `${r.seller?.slug}:${r.condition_type}` : r.seller_item_id.split(':')[0];
    groups.set(id, [...(groups.get(id) ?? []), r]);
  }
  return [...groups.entries()]
    .map(([id, group]) => {
      const cheapest = [...group].sort((a, b) => a.price_minor - b.price_minor)[0];
      const stock = groupStock(group.map((g) => g.stock));
      const offer: Offer = {
        id,
        productId: productSlug,
        retailerId: cheapest.seller!.slug,
        price: cheapest.price_minor / 100,
        condition: cheapest.condition_type,
        shipping: cheapest.shipping ?? '',
      };
      if (stock) offer.stock = stock;
      // Varianterna (storlekarna) kan ha olika pris: "Från" (brief 131).
      const highest = Math.max(...group.filter((g) => g.condition_grade !== 'F').map((g) => g.price_minor));
      if (highest > cheapest.price_minor) offer.maxPrice = highest / 100;
      // Inläst erbjudande: klicket går via det billigaste erbjudandets id (brief 103).
      if (cheapest.source_id) {
        offer.external = true;
        offer.offerId = cheapest.id;
      }
      if (cheapest.original_price_minor != null) offer.originalPrice = cheapest.original_price_minor / 100;
      if (cheapest.condition_type === 'used') {
        if (cheapest.condition_text) offer.conditionNote = cheapest.condition_text;
        offer.pricing = cheapest.price_mode;
        if (cheapest.condition_grade) offer.conditionGrade = cheapest.condition_grade;
      }
      return offer;
    })
    .sort((a, b) => a.id.localeCompare(b.id, 'sv', { numeric: true }));
}

export function toRetailer(row: OrganizationRow): Retailer {
  const retailer: Retailer = {
    id: row.slug,
    kind: 'retailer',
    name: row.name,
    retailerType: row.profile_type,
    description: row.description ?? '',
    values: row.values_text ?? '',
    presence: { online: row.is_online, stores: row.stores ?? [] },
    initial: row.initial ?? '',
    // DUMMY: riktiga siffror Fas 1
    followers: RETAILER_FOLLOWERS[row.slug] ?? 0,
  };
  const owned = row.brands[0]?.name;
  if (row.profile_type === 'brand' && owned) retailer.brandName = owned;
  if (row.logo_url) retailer.logoUrl = row.logo_url;
  if (row.sustainability_score != null) retailer.sustainabilityIndex = Number(row.sustainability_score);
  if (row.rating != null) retailer.rating = Number(row.rating);
  if (row.review_count != null) retailer.reviewCount = row.review_count;
  const certifications = row.certifications.flatMap((c) =>
    c.certification
      ? [
          {
            id: c.certification.slug,
            name: c.certification.name,
            ...(c.certification.issuer ? { issuer: c.certification.issuer } : {}),
            description: c.certification.explanation ?? '',
          },
        ]
      : [],
  );
  if (certifications.length) retailer.certifications = certifications;
  if (row.sustainability_initiatives?.length) {
    retailer.initiatives = row.sustainability_initiatives.map((i, n) => ({
      id: `${row.slug}-${n + 1}`,
      title: i.title,
      description: i.description,
    }));
  }
  return retailer;
}

/** Samlingen i dagens form. `personSlug` slår upp ägarens profilslug (användarens id → slug). */
export function toCollection(row: CollectionRow, personId: Map<string, string>): Collection {
  const curator: Collection['curator'] = row.owner_is_kroona
    ? { kind: 'kroona' }
    : row.owner_org
      ? { kind: 'retailer', id: row.owner_org.slug }
      : { kind: 'user', id: (row.owner_user_id && (personId.get(row.owner_user_id) ?? row.owner_user_id)) || undefined };
  const filter: Collection['filter'] =
    row.selection_mode === 'rule' && row.rule_brand
      ? { type: 'brand', value: row.rule_brand.name }
      : row.selection_mode === 'rule' && row.rule_style
        ? { type: 'style', value: row.rule_style.name as ProductStyle }
        : {
            type: 'products',
            ids: [...row.items]
              .sort((a, b) => a.position - b.position)
              .flatMap((i) => (i.product ? [i.product.slug] : [])),
          };
  const collection: Collection = {
    id: row.slug,
    kind: 'collection',
    // DUMMY: riktiga siffror Fas 1
    followers: COLLECTION_FOLLOWERS[row.slug] ?? 0,
    name: row.name,
    tag: row.tag ?? '',
    imageUrl: row.cover_url ?? '',
    filter,
    curator,
  };
  if (row.logo_url) collection.logoUrl = row.logo_url;
  // En användares samling (brief 145): databasens id och ägaren, för Rapportera.
  if (!row.owner_is_kroona && !row.owner_org && row.owner_user_id) {
    collection.dbId = row.id;
    collection.ownerUserId = row.owner_user_id;
  }
  if (row.default_followed) collection.defaultFollowed = true;
  return collection;
}

export function toPerson(row: ProfileRow): Person {
  return {
    id: row.slug ?? row.id,
    kind: 'person',
    name: row.name,
    handle: row.handle ?? '',
    bio: row.bio ?? '',
    initial: row.initial ?? '',
    userId: row.id,
    ...(row.avatar_url ? { avatarUrl: row.avatar_url } : {}),
    ...(row.cover_url ? { coverUrl: row.cover_url } : {}),
    social: socialEntries(row.social),
    ...(row.slug ? { featured: true } : {}),
    // Påhittade personer: DUMMY. Riktiga konton: antalet följningar (brief 144b).
    followers: row.slug ? (PERSON_FOLLOWERS[row.slug] ?? 0) : (row.followers ?? 0),
  };
}

/**
 * Området i dagens form. Löv blir typer; ligger alla under samma rot sätts
 * också kategorin (som i dag, t.ex. Mjukt hem). Rotkategorier blir kategori.
 */
export function toArea(row: AreaRow): Area {
  // Kategorier med typ blir typer; övriga ger bara rotens kategori (brief 94).
  const refs = row.categories.flatMap((c) => (c.category ? [c.category] : []));
  const types = [...new Set(refs.flatMap((r) => (CATEGORY_TYPE[r.slug] ? [CATEGORY_TYPE[r.slug]] : [])))];
  const roots = new Set(refs.map(rootSlugOf));
  const filter: Area['filter'] = {};
  if (types.length) filter.types = types;
  if (roots.size === 1) filter.category = ROOT_CATEGORY[[...roots][0]];
  const styles = row.styles.flatMap((s) => (s.style ? [s.style.name as ProductStyle] : []));
  if (styles.length) filter.styles = styles;
  const area: Area = { id: row.slug, kind: 'area', name: row.name, description: row.description ?? '', filter };
  return area;
}
