// Användardata i Supabase (brief 88): sparade produkter, egna samlingar och
// önskelistor samt följningar. Kontexterna (context/*) pratar bara med det här
// lagret, aldrig med Supabase direkt.
//
// Appen använder slugs (produkt '7', samling 'k-smarta-hem', 'uc_…'), databasen
// uuid. Uppslagen cachas per installation (katalogen är liten i 0.5).
// TODO Fas 1: uppslag i frågorna i stället för hela listor.
//
// Följningar har samma nycklar som förut i appen:
//   samlingens slug → ('collection', collections.id)
//   varumärkesorganisationens slug (brand-…) → ('brand', brands.id för varumärket den äger)
//   butik/andrahand (store-…, sh-…) → ('store', organizations.id)
//   områdets slug (area-…) → ('area', areas.id)
//   personens slug (p-…) → ('person', profiles.id)
import { moderationErrorText } from '../moderationErrors';
import { supabase } from '../supabase';
import type { UserCollection, Wish } from '../../types/catalog';

/** Texten i snackbaren när en ändring inte kunde sparas (rullas då tillbaka). */
export const SAVE_FAILED_TEXT = 'Det gick inte att spara. Kontrollera uppkopplingen.';

type FollowTargetType = 'brand' | 'store' | 'collection' | 'area' | 'person';
type Target = { type: FollowTargetType; id: string };

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

// ---------------------------------------------------------------------------
// Fel → snackbar. Kontexterna ligger utanför SnackbarProvider, så felen går via
// den här lilla kanalen till <UserDataErrors /> (components/UserDataErrors.tsx).
// ---------------------------------------------------------------------------

type ErrorListener = (message: string, error: unknown) => void;
const errorListeners = new Set<ErrorListener>();

export function onUserDataError(listener: ErrorListener): () => void {
  errorListeners.add(listener);
  return () => errorListeners.delete(listener);
}

export function reportUserDataError(error: unknown) {
  console.warn('Kunde inte spara användardata', error instanceof Error ? error.message : error);
  // Ordfiltret och riktlinjerna (brief 145) har egna texter.
  const text = moderationErrorText(error) ?? SAVE_FAILED_TEXT;
  errorListeners.forEach((l) => l(text, error));
}

// ---------------------------------------------------------------------------
// Uppslag slug ↔ uuid
// ---------------------------------------------------------------------------

let productIndex: Promise<Map<string, string>> | null = null;

/** Produktens uuid (brief 137: önskemål och delade listor), eller undefined. */
export async function productUuid(slug: string): Promise<string | undefined> {
  return (await productIds()).get(slug);
}

/** Produktens uuid → slug (brief 137: svaren från wishlist_state). */
export async function productSlugsByUuid(): Promise<Map<string, string>> {
  return new Map([...(await productIds())].map(([slug, id]) => [id, slug]));
}

