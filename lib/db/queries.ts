// Frågorna mot Supabase (brief 87). Skärmarna pratar aldrig med Supabase
// direkt: de använder hooks i lib/db/hooks.ts, som anropar funktionerna här.
// Varje funktion returnerar dagens typer (översättningen i lib/db/map.ts).
// Produktlistor filtreras i frågan (kategori, stil, varumärke, säljare, slugs).
// TODO Fas 1: paginering
import { supabase } from '../supabase';
import { toCardProduct } from '../cardProduct';
import type { Area, CatalogProduct, Collection, Offer, Person, Retailer } from '../../types/catalog';
import type { Product } from '../../types/product';
import {
  AREA_SELECT,
  COLLECTION_SELECT,
  ORGANIZATION_SELECT,
  PRODUCT_SELECT,
  PROFILE_SELECT,
  bySlug,
  toArea,
  toCatalogProduct,
  toCollection,
  toOffers,
  toPerson,
  toRetailer,
  type AreaRow,
  type CollectionRow,
  type OrganizationRow,
  type ProductRow,
  type ProfileRow,
} from './map';

/** Fel från Supabase blir vanliga Error, så att TanStack Query visar felläget. */
function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

// ---------------------------------------------------------------------------
// Produkter
// ---------------------------------------------------------------------------

/** Produkter med kortformat, kanonisk form och erbjudanden (samma som data/ gav). */
export type ProductSet = { catalog: CatalogProduct[]; products: Product[]; offers: Offer[] };

/** Urval för produktlistor. Tomt urval = alla aktiva produkter. */
export type ProductQuery = {
  slugs?: string[];
  /** Varumärkets namn (som Product.brand). */
  brand?: string;
  /** Säljarens slug (organisation): produkter den har erbjudanden på. */
  seller?: string;
  /** Kategorins slug: rot (t.ex. mobler) eller löv (t.ex. stol). */
  category?: string;
  /** Stilens namn. */
  style?: string;
};

function toProductSet(rows: ProductRow[]): ProductSet {
  const now = Date.now();
  const sorted = [...rows].sort(bySlug);
  const catalog = sorted.map((r) => toCatalogProduct(r, now));
  const offers = sorted.flatMap((r) => toOffers(r.slug, r.offers));
  return { catalog, offers, products: catalog.map((p) => toCardProduct(p, offers)) };
}

/** Kategorin och dess barn (ett löv ger bara sig själv). */
async function categoryIds(slug: string): Promise<string[]> {
  const rows = must(await supabase.from('categories').select('id, slug, parent_id')) as {
    id: string;
    slug: string;
    parent_id: string | null;
  }[];
  const target = rows.find((r) => r.slug === slug);
  if (!target) return [];
  return rows.filter((r) => r.id === target.id || r.parent_id === target.id).map((r) => r.id);
}

export async function fetchProducts(query: ProductQuery = {}): Promise<ProductSet> {
  let slugs = query.slugs;
  if (query.seller) {
    const offered = must(
      await supabase.from('offers').select('product:products(slug), seller:organizations!inner(slug)').eq('seller.slug', query.seller),
    ) as unknown as { product: { slug: string } | null }[];
    const sellerSlugs = [...new Set(offered.flatMap((o) => (o.product ? [o.product.slug] : [])))];
    slugs = slugs ? slugs.filter((s) => sellerSlugs.includes(s)) : sellerSlugs;
  }
  if (slugs && slugs.length === 0) return { catalog: [], products: [], offers: [] };

  let request = supabase.from('products').select(PRODUCT_SELECT).eq('status', 'active');
  if (slugs) request = request.in('slug', slugs);
  if (query.brand) request = request.eq('brand.name', query.brand);
  if (query.category) request = request.in('category_id', await categoryIds(query.category));
  if (query.style) {
    const style = must(await supabase.from('styles').select('id').eq('name', query.style)) as { id: string }[];
    request = request.in('style_id', style.map((s) => s.id));
  }
  return toProductSet(must(await request) as unknown as ProductRow[]);
}

// ---------------------------------------------------------------------------
// Organisationer, personer, samlingar, områden och kategorier
// ---------------------------------------------------------------------------

export async function fetchRetailers(): Promise<Retailer[]> {
  const rows = must(await supabase.from('organizations').select(ORGANIZATION_SELECT).order('position')) as unknown as OrganizationRow[];
  return rows.map(toRetailer);
}

export async function fetchPeople(): Promise<Person[]> {
  const rows = must(
    await supabase.from('profiles').select(PROFILE_SELECT).eq('is_public', true).not('slug', 'is', null).order('created_at'),
  ) as ProfileRow[];
  return rows.map(toPerson);
}

/** Samlingarna i tre grupper som i dag, i redaktionell ordning (position). */
export type CollectionSets = {
  /** Kroonas samlingar och varumärkenas regelsamlingar (data/: COLLECTIONS). */
  collections: Collection[];
  /** Företagens handplockade kollektioner (RETAILER_COLLECTIONS). */
  retailerCollections: Collection[];
  /** Personernas publika samlingar (PEOPLE_COLLECTIONS). */
  peopleCollections: Collection[];
  all: Collection[];
};

export async function fetchCollections(): Promise<CollectionSets> {
  const [rows, people] = await Promise.all([
    supabase.from('collections').select(COLLECTION_SELECT).eq('visibility', 'public').order('position'),
    supabase.from('profiles').select('id, slug').eq('is_public', true),
  ]);
  const personSlug = new Map((must(people) as { id: string; slug: string | null }[]).flatMap((p) => (p.slug ? [[p.id, p.slug] as const] : [])));
  const all = (must(rows) as unknown as CollectionRow[]).map((r) => toCollection(r, personSlug));
  const collections = all.filter((c) => c.curator.kind === 'kroona' || (c.curator.kind === 'retailer' && c.filter.type !== 'products'));
  const retailerCollections = all.filter((c) => c.curator.kind === 'retailer' && c.filter.type === 'products');
  const peopleCollections = all.filter((c) => c.curator.kind === 'user');
  return { collections, retailerCollections, peopleCollections, all: [...collections, ...retailerCollections, ...peopleCollections] };
}

export async function fetchAreas(): Promise<Area[]> {
  const rows = must(await supabase.from('areas').select(AREA_SELECT).order('position')) as unknown as AreaRow[];
  return rows.map(toArea);
}

/** Rotkategorierna med kortbild (Hitta, Alla kategorier). */
export type CategoryCard = { id: string; name: string; image: string };

export async function fetchCategoryCards(): Promise<CategoryCard[]> {
  const rows = must(
    await supabase.from('categories').select('slug, name, image_url').is('parent_id', null).order('position'),
  ) as { slug: string; name: string; image_url: string | null }[];
  return rows.map((r) => ({ id: r.slug, name: r.name, image: r.image_url ?? '' }));
}

/** SVG-text för en logotyp (ritas med SvgXml; filens egna färger). */
export async function fetchSvg(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Logotyp ${res.status}`);
  return res.text();
}
