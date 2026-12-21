/// <reference types="node" />
// Seed (brief 86): läser data/*.ts och skriver till Supabase med secret key
// (service role) från .env.local. data/ är källan; ingen handskriven seed-SQL.
//
// Går att köra flera gånger: allt uppdateras på slug (eller annan naturlig
// nyckel) med upsert, så uuid:n står still mellan körningarna. Kopplings-
// tabeller och samlingsrader byts ut per förälder.
//
// Kör: npm run db:seed
import './lib/node-hooks';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './lib/env';
import { makeThumb } from './lib/thumbs';
import { COMPANY_USERS, MEMBER_ORG, TEST_DOMAIN } from './lib/fixtures';
import { CATALOG } from '../data/products';
import { OFFERS } from '../data/offers';
import { RETAILERS } from '../data/retailers';
import { CERTIFICATIONS } from '../data/certifications';
import { AREAS } from '../data/areas';
import { PEOPLE } from '../data/people';
import { CATEGORIES } from '../data/categories';
import { CATEGORY_TREE, RENAMED_CATEGORIES, categorySlug as treeSlug, type CategoryNode } from '../data/categoryTree';
import { ALL_COLLECTIONS } from '../data/collections';
import { FEED_ORGANIZATIONS, FEED_SOURCES } from '../data/feedSources';
import { seedCategoryMappings } from './lib/seed-mappings';
import { CATEGORY_TYPE } from '../data/categoryTypes';
import { PRODUCT_SLUGS } from '../data/productSlugs';
import { SEARCH_STOPWORDS, SEARCH_SYNONYMS } from '../data/searchSynonyms';
import { COLLECTION_LOGOS, RETAILER_LOGOS } from '../data/logos';
import type { CatalogProduct, Offer } from '../types/catalog';
import type { FurnitureType } from '../types/product';

const BUCKET = 'catalog';
const DAY = 24 * 60 * 60 * 1000;

