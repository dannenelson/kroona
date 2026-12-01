// Översättning från databasens rader till appens typer (brief 87), så att
// komponenterna inte behöver ändras. Allt som skiljer databasen från dagens
// typer hanteras här:
// - Produktens kategori och typ: ett löv i kategoriträdet → category + type.
// - Storlekar och färger kommer från varianterna.
// - Nya erbjudanden ligger per variant i databasen; här grupperas de per säljare
//   till ett erbjudande (lägsta pris, bästa lager), som Produktdetalj visar i dag.
// - Pris i ören → kronor. Lagret low/out → few_left/out_of_stock.
// - Nyhet räknas fram: först sedd inom 30 dagar.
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
import { COLLECTION_FOLLOWERS, DEFAULT_FOLLOWED, PERSON_FOLLOWERS, RETAILER_FOLLOWERS } from './dummy';

const NEW_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

/** Rotkategoriernas slug → dagens ProductCategory. */
const ROOT_CATEGORY: Record<string, ProductCategory> = {
  klader: 'kläder',
  mobler: 'möbler',
  elektronik: 'elektronik',
};

/** Produktens kategorislug i databasen: typen (löv) om den finns, annars roten. */
export function categorySlugOf(product: { category: ProductCategory; type?: string }): string {
  if (product.type) return product.type;
  return Object.keys(ROOT_CATEGORY).find((k) => ROOT_CATEGORY[k] === product.category) ?? product.category;
}

/** Rotkategorins slug för en ProductCategory (kläder → klader). */
export function rootCategorySlug(category: ProductCategory): string {
  return Object.keys(ROOT_CATEGORY).find((k) => ROOT_CATEGORY[k] === category) ?? category;
}

// ---------------------------------------------------------------------------
// Rader (det som frågorna i lib/db väljer ut)
// ---------------------------------------------------------------------------

type CategoryRef = { slug: string; parent: { slug: string } | null };

export type OfferRow = {
  seller_item_id: string;
  condition_type: 'new' | 'used';
  condition_grade: OfferConditionGrade | null;
  condition_text: string | null;
  price_mode: 'fixed' | 'auction';
  price_minor: number;
  original_price_minor: number | null;
  stock: 'in_stock' | 'low' | 'out';
  shipping: string | null;
  url: string | null;
  status: 'active' | 'expired' | 'error';
  seller: { slug: string } | null;
};

export type ProductRow = {
  slug: string;
  name: string;
  first_seen_at: string;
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
  images: { url: string; position: number; aspect_ratio: number | null }[];
  variants: { size: string | null; color: string | null }[];
  certifications: { certification: { name: string } | null }[];
  offers: OfferRow[];
};

export const OFFER_SELECT = `seller_item_id, condition_type, condition_grade, condition_text, price_mode,
  price_minor, original_price_minor, stock, shipping, url, status, seller:organizations(slug)`;

/** Allt en produkt behöver (kort, detalj, filter): bilder, varianter, certifikat och erbjudanden. */
export const PRODUCT_SELECT = `slug, name, first_seen_at, is_featured, sustainability_score, rating, review_count,
  gender, age_group, material, country_of_origin,
  brand:brands!inner(slug, name),
  category:categories!inner(slug, parent:parent_id(slug)),
  style:styles(name),
  images:product_images(url, position, aspect_ratio),
  variants(size, color),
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
  brands: { name: string }[];
  certifications: {
    certification: { slug: string; name: string; issuer: string | null; explanation: string | null } | null;
  }[];
};

export const ORGANIZATION_SELECT = `slug, name, profile_type, description, values_text, initial, logo_url,
  is_online, stores, sustainability_score, sustainability_initiatives,
  brands(name),
  certifications:organization_certifications(certification:certifications(slug, name, issuer, explanation))`;

export type CollectionRow = {
  slug: string;
  name: string;
  tag: string | null;
  cover_url: string | null;
  logo_url: string | null;
  position: number;
  owner_is_kroona: boolean;
  owner_user_id: string | null;
  selection_mode: 'handpicked' | 'rule';
  owner_org: { slug: string } | null;
  rule_brand: { name: string } | null;
  rule_style: { name: string } | null;
  items: { position: number; product: { slug: string } | null }[];
};

export const COLLECTION_SELECT = `slug, name, tag, cover_url, logo_url, position, owner_is_kroona, owner_user_id,
  selection_mode,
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
};

export const PROFILE_SELECT = 'id, slug, name, handle, bio, initial';

export type AreaRow = {
  slug: string;
  name: string;
  description: string | null;
  position: number;
  categories: { category: CategoryRef | null }[];
  styles: { style: { name: string } | null }[];
};

export const AREA_SELECT = `slug, name, description, position,
  categories:area_categories(category:categories(slug, parent:parent_id(slug))),
  styles:area_styles(style:styles(name))`;

// ---------------------------------------------------------------------------
// Hjälpare
// ---------------------------------------------------------------------------

/** Produkternas ordning i dag (id 1, 2, …): numeriska slugs i talordning, annars text. */
export function bySlug(a: { slug: string }, b: { slug: string }): number {
  const na = Number(a.slug);
  const nb = Number(b.slug);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return a.slug.localeCompare(b.slug, 'sv');
}

