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
  byCatalogOrder,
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
export type ProductSet = {
  catalog: CatalogProduct[];
  products: Product[];
  offers: Offer[];
  /** Gamla slugs i frågan som leder vidare till en ny (brief 95), gammal → ny. */
  redirects?: Record<string, string>;
  /** Förhandsdata ur ett kort (brief 97): bara namn, bild och pris, inga erbjudanden. */
  partial?: true;
};

/** Dummyprodukternas gamla slugs ("1"–"20"), som arkivet och länkar kan ha kvar. */
const OLD_SLUG = /^\d+$/;

/**
 * Slugs → nya (product_slug_redirects): gamla dummyslugs (brief 95) och
 * sammanslagna produkter (brief 99). `all` = slå upp alla, annars bara
 * slugs som ser gamla ut.
 */
async function slugRedirects(slugs: readonly string[], all = false): Promise<Record<string, string>> {
  const old = all ? [...slugs] : slugs.filter((s) => OLD_SLUG.test(s));
  if (old.length === 0) return {};
  const rows = must(
    await supabase.from('product_slug_redirects').select('old_slug, product:products(slug)').in('old_slug', old),
  ) as unknown as { old_slug: string; product: { slug: string } | null }[];
  return Object.fromEntries(rows.flatMap((r) => (r.product ? [[r.old_slug, r.product.slug]] : [])));
}

/** Urval för produktlistor. Tomt urval = alla aktiva produkter. */
export type ProductQuery = {
  slugs?: string[];
  /** Varumärkets namn (som Product.brand). */
  brand?: string;
  /** Säljarens slug (organisation): produkter den har erbjudanden på. */
  seller?: string;
  /** Kategorins slug på valfri nivå (t.ex. hem-inredning, mobler eller stolar); alla nivåer under följer med. */
  category?: string;
  /** Stilens namn. */
  style?: string;
  /** Områdets slug: dess kategorier (med underkategorier) och stilar. */
  area?: string;
  /** Modellens id (brief 114): produkterna i samma modell, bara de som säljs. */
  model?: string;
};

function toProductSet(rows: ProductRow[]): ProductSet {
  const now = Date.now();
  const catalog = rows.map((r) => toCatalogProduct(r, now)).sort(byCatalogOrder);
  const order = new Map(catalog.map((p, i) => [p.id, i]));
  const sorted = [...rows].sort((a, b) => (order.get(a.slug) ?? 0) - (order.get(b.slug) ?? 0));
  const offers = sorted.flatMap((r) => toOffers(r.slug, r.offers));
  return { catalog, offers, products: catalog.map((p) => toCardProduct(p, offers)) };
}

type CategoryNode = { id: string; slug: string; parent_id: string | null };

async function allCategories(): Promise<CategoryNode[]> {
  return must(await supabase.from('categories').select('id, slug, parent_id')) as CategoryNode[];
}

/** Kategorierna och alla nivåer under dem (trädet har tre nivåer, brief 94). */
function withChildren(rows: CategoryNode[], ids: string[]): string[] {
  const out = new Set(ids);
  let added = true;
  while (added) {
    added = false;
    for (const r of rows) {
      if (r.parent_id && out.has(r.parent_id) && !out.has(r.id)) {
        out.add(r.id);
        added = true;
      }
    }
  }
  return [...out];
}

/** Kategorin och dess barn, via slug. */
async function categoryIds(slug: string): Promise<string[]> {
  const rows = await allCategories();
  const target = rows.find((r) => r.slug === slug);
  return target ? withChildren(rows, [target.id]) : [];
}

/** Områdets urval: kategori-id (med barn) och stil-id; tom lista = inget villkor. */
async function areaSelection(slug: string): Promise<{ categoryIds: string[]; styleIds: string[] } | null> {
  const area = must(
    await supabase.from('areas').select('area_categories(category_id), area_styles(style_id)').eq('slug', slug).maybeSingle(),
  ) as { area_categories: { category_id: string }[]; area_styles: { style_id: string }[] } | null;
  if (!area) return null;
  const direct = area.area_categories.map((c) => c.category_id);
  return {
    categoryIds: direct.length ? withChildren(await allCategories(), direct) : [],
    styleIds: area.area_styles.map((s) => s.style_id),
  };
}

function withoutUnavailable(set: ProductSet): ProductSet {
  const gone = new Set(set.products.filter((p) => p.unavailable).map((p) => p.id));
  if (gone.size === 0) return set;
  return {
    ...set,
    catalog: set.catalog.filter((c) => !gone.has(c.id)),
    products: set.products.filter((p) => !gone.has(p.id)),
  };
}