const db = createClient(env.url, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

type Row = Record<string, unknown>;
type IdBySlug = Map<string, string>;

function check<T>(label: string, result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return result.data;
}

/** Upsert på en naturlig nyckel och returnerar slug → id. */
async function upsert(table: string, rows: Row[], onConflict = 'slug'): Promise<IdBySlug> {
  if (rows.length === 0) return new Map();
  const data = check(
    `upsert ${table}`,
    await db.from(table).upsert(rows, { onConflict }).select('id, slug'),
  ) as { id: string; slug: string }[];
  return new Map(data.map((r) => [r.slug, r.id]));
}

/** Byter ut kopplingsrader för en uppsättning föräldrar. */
async function replace(table: string, parentColumn: string, parentIds: string[], rows: Row[]) {
  if (parentIds.length > 0) check(`töm ${table}`, await db.from(table).delete().in(parentColumn, parentIds));
  if (rows.length > 0) check(`fyll ${table}`, await db.from(table).insert(rows));
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, 'och')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const CONTENT_TYPE: Record<string, string> = {
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

/** Laddar upp en lokal fil till bucketen (skriver över) och returnerar den publika adressen. */
async function upload(file: string, target: string): Promise<string> {
  const ext = path.extname(file).toLowerCase();
  const key = `${target}${ext}`;
  check(
    `ladda upp ${key}`,
    await db.storage.from(BUCKET).upload(key, readFileSync(file), {
      contentType: CONTENT_TYPE[ext] ?? 'application/octet-stream',
      upsert: true,
    }),
  );
  return db.storage.from(BUCKET).getPublicUrl(key).data.publicUrl;
}

/** Påhittad användare: skapas en gång (slumpat lösenord som inte sparas). */
async function ensureUser(client: SupabaseClient, email: string): Promise<string> {
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    const found = data.users.find((u) => u.email === email);
    if (found) return found.id;
    if (data.users.length < 200) break;
  }
  const { data, error } = await client.auth.admin.createUser({
    email,
    password: randomBytes(24).toString('base64url'),
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser ${email}: ${error?.message}`);
  return data.user.id;
}

const STOCK: Record<NonNullable<Offer['stock']>, string> = { in_stock: 'in_stock', few_left: 'low', out_of_stock: 'out' };
const LETTER_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];

/** Variant per kombination av storlek och färg; standard (null, null) utan någon av dem. */
function variantsOf(p: CatalogProduct): { size: string | null; color: string | null }[] {
  const sizes: (string | null)[] = p.sizes?.length ? p.sizes : [null];
  const colors: (string | null)[] = p.colors?.length ? p.colors : [null];
  return sizes.flatMap((size) => colors.map((color) => ({ size, color })));
}

/** Dummyprodukternas typ → kategori i det nya trädet (brief 94). */
const TYPE_TO_CATEGORY: Record<FurnitureType, string> = {
  stol: 'stolar',
  soffa: 'soffor',
  bord: 'bord',
  förvaring: 'forvaring',
  belysning: 'belysning',
  matta: 'mattor',
  textil: 'textil',
  dekor: 'dekor',
  teknik: 'teknik',
};
/** Dummyprodukternas kategori utan typ → kategori i det nya trädet. */
const CATEGORY_TO_SLUG: Record<CatalogProduct['category'], string> = {
  kläder: 'klader',
  möbler: 'mobler',
  elektronik: 'elektronik',
};

/**
 * Dummyprodukternas bladkategori i trädet (uppföljning brief 100), så att
 * sökningens kategorifilter hittar dem (t.ex. blazern i Kostym & kavaj).
 * Nyckeln är id:t i data/products.ts. Möbler och teknik får sin kategori ur typen.
 */
const DUMMY_LEAF: Record<string, string> = {
  '1': 'trojor-stickat', // Fringe Knit Poncho
  '3': 'sneakers', // Black Studio Sneaker i återvunnen mesh
  '5': 'sneakers', // Red Runner Sneaker
  '6': 'sneakers', // Black Low Sneaker
  '8': 'ryggsackar', // Navy Daypack
  '10': 'solglasogon', // Classic Sunglasses
  '11': 'handvaskor', // Woven Leather Tote
  '12': 'sneakers', // Orange Air Sneaker
  '13': 'kangor-boots', // Suede Ankle Boots
  '15': 'ryggsackar', // Leather Backpack
  '18': 'handvaskor', // Saddle Shoulder Bag
  '19': 'kostym-kavaj', // Double-breasted Blazer i ullblandning
  '14': 'fatoljer', // Bentwood Lounge Chair
  '16': 'fatoljer', // Rattan Lounge Chair
  '20': 'fatoljer', // White Armchair
};

/** Rotkategorin för appens kategori (områden med en kategori, t.ex. Vardagsuniform). */
const CATEGORY_TO_ROOT: Record<CatalogProduct['category'], string> = {
  kläder: 'mode',
  möbler: 'hem-inredning',
  elektronik: 'elektronik',
};

/** category + type → en kategori i trädet (slug): bladet för kläder, typen för möbler och teknik. */
function categorySlug(p: Pick<CatalogProduct, 'category' | 'type' | 'id'>): string {
  if (DUMMY_LEAF[p.id]) return DUMMY_LEAF[p.id];
  if (p.type) return TYPE_TO_CATEGORY[p.type];
  return CATEGORY_TO_SLUG[p.category];
}

async function main() {
  const now = Date.now();

  // --- Bilder och logotyper till Storage ---------------------------------
  const imageUrlByFile = new Map<string, string>();
  // Tumnagel för första bilden (brief 97): korten och mosaikerna visar den.
  const thumbUrlByProduct = new Map<string, string>();
  for (const p of CATALOG) {
    const files = [p.imageUrl, ...(p.images ?? [])];
    for (const [i, file] of files.entries()) {
      imageUrlByFile.set(file, await upload(file, `products/${p.id}/${i + 1}`));
    }
    const key = `products/${p.id}/1-thumb.jpg`;
    check(
      `ladda upp ${key}`,
      await db.storage.from(BUCKET).upload(key, await makeThumb(readFileSync(p.imageUrl as unknown as string)), {
        contentType: 'image/jpeg',
        upsert: true,
        cacheControl: '31536000',
      }),
    );
    thumbUrlByProduct.set(p.id, db.storage.from(BUCKET).getPublicUrl(key).data.publicUrl);
  }
  const orgLogo = new Map<string, string>();
  for (const [slug, file] of Object.entries(RETAILER_LOGOS)) {
    orgLogo.set(slug, await upload(file as unknown as string, `organizations/${slug}`));
  }
  const collectionLogo = new Map<string, string>();
  for (const [slug, file] of Object.entries(COLLECTION_LOGOS)) {
    collectionLogo.set(slug, await upload(file as unknown as string, `collections/${slug}`));
  }
  console.log(`Storage: ${imageUrlByFile.size} produktbilder, ${orgLogo.size + collectionLogo.size} logotyper`);

  // --- Certifikat ---------------------------------------------------------
  // Registret i data/certifications.ts, plus produktcertifikat ur facts.certification.
  const certRows: Row[] = Object.values(CERTIFICATIONS).map((c) => ({
    slug: c.id,
    name: c.name,
    issuer: c.issuer ?? null,
    explanation: c.description,
  }));
  for (const name of new Set(CATALOG.flatMap((p) => (p.facts?.certification ? [p.facts.certification] : [])))) {
    if (!certRows.some((r) => r.slug === slugify(name))) {
      certRows.push({ slug: slugify(name), name, issuer: null, explanation: null });
    }
  }
  const certId = await upsert('certifications', certRows);

  // --- Organisationer, certifikat och varumärken -------------------------
  const orgId = await upsert(
    'organizations',
    RETAILERS.map((r, position) => ({
      slug: r.id,
      position,
      name: r.name,
      profile_type: r.retailerType,
      description: r.description,
      values_text: r.values,
      logo_url: orgLogo.get(r.id) ?? null,
      initial: r.initial,
      is_online: r.presence.online,
      stores: r.presence.stores,
      sustainability_score: r.sustainabilityIndex ?? null,
      sustainability_initiatives: (r.initiatives ?? []).map((i) => ({ title: i.title, description: i.description })),
      status: 'active',
    })),
  );
  await replace(
    'organization_certifications',
    'organization_id',
    [...orgId.values()],
    RETAILERS.flatMap((r) =>
      (r.certifications ?? []).map((c) => ({ organization_id: orgId.get(r.id), certification_id: certId.get(c.id) })),
    ),
  );

  // Ägda varumärken har samma slug som sin organisation; oägda får namnet som slug.
  const brandRows: Row[] = RETAILERS.filter((r) => r.retailerType === 'brand' && r.brandName).map((r) => ({
    slug: r.id,
    name: r.brandName,
    owner_organization_id: orgId.get(r.id),
    logo_url: orgLogo.get(r.id) ?? null,
    description: r.description,
    status: 'active',
  }));
  for (const name of new Set(CATALOG.map((p) => p.brand))) {
    if (!brandRows.some((b) => b.name === name)) {
      brandRows.push({ slug: slugify(name), name, owner_organization_id: null, logo_url: null, description: null, status: 'active' });
    }
  }
  const brandId = await upsert('brands', brandRows);
  const brandIdByName = new Map(brandRows.map((b) => [b.name as string, brandId.get(b.slug as string)!]));

  // --- Kategorier och stilar ---------------------------------------------
  // Hela trädet ur data/categoryTree.ts (brief 94), nivå för nivå så att
  // föräldern finns. Upsert på slug: befintliga rader med samma slug
  // (klader, mobler, bord …) behåller sitt id och flyttas in i trädet.
  // Rötternas kortbild är en produktbild (redan uppladdad); annars laddas filen upp.
  const categoryImage = async (file: string, slug: string) =>
    imageUrlByFile.get(file) ?? (await upload(file, `categories/${slug}`));
  const rootImage = new Map(CATEGORIES.filter((c) => c.id !== 'begagnat').map((c) => [c.id as string, c.image]));
  const categoryId: IdBySlug = new Map();
  const googleRows: { slug: string; google_id: number }[] = [];
  let level: { node: CategoryNode; parent: string | null; position: number }[] = CATEGORY_TREE.map((node, position) => ({
    node,
    parent: null,
    position,
  }));
  while (level.length) {
    const rows: Row[] = [];
    for (const { node, parent, position } of level) {
      const slug = node.slug ?? treeSlug(node.name);
      const image = parent === null ? rootImage.get(slug) : undefined;
      rows.push({
        slug,
        name: node.name,
        parent_id: parent ? categoryId.get(parent) : null,
        position,
        image_url: image ? await categoryImage(image, slug) : null,
        app_type: CATEGORY_TYPE[slug] ?? null,
      });
      for (const g of node.google ?? []) googleRows.push({ slug, google_id: g });
    }
    for (const [slug, id] of await upsert('categories', rows)) categoryId.set(slug, id);
    level = level.flatMap(({ node }) =>
      (node.children ?? []).map((child, position) => ({ node: child, parent: node.slug ?? treeSlug(node.name), position })),
    );
  }
  await replace(
    'category_google_ids',
    'category_id',
    [...categoryId.values()],
    googleRows.map((g) => ({ category_id: categoryId.get(g.slug), google_id: g.google_id })),
  );

  const styleNames = [...new Set(CATALOG.map((p) => p.style))];
  const styleId = await upsert(
    'styles',
    styleNames.map((s, i) => ({ slug: s, name: s, position: i })),
  );

  // --- Produkter, bilder, certifikat och varianter -----------------------
  // first_seen_at sätts bara när produkten skapas, aldrig när en befintlig
  // uppdateras (då skulle "Nyhet" flytta sig vid varje körning). Befintliga
  // upsertas därför utan kolumnen, så att databasens värde står kvar.
  //
  // Läsbara slugs (brief 95): data/ har id 1–20, databasen har slugen ur
  // data/productSlugs.ts. En produkt som fortfarande har det gamla id:t som
  // slug byter namn här, och det gamla id:t leder vidare (product_slug_redirects).
  const slugOf = (id: string) => PRODUCT_SLUGS[id] ?? id;
  for (const p of CATALOG) {
    if (slugOf(p.id) !== p.id) {
      check('byt till läsbar slug', await db.from('products').update({ slug: slugOf(p.id) }).eq('slug', p.id));
    }
  }
  const existingSlugs = new Set(
    (
      check(
        'läs befintliga produkter',
        await db.from('products').select('slug').in('slug', CATALOG.map((p) => slugOf(p.id))),
      ) as { slug: string }[]
    ).map((r) => r.slug),
  );
  const productRow = (p: CatalogProduct): Row => ({
    slug: slugOf(p.id),
    name: p.name,
    brand_id: brandIdByName.get(p.brand),
    category_id: categoryId.get(categorySlug(p)),
    style_id: styleId.get(p.style) ?? null,
    gender: p.gender ?? null,
    age_group: p.ageGroup ?? null,
    description: null,
    material: p.facts?.material ?? null,
    country_of_origin: p.facts?.madeIn ?? null,
    sustainability_score: p.sustainabilityScore ?? null,
    sustainability_source: p.sustainabilityScore !== undefined ? 'self_reported' : null,
    rating: p.rating ?? null,
    review_count: p.reviewCount ?? null,
    is_featured: !!p.featured,
    status: 'active',
    merged_into_id: null,
  });
  const productIdBySlug = new Map([
    ...(await upsert(
      'products',
      CATALOG.filter((p) => !existingSlugs.has(slugOf(p.id))).map((p) => ({
        ...productRow(p),
        // Nyhet räknas fram: isNewArrival → först sedd nu, övriga för 60 dagar sedan.
        first_seen_at: new Date(p.isNewArrival ? now : now - 60 * DAY).toISOString(),
      })),
    )),
    ...(await upsert('products', CATALOG.filter((p) => existingSlugs.has(slugOf(p.id))).map(productRow))),
  ]);
  /** data-id (1–20) → produktens id i databasen. */
  const productId = new Map(CATALOG.map((p) => [p.id, productIdBySlug.get(slugOf(p.id))!]));
  check(
    'upsert product_slug_redirects',
    await db.from('product_slug_redirects').upsert(
      CATALOG.filter((p) => slugOf(p.id) !== p.id).map((p) => ({ old_slug: p.id, product_id: productId.get(p.id) })),
      { onConflict: 'old_slug' },
    ),
  );

  check(
    'upsert product_images',
    await db.from('product_images').upsert(
      CATALOG.flatMap((p) =>
        [p.imageUrl, ...(p.images ?? [])].map((file, i) => ({
          product_id: productId.get(p.id),
          url: imageUrlByFile.get(file),
          thumb_url: i === 0 ? (thumbUrlByProduct.get(p.id) ?? null) : null,
          position: i,
          aspect_ratio: i === 0 ? (p.aspectRatio ?? null) : null,
        })),
      ),
      { onConflict: 'product_id,position' },
    ),
  );

  await replace(
    'product_certifications',
    'product_id',
    [...productId.values()],
    CATALOG.flatMap((p) =>
      p.facts?.certification
        ? [{ product_id: productId.get(p.id), certification_id: certId.get(slugify(p.facts.certification)) }]
        : [],
    ),
  );

  const variantRows = check(
    'upsert variants',
    await db
      .from('variants')
      .upsert(
        CATALOG.flatMap((p) =>
          variantsOf(p).map((v) => ({
            product_id: productId.get(p.id),
            size: v.size,
            size_system: v.size === null ? null : LETTER_SIZES.includes(v.size) ? 'letter' : 'EU',
            color: v.color,
          })),
        ),
        { onConflict: 'product_id,size,color' },
      )
      .select('id, product_id, size, color'),
  ) as { id: string; product_id: string; size: string | null; color: string | null }[];

  // --- Erbjudanden --------------------------------------------------------
  // Nya: ett per variant och säljare, samma pris och lager som i dag.
  // Begagnade: utan variant, som tidigare.
  const offerRows: Row[] = OFFERS.flatMap((o): Row[] => {
    const product = CATALOG.find((p) => p.id === o.productId);
    if (!product) throw new Error(`Erbjudande ${o.id} pekar på okänd produkt`);
    const base = {
      product_id: productId.get(o.productId),
      seller_organization_id: orgId.get(o.retailerId),
      condition_type: o.condition,
      condition_grade: o.condition === 'used' ? o.conditionGrade : null,
      condition_text: o.conditionNote ?? null,
      price_mode: o.pricing ?? 'fixed',
      price_minor: Math.round(o.price * 100),
      original_price_minor: o.originalPrice !== undefined ? Math.round(o.originalPrice * 100) : null,
      currency: 'SEK',
      stock: o.stock ? STOCK[o.stock] : null,
      shipping: o.shipping,
      url: o.url,
      last_seen_at: new Date(now).toISOString(),
      status: 'active',
    };
    if (o.condition === 'used') return [{ ...base, variant_id: null, seller_item_id: o.id }];
    return variantRows
      .filter((v) => v.product_id === base.product_id)
      .map((v) => ({ ...base, variant_id: v.id, seller_item_id: `${o.id}:${v.size ?? '-'}:${v.color ?? '-'}` }));
  });
  check(
    'upsert offers',
    await db.from('offers').upsert(offerRows, { onConflict: 'seller_organization_id,seller_item_id' }),
  );

  // --- Områden -------------------------------------------------------------
  const areaId = await upsert(
    'areas',
    AREAS.map((a, i) => ({ slug: a.id, name: a.name, description: a.description, image_url: null, position: i })),
  );
  // AreaFilter → kopplingar: typer är löv (de räcker även när kategori anges),
  // annars kategorins rot. Stilar för sig.
  await replace(
    'area_categories',
    'area_id',
    [...areaId.values()],
    AREAS.flatMap((a) => {
      // Typen stol omfattar både Stolar och Fåtöljer (uppföljning brief 100).
      const slugs = a.filter.types?.length
        ? a.filter.types.flatMap((t) => (t === 'stol' ? ['stolar', 'fatoljer'] : [TYPE_TO_CATEGORY[t]]))
        : a.filter.category
          ? // Roten (Mode), så att skor och väskor i sina blad är med (uppföljning brief 100).
            [CATEGORY_TO_ROOT[a.filter.category]]
          : [];
      return slugs.map((s) => ({ area_id: areaId.get(a.id), category_id: categoryId.get(s) }));
    }),
  );
  await replace(
    'area_styles',
    'area_id',
    [...areaId.values()],
    AREAS.flatMap((a) => (a.filter.styles ?? []).map((s) => ({ area_id: areaId.get(a.id), style_id: styleId.get(s) }))),
  );

  // --- Påhittade användare -------------------------------------------------
  const personUserId = new Map<string, string>();
  for (const person of PEOPLE) {
    personUserId.set(person.id, await ensureUser(db, `${person.id}@${TEST_DOMAIN}`));
  }
  const companyUserId = new Map<string, string>();
  for (const u of COMPANY_USERS) {
    companyUserId.set(u.slug, await ensureUser(db, `${u.slug}@${TEST_DOMAIN}`));
  }
  check(
    'upsert profiles',
    await db.from('profiles').upsert(
      [
        ...PEOPLE.map((p) => ({
          id: personUserId.get(p.id),
          slug: p.id,
          name: p.name,
          handle: p.handle,
          bio: p.bio,
          initial: p.initial,
          // Brief 143: omslagsbilden är en av produktbilderna som redan laddats upp.
          cover_url: p.coverUrl ? (imageUrlByFile.get(p.coverUrl) ?? null) : null,
          social: Object.fromEntries((p.social ?? []).map((s) => [s.service, s.username])),
          is_public: true,
        })),
        // Samma nycklar som personerna: en upsert med flera rader fyller saknade kolumner med null,
        // och social är not null (brief 143).
        ...COMPANY_USERS.map((u) => ({ id: companyUserId.get(u.slug), name: u.name, is_public: false, cover_url: null, social: {} })),
      ],
      { onConflict: 'id' },
    ),
  );
  check(
    'upsert memberships',
    await db.from('memberships').upsert(
      COMPANY_USERS.map((u) => ({ user_id: companyUserId.get(u.slug), organization_id: orgId.get(MEMBER_ORG), role: u.role })),
      { onConflict: 'user_id,organization_id' },
    ),
  );

  // --- Samlingar (Kroonas, företagens och personernas) ---------------------
  // Användarens egna samlingar, sparat och följningar seedas inte (ligger lokalt till steg C).
  const collectionId = await upsert(
    'collections',
    ALL_COLLECTIONS.map((c, position) => ({
      slug: c.id,
      position,
      name: c.name,
      description: null,
      cover_url: imageUrlByFile.get(c.imageUrl) ?? null,
      logo_url: collectionLogo.get(c.id) ?? null,
      tag: c.tag,
      kind: 'collection',
      owner_user_id: c.curator.kind === 'user' ? personUserId.get(c.curator.id!) : null,
      owner_organization_id: c.curator.kind === 'retailer' ? orgId.get(c.curator.id!) : null,
      owner_is_kroona: c.curator.kind === 'kroona',
      visibility: 'public',
      default_followed: c.defaultFollowed ?? false,
      selection_mode: c.filter.type === 'products' ? 'handpicked' : 'rule',
      rule_brand_id: c.filter.type === 'brand' ? brandIdByName.get(c.filter.value) : null,
      rule_style_id: c.filter.type === 'style' ? styleId.get(c.filter.value) : null,
    })),
  );
  await replace(
    'collection_items',
    'collection_id',
    [...collectionId.values()],
    ALL_COLLECTIONS.flatMap((c) =>
      c.filter.type === 'products'
        ? c.filter.ids
            .filter((id) => productId.has(id))
            .map((id, position) => ({ collection_id: collectionId.get(c.id), product_id: productId.get(id), position }))
        : [],
    ),
  );

  // --- Säljare med produktfil, källor och kategorimappning (brief 94) -------
  const feedOrgId = await upsert(
    'organizations',
    FEED_ORGANIZATIONS.map((o, i) => ({
      slug: o.slug,
      position: RETAILERS.length + i,
      name: o.name,
      profile_type: o.profileType,
      commercial_mode: o.commercialMode,
      description: o.description,
      initial: o.initial,
      status: o.hidden ? 'hidden' : 'active',
    })),
  );
  const sourceId = await upsert(
    'sources',
    FEED_SOURCES.map((src) => ({
      slug: src.slug,
      organization_id: feedOrgId.get(src.organization),
      type: src.type,
      format: src.format,
      url_secret: src.urlSecret ?? null,
      storage_path: src.storagePath ?? null,
      network: src.network ?? null,
      program_id: src.programId ?? null,
      selection: src.selection ?? null,
      is_active: true,
    })),
  );
  // Kategorimappningen (brief 102): databasen är master. Filernas regler är
  // startvärden och skrivs bara för en källa som saknar mappningar helt.
  const seededMappings = await seedCategoryMappings(db, sourceId);
  console.log(`  kategorimappning: ${seededMappings.length ? `startvärden för ${seededMappings.join(', ')}` : 'oförändrad (databasen är master)'}`);

  // Ägda varumärken för organisationer med fil (brief 101): ägarens fil har rang 2.
  // Dolda som organisationen.
  for (const o of FEED_ORGANIZATIONS.filter((x) => x.ownsBrand)) {
    check(
      `varumärket ${o.ownsBrand!.slug}`,
      await db.from('brands').upsert(
        {
          slug: o.ownsBrand!.slug,
          name: o.ownsBrand!.name,
          owner_organization_id: feedOrgId.get(o.slug),
          status: o.hidden ? 'hidden' : 'active',
        },
        { onConflict: 'slug' },
      ),
    );
  }

  // Testbutikens eget varumärke skapas av inläsningen; det döljs som butiken (brief 95).
  check(
    'dölj Testbutikens varumärken',
    await db.from('brands').update({ status: 'hidden' }).in('slug', FEED_ORGANIZATIONS.flatMap((o) => o.hiddenBrands ?? [])),
  );

  // --- Sökningens synonymer och stoppord (brief 95) --------------------------
  check('töm search_synonyms', await db.from('search_synonyms').delete().neq('word', ''));
  check(
    'search_synonyms',
    await db.from('search_synonyms').insert(
      Object.entries(SEARCH_SYNONYMS).flatMap(([word, alts]) => [...new Set(alts)].map((alt) => ({ word, alt }))),
    ),
  );
  check('töm search_stopwords', await db.from('search_stopwords').delete().neq('word', ''));
  check('search_stopwords', await db.from('search_stopwords').insert([...SEARCH_STOPWORDS].map((word) => ({ word }))));

  // --- Gamla kategorier (före brief 94) ------------------------------------
  // Produkter och områden pekar nu på de nya (stol → stolar, soffa → soffor,
  // förvaring → forvaring, matta → mattor); de gamla tas bort.
  check(
    'ta bort gamla kategorier',
    await db.from('categories').delete().in('slug', Object.keys(RENAMED_CATEGORIES)),
  );

  // Fältkällor (brief 101): seedens värden är rang 5. Lås och högre källor
  // gäller igen efter omräkningen, så att ett lås överlever en ny seed.
  check('recompute_product_fields', await db.rpc('recompute_product_fields', { p_products: [...productId.values()] }));

  // Listmotorns förberäkning (brief 95).
  check('refresh_product_list', await db.rpc('refresh_product_list'));

  await seedSharedWishlist(personUserId);

  console.log(
    `Klart: ${orgId.size} organisationer, ${brandId.size} varumärken, ${productId.size} produkter, ` +
      `${variantRows.length} varianter, ${offerRows.length} erbjudanden, ${collectionId.size} samlingar, ` +
      `${personUserId.size + companyUserId.size} påhittade användare, ${sourceId.size} källor`,
  );
}

/**
 * Delad önskelista (brief 136): Maja äger, Oskar och Sara är mottagare. En rad
 * reserverad av Oskar, en med antal 3 där Sara reserverat en, en med vald
 * storlek och en produkt som inte säljs längre (finns ingen sådan hoppas raden
 * över). Kräver migrationen shared_wishlists; innan den är körd hoppas listan över.
 */
async function seedSharedWishlist(personUserId: Map<string, string>) {
  // Bara en saknad tabell (migrationen inte körd) hoppas över; andra fel avbryter.
  const probe = await db.from('wishlist_links').select('id').limit(0);
  if (probe.error?.code === 'PGRST205' || probe.error?.code === '42P01') {
    console.log('⚠️  delad önskelista: inte seedad (kör migrationen 20261218100000_shared_wishlists)');
    return;
  }
  check('läs wishlist_links', probe);
  const owner = personUserId.get('p-maja')!;
  const [oskar, sara] = [personUserId.get('p-oskar')!, personUserId.get('p-sara')!];
  const bySlug = async (slug: string) =>
    (check(`produkt ${slug}`, await db.from('products').select('id').eq('slug', slug).single()) as { id: string }).id;
  const sized = await bySlug('filippa-k-fringe-knit-poncho');
  const reserved = await bySlug('j-lindeberg-black-low-sneaker');
  const several = await bySlug('lindex-double-breasted-blazer-i-ullblandning');
  const size = check(
    'storlek',
    await db.from('variants').select('id').eq('product_id', sized).order('size').limit(1).single(),
  ) as { id: string };
  // Säljs inte längre (brief 111): aktiv produkt utan aktivt erbjudande.
  const active = check('aktiva erbjudanden', await db.from('offers').select('product_id').eq('status', 'active'));
  const selling = new Set((active ?? []).map((o) => o.product_id as string));
  const candidates = check('aktiva produkter', await db.from('products').select('id, slug').eq('status', 'active').order('slug'));
  const gone = (candidates ?? []).find((p) => !selling.has(p.id as string))?.id as string | undefined;

  const list = check(
    'upsert delad önskelista',
    await db
      .from('collections')
      .upsert(
        { slug: 'o-maja-onskelista', name: 'Önskelista till födelsedagen', kind: 'wishlist', visibility: 'private', owner_user_id: owner },
        { onConflict: 'slug' },
      )
      .select('id')
      .single(),
  ) as { id: string };
  // Tömmer listan (reservationerna går med via cascade), mottagarna och länken.
  check('töm önskelistans rader', await db.from('collection_items').delete().eq('collection_id', list.id));
  check('töm mottagare', await db.from('wishlist_members').delete().eq('collection_id', list.id));
  check('töm länkar', await db.from('wishlist_links').delete().eq('collection_id', list.id));
  check(
    'önskelistans rader',
    await db.from('collection_items').insert(
      [
        { product_id: reserved, quantity: 1, note: 'Storlek 42, svart' },
        { product_id: several, quantity: 3, note: null },
        { product_id: sized, quantity: 1, variant_id: size.id, note: null },
        ...(gone ? [{ product_id: gone, quantity: 1, note: null }] : []),
      ].map((row, position) => ({ collection_id: list.id, position, ...row })),
    ),
  );
  if (!gone) console.log('⚠️  delad önskelista: ingen produkt som inte säljs längre hittades');
  const link = check('länk', await db.from('wishlist_links').insert({ collection_id: list.id }).select('id').single()) as { id: string };
  check(
    'mottagare',
    await db.from('wishlist_members').insert([oskar, sara].map((user_id) => ({ collection_id: list.id, user_id, link_id: link.id }))),
  );
  check(
    'reservationer',
    await db.from('wishlist_reservations').insert([
      { collection_id: list.id, product_id: reserved, user_id: oskar, quantity: 1 },
      { collection_id: list.id, product_id: several, user_id: sara, quantity: 1 },
    ]),
  );
}

// Ett steg som misslyckas (check kastar) avbryter seeden: felet skrivs ut med
// stegets namn och processen avslutas med kod 1. Inget efter steget körs.
main().catch((e) => {
  console.error(`\n❌ db:seed avbröts. ${e instanceof Error ? e.message : String(e)}`);
  console.error('   Inget efter det steget har körts. Rätta felet och kör db:seed igen (seeden går att köra om).');
  process.exit(1);
});