/** Produktens slug → uuid. */
function productIds(): Promise<Map<string, string>> {
  productIndex ??= (async () => {
    const rows = must(await supabase.from('products').select('id, slug')) as { id: string; slug: string }[];
    return new Map(rows.map((r) => [r.slug, r.id]));
  })().catch((e) => {
    productIndex = null;
    throw e;
  });
  return productIndex;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type FollowIndex = { byKey: Map<string, Target>; byTarget: Map<string, string> };
let followIndex: Promise<FollowIndex> | null = null;

const targetKey = (t: Target) => `${t.type}:${t.id}`;

/** Följ-nycklarna i appen ↔ följningens mål i databasen. */
function followTargets(): Promise<FollowIndex> {
  followIndex ??= (async () => {
    const [collections, areas, organizations, brands, people] = await Promise.all([
      supabase.from('collections').select('id, slug').eq('visibility', 'public'),
      supabase.from('areas').select('id, slug'),
      supabase.from('organizations').select('id, slug, profile_type'),
      supabase.from('brands').select('id, slug, owner_organization_id'),
      // Påhittade personer följs med sin slug, riktiga användare med sitt id (brief 144a).
      supabase.from('profiles').select('id, slug'),
    ]);
    const byKey = new Map<string, Target>();
    for (const c of must(collections) as { id: string; slug: string }[]) byKey.set(c.slug, { type: 'collection', id: c.id });
    for (const a of must(areas) as { id: string; slug: string }[]) byKey.set(a.slug, { type: 'area', id: a.id });
    const brandRows = must(brands) as { id: string; slug: string; owner_organization_id: string | null }[];
    const ownedBrand = new Map(brandRows.flatMap((b) => (b.owner_organization_id ? [[b.owner_organization_id, b.id] as const] : [])));
    // Varumärken utan ägare (brief 112) följs med sin slug.
    for (const b of brandRows) if (!b.owner_organization_id) byKey.set(b.slug, { type: 'brand', id: b.id });
    for (const o of must(organizations) as { id: string; slug: string; profile_type: string }[]) {
      if (o.profile_type === 'brand') {
        const brandId = ownedBrand.get(o.id);
        if (brandId) byKey.set(o.slug, { type: 'brand', id: brandId });
      } else {
        byKey.set(o.slug, { type: 'store', id: o.id });
      }
    }
    for (const p of must(people) as { id: string; slug: string | null }[]) byKey.set(p.slug ?? p.id, { type: 'person', id: p.id });
    const byTarget = new Map([...byKey].map(([key, t]) => [targetKey(t), key]));
    return { byKey, byTarget };
  })().catch((e) => {
    followIndex = null;
    throw e;
  });
  return followIndex;
}

// ---------------------------------------------------------------------------
// Sparade produkter
// ---------------------------------------------------------------------------

/** Sparade produkters slugs, i den ordning de sparades (äldst först). */
export async function fetchSaved(userId: string): Promise<string[]> {
  const rows = must(
    await supabase
      .from('saved_products')
      .select('saved_at, product:products(slug)')
      .eq('user_id', userId)
      .order('saved_at'),
  ) as unknown as { product: { slug: string } | null }[];
  return rows.flatMap((r) => (r.product ? [r.product.slug] : []));
}

export async function setSaved(userId: string, slug: string, saved: boolean): Promise<void> {
  const productId = (await productIds()).get(slug);
  if (!productId) return; // Produkten finns inte längre: inget att spara.
  if (saved) {
    must(
      await supabase
        .from('saved_products')
        .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id', ignoreDuplicates: true }),
    );
  } else {
    must(await supabase.from('saved_products').delete().eq('user_id', userId).eq('product_id', productId));
  }
}

// ---------------------------------------------------------------------------
// Egna samlingar och önskelistor
// ---------------------------------------------------------------------------

type OwnCollectionRow = {
  id: string;
  slug: string;
  name: string;
  kind: UserCollection['kind'];
  visibility: UserCollection['visibility'];
  created_at: string;
  hidden_by_kroona_at: string | null;
  items: {
    position: number;
    added_at: string;
    variant_id: string | null;
    quantity: number;
    note: string | null;
    variant: { size: string | null } | null;
    product: { slug: string } | null;
  }[];
};

/** Önskemålen på raderna (brief 137); rader utan önskemål hoppas över. */
export function wishesOf(items: OwnCollectionRow['items']): Record<string, Wish> | undefined {
  const entries = items.flatMap((i) =>
    i.product && (i.variant_id || i.quantity !== 1 || i.note)
      ? [[i.product.slug, { variantId: i.variant_id, size: i.variant?.size ?? null, quantity: i.quantity, note: i.note }] as const]
      : [],
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/** Kolumnerna för en rad med önskemål (brief 137). */
export const ITEM_COLUMNS = 'position, added_at, variant_id, quantity, note, variant:variants(size), product:products(slug)';

/** Användarens egna listor i skapad ordning, med produkterna i sin ordning. */
export async function fetchOwnCollections(userId: string): Promise<UserCollection[]> {
  const rows = must(
    await supabase
      .from('collections')
      .select(`id, slug, name, kind, visibility, created_at, hidden_by_kroona_at, items:collection_items(${ITEM_COLUMNS})`)
      .eq('owner_user_id', userId)
      .order('created_at'),
  ) as unknown as OwnCollectionRow[];
  return rows.map((r) => ({
    id: r.slug,
    kind: r.kind,
    name: r.name,
    visibility: r.kind === 'wishlist' ? 'private' : r.visibility,
    createdAt: r.created_at,
    productIds: [...r.items]
      .sort((a, b) => a.position - b.position || a.added_at.localeCompare(b.added_at))
      .flatMap((i) => (i.product ? [i.product.slug] : [])),
    ...(r.kind === 'wishlist' ? { wishes: wishesOf(r.items) } : null),
    ...(r.hidden_by_kroona_at ? { hiddenByKroona: true } : null),
  }));
}

/** Ny slug för en egen lista (som före brief 88, så att den finns direkt i appen). */
export function newCollectionSlug(): string {
  // Avgränsare `_`, inte `:` (används i boundary-id:n, se ProductCard).
  return `uc_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

async function collectionUuid(userId: string, slug: string): Promise<string | null> {
  const row = must(
    await supabase.from('collections').select('id').eq('slug', slug).eq('owner_user_id', userId).maybeSingle(),
  ) as { id: string } | null;
  return row?.id ?? null;
}

/** Skapar en lista, eller låter en befintlig med samma slug vara (importen kan köras igen). */
export async function createOwnCollection(userId: string, c: UserCollection): Promise<void> {
  must(
    await supabase.from('collections').upsert(
      {
        slug: c.id,
        name: c.name,
        kind: c.kind,
        visibility: c.kind === 'wishlist' ? 'private' : c.visibility,
        owner_user_id: userId,
        created_at: c.createdAt,
      },
      { onConflict: 'slug', ignoreDuplicates: true },
    ),
  );
}

export async function updateOwnCollection(
  userId: string,
  slug: string,
  changes: { name?: string; visibility?: UserCollection['visibility'] },
): Promise<void> {
  must(await supabase.from('collections').update(changes).eq('slug', slug).eq('owner_user_id', userId));
}

export async function deleteOwnCollection(userId: string, slug: string): Promise<void> {
  must(await supabase.from('collections').delete().eq('slug', slug).eq('owner_user_id', userId));
}

/** Sätter listans produkter i den här ordningen (lägger till saknade, flyttar befintliga). */
export async function setCollectionItems(userId: string, slug: string, productSlugs: readonly string[]): Promise<void> {
  const collectionId = await collectionUuid(userId, slug);
  if (!collectionId) throw new Error(`Listan ${slug} finns inte`);
  const ids = await productIds();
  const rows = productSlugs.flatMap((s, position) => {
    const productId = ids.get(s);
    return productId ? [{ collection_id: collectionId, product_id: productId, position }] : [];
  });
  if (rows.length) must(await supabase.from('collection_items').upsert(rows, { onConflict: 'collection_id,product_id' }));
}

export async function addCollectionItem(userId: string, slug: string, productSlug: string, position: number): Promise<void> {
  const [collectionId, ids] = await Promise.all([collectionUuid(userId, slug), productIds()]);
  const productId = ids.get(productSlug);
  if (!collectionId || !productId) throw new Error('Listan eller produkten finns inte');
  must(
    await supabase
      .from('collection_items')
      .upsert({ collection_id: collectionId, product_id: productId, position }, { onConflict: 'collection_id,product_id', ignoreDuplicates: true }),
  );
}

/** Sätter önskemålen på en rad i en egen önskelista (brief 137, §11b). */
export async function setCollectionItemWish(userId: string, slug: string, productSlug: string, wish: Wish): Promise<void> {
  const [collectionId, ids] = await Promise.all([collectionUuid(userId, slug), productIds()]);
  const productId = ids.get(productSlug);
  if (!collectionId || !productId) throw new Error('Listan eller produkten finns inte');
  must(
    await supabase
      .from('collection_items')
      .update({ variant_id: wish.variantId, quantity: wish.quantity, note: wish.note })
      .eq('collection_id', collectionId)
      .eq('product_id', productId),
  );
}

export async function removeCollectionItem(userId: string, slug: string, productSlug: string): Promise<void> {
  const [collectionId, ids] = await Promise.all([collectionUuid(userId, slug), productIds()]);
  const productId = ids.get(productSlug);
  if (!collectionId || !productId) return;
  must(await supabase.from('collection_items').delete().eq('collection_id', collectionId).eq('product_id', productId));
}

// ---------------------------------------------------------------------------
// Följningar
// ---------------------------------------------------------------------------

export type Follows = {
  /** Samlingar, varumärken, butiker och områden (samma nycklar som förut). */
  keys: string[];
  /** Personernas id (Person.id): slug för de påhittade, annars användarens id. */
  people: string[];
};

/** Användarens följningar, i den ordning de lades till. */
export async function fetchFollows(userId: string): Promise<Follows> {
  const [rows, index] = await Promise.all([
    supabase.from('follows').select('target_type, target_id').eq('user_id', userId).order('created_at').order('target_id'),
    followTargets(),
  ]);
  const keys: string[] = [];
  const people: string[] = [];
  for (const r of must(rows) as { target_type: FollowTargetType; target_id: string }[]) {
    // Riktiga användare följs med sitt id (brief 144a); en följning finns bara
    // om man får se profilen, även när indexet byggdes före följningen (144b).
    const key =
      index.byTarget.get(targetKey({ type: r.target_type, id: r.target_id })) ??
      (r.target_type === 'person' ? r.target_id : undefined);
    if (!key) continue; // Målet finns inte längre eller är inte publikt.
    (r.target_type === 'person' ? people : keys).push(key);
  }
  return { keys, people };
}

/** Följer eller slutar följa nycklarna (okända nycklar hoppas över). */
export async function setFollowed(userId: string, keys: readonly string[], followed: boolean): Promise<void> {
  const index = await followTargets();
  const targets = keys.flatMap((k): Target[] => {
    const known = index.byKey.get(k);
    if (known) return [known];
    if (!UUID.test(k)) return [];
    // En riktig användare som blev publik efter att indexet byggdes (brief 144a):
    // id:t är målet, och indexet byggs om så att följningen läses tillbaka.
    followIndex = null;
    return [{ type: 'person', id: k }];
  });
  if (!targets.length) return;
  // Personer via funktionerna (brief 144b): notisen till ägaren, och en privat
  // profil ger en förfrågan i stället för en följning.
  for (const t of targets.filter((x) => x.type === 'person')) {
    const status = must(await supabase.rpc(followed ? 'follow_person' : 'unfollow_person', { p_target: t.id }));
    // Pausat konto (brief 149): samma fel som databasens, så att snackbaren säger det.
    if (status === 'paused') throw new Error('account_paused');
  }
  const others = targets.filter((x) => x.type !== 'person');
  if (!others.length) return;
  if (followed) {
    must(
      await supabase.from('follows').upsert(
        others.map((t) => ({ user_id: userId, target_type: t.type, target_id: t.id })),
        { onConflict: 'user_id,target_type,target_id', ignoreDuplicates: true },
      ),
    );
  } else {
    for (const t of others) {
      must(
        await supabase.from('follows').delete().eq('user_id', userId).eq('target_type', t.type).eq('target_id', t.id),
      );
    }
  }
}