export async function fetchProducts(query: ProductQuery = {}): Promise<ProductSet> {
  const redirects = query.slugs ? await slugRedirects(query.slugs) : {};
  let slugs = query.slugs?.map((s) => redirects[s] ?? s);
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
  if (query.model) request = request.eq('model_id', query.model).order('slug');
  if (query.category) request = request.in('category_id', await categoryIds(query.category));
  if (query.area) {
    const selection = await areaSelection(query.area);
    if (!selection) return { catalog: [], products: [], offers: [] };
    if (selection.categoryIds.length) request = request.in('category_id', selection.categoryIds);
    if (selection.styleIds.length) request = request.in('style_id', selection.styleIds);
  }
  if (query.style) {
    const style = must(await supabase.from('styles').select('id').eq('name', query.style)) as { id: string }[];
    request = request.in('style_id', style.map((s) => s.id));
  }
  const all = toProductSet(must(await request) as unknown as ProductRow[]);
  // Säljs inte längre (brief 111): bara uppslag via slug (egna listor, Produktdetalj)
  // får produkter utan aktivt erbjudande; urval ur katalogen aldrig.
  const set = query.slugs && !query.seller ? all : withoutUnavailable(all);
  // Slugs som inte hittades kan höra till en sammanslagen produkt (brief 99):
  // den leder vidare till produkten den slogs ihop med.
  const missing = slugs && !query.seller ? slugs.filter((s) => !set.products.some((p) => p.id === s)) : [];
  if (missing.length) {
    const merged = await slugRedirects(missing, true);
    const targets = [...new Set(Object.values(merged))].filter((t) => !set.products.some((p) => p.id === t));
    if (Object.keys(merged).length) {
      const extra = targets.length ? await fetchProducts({ slugs: targets }) : { catalog: [], products: [], offers: [] };
      // Den ursprungliga sluggen (t.ex. "7") leder hela vägen till den sammanslagna produktens mål.
      for (const [from, to] of Object.entries(redirects)) if (merged[to]) redirects[from] = merged[to];
      return {
        catalog: [...set.catalog, ...extra.catalog],
        products: [...set.products, ...extra.products],
        offers: [...set.offers, ...extra.offers],
        redirects: { ...redirects, ...merged },
      };
    }
  }
  return Object.keys(redirects).length ? { ...set, redirects } : set;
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
    // Alla publika profiler, påhittade och riktiga (brief 144a). Hems hyllor
    // visar bara de påhittade (Person.featured).
    await supabase.from('profiles').select(PROFILE_SELECT).eq('is_public', true).order('created_at'),
  ) as ProfileRow[];
  return rows.map(toPerson);
}

/** Samlingarna i tre grupper som i dag, i redaktionell ordning (position). */
export type CollectionSets = {
  /** Kroonas samlingar och varumärkenas regelsamlingar (data/: COLLECTIONS). */
  collections: Collection[];
  /** Företagens handplockade kollektioner (RETAILER_COLLECTIONS). */
  retailerCollections: Collection[];
  /** De påhittade personernas publika samlingar (PEOPLE_COLLECTIONS, Hem). */
  peopleCollections: Collection[];
  /** Alla publika profilers publika samlingar (profilsidan, brief 144a). */
  allPeopleCollections: Collection[];
  all: Collection[];
};

export async function fetchCollections(): Promise<CollectionSets> {
  const [rows, people] = await Promise.all([
    supabase.from('collections').select(COLLECTION_SELECT).eq('visibility', 'public').order('position'),
    supabase.from('profiles').select('id, slug').eq('is_public', true),
  ]);
  // Person.id för varje publik profil: slug för de påhittade, annars
  // användarens id (som toPerson). Användares samlingar visas bara när ägaren
  // har en publik profil; anonyma konton (brief 88) kan göra en samling
  // publik men har aldrig en publik profil.
  const profiles = must(people) as { id: string; slug: string | null }[];
  const personId = new Map(profiles.map((p) => [p.id, p.slug ?? p.id] as const));
  const featured = new Set(profiles.flatMap((p) => (p.slug ? [p.slug] : [])));
  const all = (must(rows) as unknown as CollectionRow[])
    .filter((r) => !r.owner_user_id || personId.has(r.owner_user_id))
    .map((r) => toCollection(r, personId));
  const collections = all.filter((c) => c.curator.kind === 'kroona' || (c.curator.kind === 'retailer' && c.filter.type !== 'products'));
  const retailerCollections = all.filter((c) => c.curator.kind === 'retailer' && c.filter.type === 'products');
  const allPeopleCollections = all.filter((c) => c.curator.kind === 'user');
  // Hem är redaktionellt: bara de påhittade personernas samlingar som förut.
  const peopleCollections = allPeopleCollections.filter((c) => !!c.curator.id && featured.has(c.curator.id));
  return {
    collections,
    retailerCollections,
    peopleCollections,
    allPeopleCollections,
    all: [...collections, ...retailerCollections, ...allPeopleCollections],
  };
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

/** En kategori på valfri nivå (Kategorivyn, brief 94). null = finns inte. */
export async function fetchCategory(slug: string): Promise<{ id: string; name: string } | null> {
  const row = must(await supabase.from('categories').select('slug, name').eq('slug', slug).maybeSingle()) as {
    slug: string;
    name: string;
  } | null;
  return row ? { id: row.slug, name: row.name } : null;
}

/** En underkategori: slug, namn och egen bild (null om kategorin saknar bild). */
export type CategoryChild = { id: string; name: string; image: string | null };

/**
 * Kategorins barn i nästa nivå, i datans ordning (Kategorivyns kortrad, brief 108).
 * Tom lista om kategorin saknar barn eller inte finns.
 */
export async function fetchCategoryChildren(slug: string): Promise<CategoryChild[]> {
  const parent = must(await supabase.from('categories').select('id').eq('slug', slug).maybeSingle()) as { id: string } | null;
  if (!parent) return [];
  const rows = must(
    await supabase.from('categories').select('slug, name, image_url').eq('parent_id', parent.id).order('position'),
  ) as { slug: string; name: string; image_url: string | null }[];
  return rows.map((r) => ({ id: r.slug, name: r.name, image: r.image_url }));
}

/** SVG-text för en logotyp (ritas med SvgXml; filens egna färger). */
export async function fetchSvg(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Logotyp ${res.status}`);
  return res.text();
}
