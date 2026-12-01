/// <reference types="node" />
// Kontroll av databasen (brief 86): antal rader mot facit, integritet,
// åtkomstregler (som anon och som påhittad användare) och constraints.
// Skriver ✅ eller ❌ per kontroll och avslutas med felkod om något fallerar.
//
// Kör: npm run db:verify
import { randomBytes } from 'node:crypto';
import { Client } from 'pg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { dbConfig, env } from './lib/env';
import { TEST_DOMAIN } from './lib/fixtures';

/**
 * Facit från inventeringen av data/ (brief 86). Varianter: en per kombination
 * av storlek och färg (75). Erbjudanden: 81 nya (ett per variant och säljare)
 * och 9 begagnade. Certifikat: 4 i registret + FSC ur produktfakta.
 */
const FACIT: Record<string, number> = {
  organizations: 9,
  brands: 9,
  certifications: 5,
  organization_certifications: 2,
  memberships: 2,
  categories: 12,
  styles: 6,
  products: 20,
  product_images: 20,
  product_certifications: 1,
  variants: 75,
  offers: 90,
  areas: 6,
  area_categories: 11,
  area_styles: 4,
  profiles: 7,
  collections: 21,
  collection_items: 61,
};
const STORAGE_OBJECTS = 31; // 20 produktbilder + 5 organisationslogotyper + 6 samlingslogotyper

/** Avvisat av behörighet (saknad grant eller RLS), inte av något annat fel. */
const denied = (error: { code?: string } | null) => error?.code === '42501';