const LETTER_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];
function sortSizes(sizes: string[]): string[] {
  const letters = sizes.filter((s) => LETTER_SIZES.includes(s)).sort((a, b) => LETTER_SIZES.indexOf(a) - LETTER_SIZES.indexOf(b));
  const numbers = sizes.filter((s) => !LETTER_SIZES.includes(s)).sort((a, b) => Number(a) - Number(b));
  return [...letters, ...numbers];
}

const distinct = <T,>(values: (T | null)[]) => [...new Set(values.filter((v): v is T => v !== null))];

const STOCK: Record<OfferRow['stock'], OfferStock> = { in_stock: 'in_stock', low: 'few_left', out: 'out_of_stock' };
const STOCK_RANK: Record<OfferStock, number> = { in_stock: 0, few_left: 1, out_of_stock: 2 };

/** Kategorilöv → dagens category + type. Rotkategori (Kläder): ingen typ. */
function categoryOf(ref: CategoryRef): { category: ProductCategory; type?: FurnitureType } {
  if (ref.parent) return { category: ROOT_CATEGORY[ref.parent.slug], type: ref.slug as FurnitureType };
  return { category: ROOT_CATEGORY[ref.slug] };
}

// ---------------------------------------------------------------------------
// Översättningar
// ---------------------------------------------------------------------------

export function toCatalogProduct(row: ProductRow, now = Date.now()): CatalogProduct {
  const images = [...row.images].sort((a, b) => a.position - b.position);
  const { category, type } = categoryOf(row.category);
  const sizes = sortSizes(distinct(row.variants.map((v) => v.size)));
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
    style: (row.style?.name ?? '') as ProductStyle,
  };
  if (images[0]?.aspect_ratio != null) product.aspectRatio = Number(images[0].aspect_ratio);
  if (images.length > 1) product.images = images.slice(1).map((i) => i.url);
  if (row.is_featured) product.featured = true;
  if (row.sustainability_score != null) product.sustainabilityScore = Number(row.sustainability_score);
  if (row.rating != null) product.rating = Number(row.rating);
  if (row.review_count != null) product.reviewCount = row.review_count;
  if (now - new Date(row.first_seen_at).getTime() < NEW_DAYS * DAY) product.isNewArrival = true;
  if (row.gender) product.gender = row.gender;
  if (row.age_group) product.ageGroup = row.age_group;
  if (type) product.type = type;
  if (facts) product.facts = facts;
  if (sizes.length) product.sizes = sizes;
  if (colors.length) product.colors = colors;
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
    const id = r.seller_item_id.split(':')[0];
    groups.set(id, [...(groups.get(id) ?? []), r]);
  }
  return [...groups.entries()]
    .map(([id, group]) => {
      const cheapest = [...group].sort((a, b) => a.price_minor - b.price_minor)[0];
      const stock = group.map((g) => STOCK[g.stock]).sort((a, b) => STOCK_RANK[a] - STOCK_RANK[b])[0];
      const offer: Offer = {
        id,
        productId: productSlug,
        retailerId: cheapest.seller!.slug,
        price: cheapest.price_minor / 100,
        condition: cheapest.condition_type,
        stock,
        shipping: cheapest.shipping ?? '',
        url: cheapest.url ?? '',
      };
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
  if (DEFAULT_FOLLOWED.has(row.slug)) retailer.defaultFollowed = true;
  if (row.sustainability_score != null) retailer.sustainabilityIndex = Number(row.sustainability_score);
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
export function toCollection(row: CollectionRow, personSlug: Map<string, string>): Collection {
  const curator: Collection['curator'] = row.owner_is_kroona
    ? { kind: 'kroona' }
    : row.owner_org
      ? { kind: 'retailer', id: row.owner_org.slug }
      : { kind: 'user', id: (row.owner_user_id && personSlug.get(row.owner_user_id)) || undefined };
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
  if (DEFAULT_FOLLOWED.has(row.slug)) collection.defaultFollowed = true;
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
    // DUMMY: riktiga siffror Fas 1
    followers: PERSON_FOLLOWERS[row.slug ?? ''] ?? 0,
  };
}

/**
 * Området i dagens form. Löv blir typer; ligger alla under samma rot sätts
 * också kategorin (som i dag, t.ex. Mjukt hem). Rotkategorier blir kategori.
 */
export function toArea(row: AreaRow): Area {
  const refs = row.categories.flatMap((c) => (c.category ? [c.category] : []));
  const leaves = refs.filter((r) => r.parent);
  const roots = refs.filter((r) => !r.parent);
  const filter: Area['filter'] = {};
  if (leaves.length) {
    filter.types = leaves.map((l) => l.slug as FurnitureType);
    const parents = new Set(leaves.map((l) => l.parent!.slug));
    if (parents.size === 1) filter.category = ROOT_CATEGORY[[...parents][0]];
  } else if (roots.length) {
    filter.category = ROOT_CATEGORY[roots[0].slug];
  }
  const styles = row.styles.flatMap((s) => (s.style ? [s.style.name as ProductStyle] : []));
  if (styles.length) filter.styles = styles;
  const area: Area = { id: row.slug, kind: 'area', name: row.name, description: row.description ?? '', filter };
  if (DEFAULT_FOLLOWED.has(row.slug)) area.defaultFollowed = true;
  return area;
}