let failures = 0;
function report(ok: boolean, label: string, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` (${detail})` : ''}`);
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

async function createTestUser(admin: SupabaseClient, tag: string) {
  const email = `verify-${tag}-${randomBytes(4).toString('hex')}@${TEST_DOMAIN}`;
  const password = randomBytes(18).toString('base64url');
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`Kunde inte skapa testanvändare: ${error?.message}`);
  return { id: data.user.id, email, password };
}

async function main() {
  const pg = new Client(dbConfig);
  await pg.connect();
  const admin = createClient(env.url, env.secretKey, noSession);
  const anon = createClient(env.url, env.anonKey, noSession);
  const count = async (sql: string) => (await pg.query<{ n: number }>(sql)).rows[0].n;

  // --- Antal rader mot facit ----------------------------------------------
  console.log('Antal rader');
  for (const [table, expected] of Object.entries(FACIT)) {
    const n = await count(`select count(*)::int as n from public.${table}`);
    report(n === expected, table, `${n} av ${expected}`);
  }
  const objects = await count(`select count(*)::int as n from storage.objects where bucket_id = 'catalog'`);
  report(objects === STORAGE_OBJECTS, 'storage: catalog', `${objects} av ${STORAGE_OBJECTS}`);

  // --- Integritet ---------------------------------------------------------
  console.log('\nIntegritet');
  report(
    (await count(`select count(*)::int as n from public.products p where not exists (select 1 from public.variants v where v.product_id = p.id)`)) === 0,
    'varje produkt har minst en variant',
  );
  report(
    (await count(`select count(*)::int as n from public.products p where not exists (select 1 from public.product_images i where i.product_id = p.id)`)) === 0,
    'varje produkt har minst en bild',
  );
  report(
    (await count(`select count(*)::int as n from public.offers where condition_type = 'new' and variant_id is null`)) === 0,
    'varje nytt erbjudande har en variant',
  );
  const activeProducts = await count(`select count(*)::int as n from public.products where status = 'active'`);
  const cards = await count(`select count(*)::int as n from public.product_cards`);
  report(cards === activeProducts, 'product_cards: en rad per aktiv produkt', `${cards} av ${activeProducts}`);
  const withoutRls = (
    await pg.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`)
  ).rows.map((r) => r.tablename);
  report(withoutRls.length === 0, 'RLS påslaget på alla tabeller i public', withoutRls.join(', '));
  report(
    (await count(`select count(*)::int as n from public.categories where parent_id is null and image_url is null`)) === 0,
    'varje rotkategori har en bild',
  );

  // --- Testdata för åtkomstreglerna ---------------------------------------
  const userA = await createTestUser(admin, 'a');
  const userB = await createTestUser(admin, 'b');
  try {
    const { data: product } = await admin.from('products').select('id').limit(1).single();
    const productId = (product as { id: string }).id;
    // Användare B har en privat samling och en sparad produkt (skapas med service role).
    const { data: privateCollection, error: pcError } = await admin
      .from('collections')
      .insert({ name: 'Privat (kontroll)', owner_user_id: userB.id, visibility: 'private' })
      .select('id')
      .single();
    if (pcError) throw new Error(pcError.message);
    const privateId = (privateCollection as { id: string }).id;
    const savedB = await admin.from('saved_products').insert({ user_id: userB.id, product_id: productId });
    if (savedB.error) throw new Error(savedB.error.message);

    // --- Som anon ------------------------------------------------------------
    console.log('\nSom anon');
    const anonProducts = await anon.from('products').select('id', { count: 'exact', head: true });
    report(!anonProducts.error && (anonProducts.count ?? 0) > 0, 'kan läsa produkter', `${anonProducts.count ?? 0}`);
    const anonCards = await anon.from('product_cards').select('id', { count: 'exact', head: true });
    report(!anonCards.error && anonCards.count === activeProducts, 'kan läsa product_cards', `${anonCards.count ?? 0}`);
    const anonPublic = await anon.from('collections').select('id', { count: 'exact', head: true }).eq('visibility', 'public');
    report(!anonPublic.error && (anonPublic.count ?? 0) > 0, 'kan läsa publika samlingar', `${anonPublic.count ?? 0}`);
    const anonInsert = await anon.from('products').insert({ slug: 'kontroll', name: 'x' });
    report(denied(anonInsert.error), 'kan inte skriva i products', anonInsert.error?.code ?? 'accepterades');
    const anonPrivate = await anon.from('collections').select('id').eq('id', privateId);
    report(!anonPrivate.error && anonPrivate.data.length === 0, 'kan inte läsa privata samlingar');
    const anonSaved = await anon.from('saved_products').select('product_id');
    report(!anonSaved.error && anonSaved.data.length === 0, 'kan inte läsa saved_products');

    // --- Som påhittad användare (A) -----------------------------------------
    console.log('\nSom inloggad testanvändare');
    const user = createClient(env.url, env.anonKey, noSession);
    const signIn = await user.auth.signInWithPassword({ email: userA.email, password: userA.password });
    report(!signIn.error, 'kan logga in', signIn.error?.message ?? '');

    const created = await user
      .from('collections')
      .insert({ name: 'Egen (kontroll)', owner_user_id: userA.id })
      .select('id')
      .single();
    report(!created.error, 'kan skapa en egen samling', created.error?.message ?? '');
    if (created.data) {
      const item = await user.from('collection_items').insert({ collection_id: created.data.id, product_id: productId });
      report(!item.error, 'kan lägga en produkt i sin samling', item.error?.message ?? '');
      const removed = await user.from('collections').delete().eq('id', created.data.id).select('id');
      report(!removed.error && removed.data?.length === 1, 'kan ta bort sin samling', removed.error?.message ?? '');
    }
    const foreign = await user.from('collections').insert({ name: 'Annans', owner_user_id: userB.id });
    report(denied(foreign.error), 'kan inte skapa en samling åt någon annan', foreign.error?.code ?? 'accepterades');

    const saved = await user.from('saved_products').insert({ user_id: userA.id, product_id: productId });
    report(!saved.error, 'kan spara en produkt', saved.error?.message ?? '');
    const otherSaved = await user.from('saved_products').select('product_id').eq('user_id', userB.id);
    report(!otherSaved.error && otherSaved.data.length === 0, 'kan inte läsa en annan användares sparade produkter');
    const otherPrivate = await user.from('collections').select('id').eq('id', privateId);
    report(!otherPrivate.error && otherPrivate.data.length === 0, 'kan inte läsa en annan användares privata samling');

    const profile = await user.from('profiles').insert({ id: userA.id, name: 'Kontroll' });
    report(!profile.error, 'kan skapa sin profil', profile.error?.message ?? '');
    const escalate = await user.from('profiles').update({ is_kroona_admin: true }).eq('id', userA.id);
    report(
      !!escalate.error?.message.includes('is_kroona_admin'),
      'kan inte sätta is_kroona_admin på sig själv',
      escalate.error?.message ?? 'accepterades',
    );
    const escalateInsert = await user.from('profiles').upsert({ id: userA.id, name: 'Kontroll', is_kroona_admin: true });
    report(
      !!escalateInsert.error?.message.includes('is_kroona_admin'),
      'kan inte sätta is_kroona_admin via upsert',
      escalateInsert.error?.message ?? 'accepterades',
    );
    const catalogWrite = await user.from('offers').update({ price_minor: 1 }).eq('product_id', productId).select('id');
    report(denied(catalogWrite.error), 'kan inte ändra erbjudanden', catalogWrite.error?.code ?? 'accepterades');
    await user.auth.signOut();

    // --- Constraints (i en transaktion som rullas tillbaka) ------------------
    console.log('\nConstraints');
    await pg.query('begin');
    const rejects = async (label: string, sql: string, params: unknown[] = []) => {
      await pg.query('savepoint s');
      try {
        await pg.query(sql, params);
        report(false, label, 'accepterades');
      } catch {
        report(true, label);
      }
      await pg.query('rollback to savepoint s');
    };
    await rejects(
      'en önskelista som är publik avvisas',
      `insert into public.collections (name, kind, visibility, owner_is_kroona) values ('x', 'wishlist', 'public', true)`,
    );
    await rejects(
      'ett begagnat erbjudande utan skick avvisas',
      `insert into public.offers (product_id, seller_organization_id, condition_type, price_minor)
       select p.id, o.id, 'used', 100 from public.products p, public.organizations o limit 1`,
    );
    await rejects(
      'en samling med två ägare avvisas',
      `insert into public.collections (name, owner_is_kroona, owner_organization_id)
       select 'x', true, o.id from public.organizations o limit 1`,
    );
    await rejects(
      'ett nytt erbjudande utan variant avvisas',
      `insert into public.offers (product_id, seller_organization_id, condition_type, price_minor)
       select p.id, o.id, 'new', 100 from public.products p, public.organizations o limit 1`,
    );
    await rejects(
      'en variant från en annan produkt avvisas',
      `insert into public.offers (product_id, variant_id, seller_organization_id, condition_type, price_minor)
       select p.id, v.id, o.id, 'new', 100 from public.products p
       join public.variants v on v.product_id <> p.id, public.organizations o limit 1`,
    );
    await rejects(
      'en samlings typ kan inte ändras',
      `update public.collections set kind = 'wishlist', visibility = 'private' where slug = 'k-smarta-hem'`,
    );
    await pg.query('rollback');
  } finally {
    // Testanvändarna tas bort (samlingar, sparat och profil följer med).
    await admin.auth.admin.deleteUser(userA.id);
    await admin.auth.admin.deleteUser(userB.id);
    await pg.end();
  }

  console.log(failures === 0 ? '\nAlla kontroller gick igenom.' : `\n${failures} kontroll(er) fallerade.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
