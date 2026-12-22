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
import { checkListEngine } from './verify-list';
import { checkHomeAndFeed } from './verify-home';
import { checkThumbnails } from './verify-images';
import { checkMatchQueue } from './verify-match';
import { checkFieldSources } from './verify-fields';
import { checkSizeFacets, checkSizes } from './verify-sizes';
import { checkUnavailable } from './verify-unavailable';
import { checkBrandPages } from './verify-brands';
import { checkFollowing } from './verify-following';
import { checkStock } from './verify-stock';
import { checkColorSiblings } from './verify-colors';
import { checkShipping } from './verify-shipping';
import { checkOfferCard } from './verify-offer-card';
import { checkFromPrice } from './verify-from-price';
import { checkLogos } from './verify-logos';
import { checkAvatar } from './verify-avatar';
import { checkDisplayNameRules } from './verify-display-name';
import { checkProfileTopRules } from './verify-profile-top';
import { checkSharedWishlists } from './verify-wishlists';
import { checkGoLimits } from './verify-go-limits';
import { resetTestGuest, testGuest } from './lib/test-guest';

/**
 * Facit från inventeringen av data/ (brief 86). Varianter: en per kombination
 * av storlek och färg (75). Erbjudanden: 81 nya (ett per variant och säljare)
 * och 9 begagnade. Certifikat: 4 i registret + FSC ur produktfakta.
 */
const FACIT: Record<string, number> = {
  organizations: 9,
  // + Testmärket, som Testmärkets organisation äger (brief 101).
  brands: 10,
  certifications: 5,
  organization_certifications: 2,
  memberships: 2,
  // Kategoriträdet (brief 94): Mode och Hem & inredning med nivå 2–3, plus Elektronik › Teknik.
  categories: 55,
  styles: 6,
  products: 20,
  product_images: 20,
  product_certifications: 1,
  variants: 75,
  offers: 90,
  areas: 6,
  area_categories: 13,
  area_styles: 4,
  profiles: 7,
  collections: 21,
  collection_items: 61,
};
/**
 * Sedan brief 88 skapar appen ett anonymt konto (profil) per installation, och
 * sedan brief 89 kan det bli ett riktigt konto. Facit gäller bara seedens
 * rader: konton på seedens e-postdomän (påhittade personer och
 * portalmedlemmar) och samlingar som inte ägs av appens användare.
 */
const SEED_USER = `(select id from auth.users where email like '%@${TEST_DOMAIN}' and email not like 'verify-%')`;
/** Seedens produkter: de som inte kommer från en inläst källa (brief 94). */
const SEED_PRODUCT = `(select id from public.products p where not exists (select 1 from public.product_sources s where s.product_id = p.id))`;
const SEEDED_ONLY: Record<string, string> = {
  // Inlästa organisationer (Homeroom, Testbutiken), varumärken och produkter räknas inte (brief 94).
  organizations: ` where id not in (select organization_id from public.sources)`,
  brands: ` where owner_organization_id is not null or id in (select brand_id from public.products where id in ${SEED_PRODUCT})`,
  products: ` where id in ${SEED_PRODUCT}`,
  product_images: ` where source_url is null`,
  variants: ` where product_id in ${SEED_PRODUCT}`,
  offers: ` where source_id is null`,
  profiles: ` where id in ${SEED_USER}`,
  // Seedens delade önskelista (brief 136) kontrolleras i verify-wishlists, inte här.
  collections: ` where kind = 'collection' and (owner_user_id is null or owner_user_id in ${SEED_USER})`,
  collection_items: ` where collection_id in (select id from public.collections where kind = 'collection' and (owner_user_id is null or owner_user_id in ${SEED_USER}))`,
};
/** Förvalt följda samlingar (brief 88): Kroonas samlingar och varumärkenas regelsamlingar. */
const DEFAULT_FOLLOWED = 9;
const STORAGE_OBJECTS = 51; // 20 produktbilder + 20 tumnaglar (brief 97) + 5 organisationslogotyper + 6 samlingslogotyper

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

/** Ett anonymt testkonto med egen klient. */
async function newGuest() {
  const client = createClient(env.url, env.anonKey, noSession);
  const { data, error } = await client.auth.signInAnonymously();
  if (error || !data.user || !data.session) throw new Error(`Anonymt konto: ${error?.message}`);
  return { client, id: data.user.id, token: data.session.access_token };
}

async function checkPermanentAccounts(admin: SupabaseClient, productId: string) {
  const ids: string[] = [];
  try {
    // Gäst: inget publikt, varken samling eller profil.
    const guest = await newGuest();
    ids.push(guest.id);
    const publicInsert = await guest.client.from('collections').insert({ name: 'Publik (kontroll)', owner_user_id: guest.id, visibility: 'public' });
    report(denied(publicInsert.error), 'en gäst kan inte skapa en publik samling', publicInsert.error?.code ?? 'accepterades');
    // En lista som gästen skapade före brief 91 (skapas med service role).
    const own = await admin.from('collections').insert({ name: 'Privat (kontroll)', owner_user_id: guest.id }).select('id').single();
    const publicUpdate = await guest.client.from('collections').update({ visibility: 'public' }).eq('id', own.data?.id ?? '');
    report(denied(publicUpdate.error), 'en gäst kan inte göra sin samling publik', publicUpdate.error?.code ?? 'accepterades');
    const publicProfile = await guest.client.from('profiles').update({ is_public: true }).eq('id', guest.id);
    report(denied(publicProfile.error), 'en gäst kan inte göra sin profil publik', publicProfile.error?.code ?? 'accepterades');

    // Gästen blir riktig (e-posten bekräftad): samma id, namn och handle från e-posten.
    const email = `verify-upgrade-${randomBytes(3).toString('hex')}@${TEST_DOMAIN}`;
    const upgraded = await admin.auth.admin.updateUserById(guest.id, { email, email_confirm: true });
    report(!upgraded.error && upgraded.data.user?.is_anonymous === false, 'en gäst blir ett riktigt konto med samma id', upgraded.error?.message ?? '');
    const profile = (await admin.from('profiles').select('name, handle').eq('id', guest.id).single()).data as { name: string; handle: string | null } | null;
    report(
      profile?.name === email.split('@')[0] && /^verifyupgrade[a-f0-9]{6}$/.test(profile.handle ?? ''),
      'namn och handle sätts från e-posten',
      JSON.stringify(profile),
    );
    await admin.auth.admin.updateUserById(guest.id, { user_metadata: { full_name: 'Åsa Öberg' } });
    const named = (await admin.from('profiles').select('name, handle').eq('id', guest.id).single()).data as { name: string; handle: string } | null;
    report(named?.name === 'Åsa Öberg' && /^asaoberg\d*$/.test(named.handle), 'Apples namn ersätter namnet från e-posten', JSON.stringify(named));

    // Ett konto som bara har en relay-adress från Apple får inget namn eller handle därifrån.
    const relayGuest = await newGuest();
    ids.push(relayGuest.id);
    await admin.auth.admin.updateUserById(relayGuest.id, { email: `verify${randomBytes(3).toString('hex')}@privaterelay.appleid.com`, email_confirm: true });
    const relay = (await admin.from('profiles').select('name, handle').eq('id', relayGuest.id).single()).data as { name: string; handle: string } | null;
    // Reservnamnet är "anvandare" sedan brief 144a ("kroona" är reserverat), "kroona" före migrationen.
    const fallback = (await count(`select count(*)::int as n from pg_proc where proname = 'handle_reserved'`)) ? /^anvandare\d*$/ : /^kroona\d*$/;
    report(relay?.name === '' && fallback.test(relay.handle), 'inget namn eller handle från en relay-adress', JSON.stringify(relay));

    // Ihopslagning: en ny gäst med sparat, följning och en lista med samma namn
    // som en av målkontots slås ihop med det riktiga kontot ovan.
    const target = guest;
    await admin.from('collections').insert({ name: 'Bastu', owner_user_id: target.id });
    await admin.from('saved_products').insert({ user_id: target.id, product_id: productId });
    const signedIn = createClient(env.url, env.anonKey, noSession);
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    const otp = (link.data.properties as { email_otp?: string } | null)?.email_otp ?? '';
    const session = await signedIn.auth.verifyOtp({ email, token: otp, type: 'email' });
    report(!session.error && session.data.user?.id === target.id, 'kan logga in på det riktiga kontot med kod', session.error?.message ?? '');

    const second = await newGuest();
    ids.push(second.id);
    const { data: products } = await admin.from('products').select('id').limit(2);
    const [p1, p2] = (products as { id: string }[]).map((p) => p.id);
    await second.client.from('saved_products').insert([{ user_id: second.id, product_id: productId }, { user_id: second.id, product_id: p2 === productId ? p1 : p2 }]);
    // Gästens lista från före brief 91 (skapas med service role).
    const bastu = await admin.from('collections').insert({ name: 'Bastu', owner_user_id: second.id }).select('id').single();
    await second.client.from('collection_items').insert({ collection_id: bastu.data!.id, product_id: productId });
    const area = (await admin.from('areas').select('id').limit(1).single()).data as { id: string };
    await second.client.from('follows').insert({ user_id: second.id, target_type: 'area', target_id: area.id });

    const callMerge = (bearer: string, guestToken: string) =>
      fetch(`${env.url}/functions/v1/merge-guest`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearer}`, apikey: env.anonKey, 'content-type': 'application/json' },
        body: JSON.stringify({ guest_access_token: guestToken }),
      });
    const swapped = await callMerge(second.token, session.data.session!.access_token);
    report(swapped.status === 400, 'merge-guest avvisar ombytta roller (riktigt konto som gäst)', `${swapped.status}`);
    const forged = await callMerge(session.data.session!.access_token, 'inte-en-token');
    report(forged.status === 401, 'merge-guest avvisar en ogiltig gäst-token', `${forged.status}`);
    const merged = await callMerge(session.data.session!.access_token, second.token);
    report(merged.status === 200, 'merge-guest slår ihop gästen', `${merged.status}`);

    const saved = await count(`select count(*)::int as n from public.saved_products where user_id = '${target.id}'`);
    report(saved === 2, 'sparat läggs ihop utan dubbletter', `${saved} av 2`);
    const lists = (await pg().query<{ name: string; items: number }>(
      `select c.name, (select count(*)::int from public.collection_items i where i.collection_id = c.id) as items
       from public.collections c where owner_user_id = $1 and name like 'Bastu%' order by created_at`,
      [target.id],
    )).rows;
    report(
      lists.map((l) => `${l.name}:${l.items}`).join(',') === 'Bastu:0,Bastu 2:1',
      'gästens lista flyttas med innehåll, namnkrock får " 2"',
      lists.map((l) => `${l.name}:${l.items}`).join(','),
    );
    const followsArea = await count(`select count(*)::int as n from public.follows where user_id = '${target.id}' and target_type = 'area'`);
    report(followsArea === 1, 'följningar läggs ihop');
    const guestLeft = await count(`select count(*)::int as n from auth.users where id = '${second.id}'`);
    report(guestLeft === 0, 'gästkontot tas bort');
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

/**
 * Ett riktigt testkonto (e-post på testdomänen) inloggat med kod. Skapas med
 * service role, utan anonym inloggning (brief 98: Supabase tillåter 30 i timmen).
 */
async function newPermanent(admin: SupabaseClient, tag: string) {
  const email = `verify-${tag}-${randomBytes(3).toString('hex')}@${TEST_DOMAIN}`;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`Kunde inte skapa testkonto: ${created.error?.message}`);
  const client = createClient(env.url, env.anonKey, noSession);
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const signed = await client.auth.verifyOtp({ email, token: (link.data.properties as { email_otp?: string }).email_otp ?? '', type: 'email' });
  return { client, id: created.data.user.id, token: signed.data.session?.access_token ?? '' };
}

async function checkGuestLimitsAndProfiles(admin: SupabaseClient, productId: string) {
  const ids: string[] = [];
  // Den återanvända testgästen (brief 98); det kontrollen lägger till städas bort.
  const guest = await testGuest();
  try {
    const list = await guest.client.from('collections').insert({ name: 'Gäst (kontroll)', owner_user_id: guest.id });
    report(denied(list.error), 'en gäst kan inte skapa en lista', list.error?.code ?? 'accepterades');
    const person = (await admin.from('profiles').select('id').eq('is_public', true).not('slug', 'is', null).limit(1).single()).data as { id: string };
    const followPerson = await guest.client.from('follows').insert({ user_id: guest.id, target_type: 'person', target_id: person.id });
    report(denied(followPerson.error), 'en gäst kan inte följa en person', followPerson.error?.code ?? 'accepterades');
    const brand = (await admin.from('brands').select('id').limit(1).single()).data as { id: string };
    const followBrand = await guest.client.from('follows').insert({ user_id: guest.id, target_type: 'brand', target_id: brand.id });
    const save = await guest.client.from('saved_products').insert({ user_id: guest.id, product_id: productId });
    report(!followBrand.error && !save.error, 'en gäst kan följa ett varumärke och spara', followBrand.error?.message ?? save.error?.message ?? '');

    // Privat profil: den publika samlingen syns inte för andra förrän profilen är publik.
    const owner = await newPermanent(admin, 'owner');
    ids.push(owner.id);
    const other = await newPermanent(admin, 'other');
    ids.push(other.id);
    const pub = await owner.client.from('collections').insert({ name: 'Publik (kontroll)', owner_user_id: owner.id, visibility: 'public' }).select('id').single();
    report(!pub.error, 'ett riktigt konto kan skapa en publik samling', pub.error?.message ?? '');
    const seenPrivate = await other.client.from('collections').select('id').eq('id', pub.data?.id ?? '');
    const ownSees = await owner.client.from('collections').select('id').eq('id', pub.data?.id ?? '');
    report(
      !seenPrivate.error && seenPrivate.data.length === 0 && ownSees.data?.length === 1,
      'en privat profils publika samling syns inte för andra (men för ägaren)',
    );
    await owner.client.from('profiles').update({ is_public: true }).eq('id', owner.id);
    const seenPublic = await other.client.from('collections').select('id').eq('id', pub.data?.id ?? '');
    report(!seenPublic.error && seenPublic.data.length === 1, 'den syns när profilen blir publik');

    // Handle: kontroll medan man skriver, och inget automatiskt omfyllande efter eget val.
    const taken = (await admin.from('profiles').select('handle').eq('id', person.id).single()).data as { handle: string };
    const check = async (h: string) => (await owner.client.rpc('handle_available', { p_handle: h })).data as string;
    const answers = [await check(taken.handle), await check(`ledig${randomBytes(3).toString('hex')}`), await check('Ab-c'), await check('a')];
    report(answers.join() === 'taken,ok,invalid,length', 'handle_available svarar upptaget, ledigt, fel tecken och längd', answers.join());
    const anonCheck = await createClient(env.url, env.anonKey, noSession).rpc('handle_available', { p_handle: 'x' });
    report(denied(anonCheck.error), 'handle_available kräver inloggning', anonCheck.error?.code ?? 'accepterades');
    const mine = `eget${randomBytes(3).toString('hex')}`;
    await owner.client.from('profiles').update({ handle: mine, is_public: false }).eq('id', owner.id);
    await admin.auth.admin.updateUserById(owner.id, { user_metadata: { full_name: 'Nytt Namn' } });
    const after = (await admin.from('profiles').select('handle, handle_set_by_user').eq('id', owner.id).single()).data as { handle: string; handle_set_by_user: boolean };
    report(after.handle === mine && after.handle_set_by_user, 'eget handle fylls inte om automatiskt', JSON.stringify(after));
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
    await resetTestGuest(pg(), guest.id);
  }
}

/** Alla rader som hör till användaren, i alla tabeller med användardata. */
async function rowsFor(userId: string): Promise<number> {
  return count(`select (
    (select count(*) from auth.users where id = '${userId}')
    + (select count(*) from public.profiles where id = '${userId}')
    + (select count(*) from public.collections where owner_user_id = '${userId}')
    + (select count(*) from public.collection_items i join public.collections c on c.id = i.collection_id where c.owner_user_id = '${userId}')
    + (select count(*) from public.saved_products where user_id = '${userId}')
    + (select count(*) from public.follows where user_id = '${userId}' or target_id = '${userId}')
    + (select count(*) from public.memberships where user_id = '${userId}')
    + (select count(*) from private.ai_usage where user_id = '${userId}')
    ${
      (await pg().query(`select to_regclass('public.wishlist_reservations') is not null as ok`)).rows[0].ok
        ? `+ (select count(*) from public.wishlist_members where user_id = '${userId}')
    + (select count(*) from public.wishlist_reservations where user_id = '${userId}')
    + (select count(*) from public.notifications where user_id = '${userId}')`
        : ''
    }
  )::int as n`);
}

/**
 * Seeden skriver varianter med secret key (service role), som upsert på
 * (product_id, size, color). Triggern variants_parse_size körs då som
 * service_role, som saknar USAGE på schemat private (brief 136, tillägg).
 * Kontrollen gör samma upsert med samma värden, så att inget ändras.
 */
async function checkVariantWriteAsService(admin: SupabaseClient) {
  const { data: rows } = await admin
    .from('variants')
    .select('product_id, size, size_system, color, size_key')
    .not('size', 'is', null)
    .order('product_id')
    .order('size')
    .limit(3);
  const before = rows ?? [];
  const { error } = await admin
    .from('variants')
    .upsert(
      before.map(({ size_key: _key, ...row }) => row),
      { onConflict: 'product_id,size,color' },
    )
    .select('size_key');
  const { data: after } = await admin
    .from('variants')
    .select('product_id, size, size_system, color, size_key')
    .not('size', 'is', null)
    .order('product_id')
    .order('size')
    .limit(3);
  report(
    before.length === 3 && !error && JSON.stringify(after) === JSON.stringify(before),
    'service role kan skriva varianter som seeden gör (upsert, storleken tolkas)',
    error?.message ?? '',
  );
}

/**
 * Visningsnamnet (brief 134): bara det egna, 1–40 tecken efter trim, och ett eget
 * val skrivs inte över. Reglerna kräver migrationen display_name; innan den är
 * körd syns det i utskriften (räknas inte som godkänt).
 */
async function checkDisplayNameInDb(admin: SupabaseClient) {
  const ids: string[] = [];
  const nameOf = async (id: string) => ((await admin.from('profiles').select('name').eq('id', id).single()).data as { name: string }).name;
  try {
    const owner = await newPermanent(admin, 'name');
    ids.push(owner.id);
    const other = await newPermanent(admin, 'name2');
    ids.push(other.id);
    const setName = (client: SupabaseClient, name: string) => client.from('profiles').update({ name }).eq('id', owner.id).select('id');

    const own = await setName(owner.client, 'Åsa 🙂');
    report(!own.error && (await nameOf(owner.id)) === 'Åsa 🙂', 'visningsnamn: det egna kan ändras', own.error?.message ?? '');
    const foreign = await setName(other.client, 'Kapat');
    report((foreign.data ?? []).length === 0 && (await nameOf(owner.id)) === 'Åsa 🙂', 'visningsnamn: en annans kan inte ändras');

    const migrated = await count(`select count(*)::int as n from pg_trigger where tgname = 'profiles_check_name'`);
    if (!migrated) {
      console.log('⚠️  visningsnamn: tomt och för långt INTE KONTROLLERAT (kör migrationen 20261215210000_display_name)');
      return;
    }
    const answers = [(await setName(owner.client, '')).error?.code, (await setName(owner.client, '   ')).error?.code, (await setName(owner.client, 'a'.repeat(41))).error?.code];
    report(answers.every((c) => c === '23514'), 'visningsnamn: tomt, bara mellanslag och 41 tecken nekas', answers.join());
    const padded = await setName(owner.client, `  ${'å'.repeat(20)}   ${'🙂'.repeat(19)} `);
    report(!padded.error && (await nameOf(owner.id)) === `${'å'.repeat(20)} ${'🙂'.repeat(19)}`, 'visningsnamn: 40 tecken efter trim sparas, flera mellanslag blir ett', padded.error?.message ?? '');
    const handleOf = async () => ((await admin.from('profiles').select('handle').eq('id', owner.id).single()).data as { handle: string }).handle;
    await admin.from('profiles').update({ handle: `namn${randomBytes(3).toString('hex')}` }).eq('id', owner.id);
    const before = [await nameOf(owner.id), await handleOf()].join();
    await admin.auth.admin.updateUserById(owner.id, { user_metadata: { full_name: 'Apple Namn' } });
    report([await nameOf(owner.id), await handleOf()].join() === before, 'visningsnamn: eget namn och handle ligger kvar när Apple skickar ett namn');
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

/**
 * Omslagsbild, bio och sociala kanaler (brief 143): reglerna i triggern
 * check_profile_extras, bara det egna kontot och bara riktiga konton. Innan
 * migrationen profile_top är körd syns det i utskriften (räknas inte som godkänt).
 */
async function checkProfileTopInDb(admin: SupabaseClient) {
  const migrated = await count(`select count(*)::int as n from pg_trigger where tgname = 'profiles_check_extras'`);
  if (!migrated) {
    console.log('⚠️  profilens topp: INTE KONTROLLERAT (kör migrationen 20261221140000_profile_top)');
    return;
  }
  const ids: string[] = [];
  type Row = { bio: string | null; social: Record<string, string>; cover_url: string | null };
  const rowOf = async (id: string) =>
    (await admin.from('profiles').select('bio, social, cover_url').eq('id', id).single()).data as Row;
  try {
    const owner = await newPermanent(admin, 'top');
    ids.push(owner.id);
    const other = await newPermanent(admin, 'top2');
    ids.push(other.id);
    const update = (client: SupabaseClient, id: string, values: Record<string, unknown>) =>
      client.from('profiles').update(values).eq('id', id).select('id');

    const bio = await update(owner.client, owner.id, { bio: '  Hej\r\npå dig  ' });
    report(!bio.error && (await rowOf(owner.id)).bio === 'Hej\npå dig', 'bio: den egna sparas trimmad med \n', bio.error?.message ?? '');
    const empty = await update(owner.client, owner.id, { bio: ' \n ' });
    report(!empty.error && (await rowOf(owner.id)).bio === null, 'bio: tom blir null', empty.error?.message ?? '');
    const long = await update(owner.client, owner.id, { bio: 'a'.repeat(161) });
    report(long.error?.code === '23514', 'bio: 161 tecken nekas', long.error?.code ?? 'accepterades');
    const breaks = await update(owner.client, owner.id, { bio: 'a\nb\nc\nd\ne' });
    report(breaks.error?.code === '23514', 'bio: fyra radbrytningar nekas', breaks.error?.code ?? 'accepterades');
    const emoji = await update(owner.client, owner.id, { bio: '🙂'.repeat(160) });
    report(!emoji.error, 'bio: 160 emoji sparas (tecken, inte byte)', emoji.error?.message ?? '');

    const social = await update(owner.client, owner.id, {
      social: { instagram: ' @Maja.Lind ', tiktok: 'maja_lind', pinterest: '', youtube: 'maja-lind' },
    });
    const saved = (await rowOf(owner.id)).social;
    report(
      !social.error &&
        JSON.stringify(Object.entries(saved).sort()) ===
          JSON.stringify([['instagram', 'maja.lind'], ['tiktok', 'maja_lind'], ['youtube', 'maja-lind']]),
      'sociala kanaler: @ och kanter bort, gemener, tomt fält tar bort kanalen',
      social.error?.message ?? JSON.stringify(saved),
    );
    const unknown = await update(owner.client, owner.id, { social: { x: 'maja' } });
    report(unknown.error?.code === '23514', 'sociala kanaler: okänd tjänst nekas', unknown.error?.code ?? 'accepterades');
    const invalid = await update(owner.client, owner.id, { social: { pinterest: 'maja.lind' } });
    report(invalid.error?.code === '23514', 'sociala kanaler: ogiltigt användarnamn nekas', invalid.error?.code ?? 'accepterades');
    const url = await update(owner.client, owner.id, { social: { instagram: 'https://instagram.com/maja' } });
    report(url.error?.code === '23514', 'sociala kanaler: en adress i stället för namn nekas', url.error?.code ?? 'accepterades');
    const notObject = await update(owner.client, owner.id, { social: ['maja'] });
    report(notObject.error?.code === '23514', 'sociala kanaler: annat än ett objekt nekas', notObject.error?.code ?? 'accepterades');

    const before = JSON.stringify(await rowOf(owner.id));
    const foreign = await update(other.client, owner.id, { bio: 'Kapat', social: {}, cover_url: null });
    report((foreign.data ?? []).length === 0 && JSON.stringify(await rowOf(owner.id)) === before, 'profilens topp: en annan kan inte ändra någons profil');

    const guest = await testGuest();
    const guestBio = await update(guest.client, guest.id, { bio: 'Gäst' });
    const guestSocial = await update(guest.client, guest.id, { social: { instagram: 'gast' } });
    const guestCover = await update(guest.client, guest.id, { cover_url: 'https://example.com/a.jpg' });
    report(
      [guestBio, guestSocial, guestCover].every((r) => r.error?.code === '42501'),
      'profilens topp: en gäst kan inte ändra bio, kanaler eller omslagsbild',
      [guestBio, guestSocial, guestCover].map((r) => r.error?.code ?? 'accepterades').join(),
    );

    // Det andra kan läsa: samma regler som för profilen i övrigt.
    await admin.from('profiles').update({ is_public: false }).eq('id', owner.id);
    const hidden = await other.client.from('profiles').select('bio, social, cover_url').eq('id', owner.id);
    report((hidden.data ?? []).length === 0, 'profilens topp: en privat profil syns inte för andra');
    await admin.from('profiles').update({ is_public: true }).eq('id', owner.id);
    const shown = await other.client.from('profiles').select('bio, social, cover_url').eq('id', owner.id).single();
    report(!shown.error && (shown.data as Row).social.instagram === 'maja.lind', 'profilens topp: en publik profils bio och kanaler syns för andra', shown.error?.message ?? '');
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

/** Användarnamn (brief 144a): 3–30 tecken och reserverade namn, även företagens. */
async function checkHandleRulesInDb(admin: SupabaseClient) {
  const migrated = await count(`select count(*)::int as n from pg_proc where proname = 'handle_reserved'`);
  if (!migrated) {
    console.log('⚠️  användarnamn: INTE KONTROLLERAT (kör migrationen 20261222090000_handle_rules)');
    return;
  }
  const ids: string[] = [];
  try {
    const owner = await newPermanent(admin, 'handle');
    ids.push(owner.id);
    const set = async (handle: string) =>
      (await owner.client.from('profiles').update({ handle }).eq('id', owner.id).select('handle')).error;
    const check = async (h: string) => (await owner.client.rpc('handle_available', { p_handle: h })).data as string;

    const two = await set('ab');
    report(two?.code === '23514', 'användarnamn: 2 tecken nekas', two?.code ?? 'accepterades');
    const free = `h${randomBytes(1).toString('hex')}`;
    const three = await set(free);
    report(!three, 'användarnamn: 3 tecken går', three?.message ?? '');

    // Ett varumärke utan ägare (HomeRoom-inläsningen), normaliserat som ett handle.
    const unowned = (
      await pg().query<{ handle: string; name: string }>(
        `select private.handle_normalize(name) as handle, name from public.brands
         where owner_organization_id is null and length(private.handle_normalize(name)) between 3 and 30
         order by name limit 1`,
      )
    ).rows[0];
    const reserved = ['kroona', 'kroonasupport', 'kroonahjalp', 'admin', 'support', 'jlindeberg', 'nordicnest', unowned?.handle ?? 'saknas'];
    const results = [];
    for (const h of reserved) results.push(`${h}:${(await set(h))?.code ?? 'accepterades'}`);
    report(
      results.every((r) => r.endsWith(':23514')),
      `användarnamn: reserverade nekas (Kroona, jlindeberg, nordicnest, oägt varumärke ${unowned?.name ?? '–'})`,
      results.join(' '),
    );
    const still = (await admin.from('profiles').select('handle').eq('id', owner.id).single()).data as { handle: string };
    report(still.handle === free, 'användarnamn: det förra ligger kvar när ett reserverat nekas', still.handle);

    const answers = await Promise.all(['ab', 'me', free, `fri${randomBytes(3).toString('hex')}`, ...reserved].map(check));
    report(
      answers.join() === ['length', 'length', 'ok', 'ok', ...reserved.map(() => 'taken')].join(),
      'handle_available: 2 tecken ger längd, reserverade ger upptaget, ledigt och det egna ger ok',
      answers.join(),
    );

    const generated = (
      await pg().query<{ short: string; kroona: string; brand: string }>(
        `select private.generate_handle('Al') as short, private.generate_handle('Kroona') as kroona,
                private.generate_handle('J.Lindeberg') as brand`,
      )
    ).rows[0];
    report(
      /^al1\d*$/.test(generated.short) && /^anvandare\d*$/.test(generated.kroona) && /^jlindeberg\d+$/.test(generated.brand),
      'genererade användarnamn: minst 3 tecken och aldrig reserverade',
      JSON.stringify(generated),
    );
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

/**
 * Följa, följförfrågningar och följare (brief 144b). A äger profilen, B frågar
 * och följer, C är en utomstående.
 */
async function checkFollowRequestsInDb(admin: SupabaseClient) {
  const migrated = await count(`select count(*)::int as n from pg_tables where tablename = 'follow_requests'`);
  if (!migrated) {
    console.log('⚠️  följförfrågningar: INTE KONTROLLERAT (kör migrationen 20261222120000_follow_requests)');
    return;
  }
  const ids: string[] = [];
  try {
    const a = await newPermanent(admin, 'fa');
    const b = await newPermanent(admin, 'fb');
    const c = await newPermanent(admin, 'fc');
    ids.push(a.id, b.id, c.id);
    const rpc = async (client: SupabaseClient, fn: string, args: Record<string, string> = {}) => {
      const res = await client.rpc(fn, args);
      return res.error ? `fel:${res.error.code}` : res.data;
    };
    const notes = async (userId: string, type: string, from: string) =>
      count(
        `select count(*)::int as n from public.notifications where user_id = '${userId}' and type = '${type}' and payload->>'user_id' = '${from}'`,
      );
    const follows = async (follower: string, target: string) =>
      count(
        `select count(*)::int as n from public.follows where user_id = '${follower}' and target_type = 'person' and target_id = '${target}'`,
      );
    const view = async (client: SupabaseClient, key: string) =>
      (await client.rpc('profile_view', { p_key: key })).data as {
        name: string;
        following: boolean;
        requested: boolean;
        can_see: boolean;
        followers: number;
        is_public: boolean;
      } | null;

    // A är publik och har en samling märkt Publik.
    await a.client.from('profiles').update({ is_public: true }).eq('id', a.id);
    const list = await a.client
      .from('collections')
      .insert({ name: 'Följarnas samling (kontroll)', owner_user_id: a.id, visibility: 'public' })
      .select('id')
      .single();
    const listId = list.data?.id ?? '';
    const sees = async (client: SupabaseClient) =>
      ((await client.from('collections').select('id').eq('id', listId)).data ?? []).length === 1;

    // Publik profil: följs direkt, med notis.
    const followPublic = await rpc(b.client, 'follow_person', { p_target: a.id });
    report(
      followPublic === 'ok' && (await follows(b.id, a.id)) === 1 && (await notes(a.id, 'follow_new', b.id)) === 1,
      'följa: en publik profil följs direkt och ägaren får "följer dig"',
      String(followPublic),
    );
    report((await view(c.client, a.id))?.followers === 1, 'följa: följarsiffran är antalet följningar');
    await rpc(b.client, 'unfollow_person', { p_target: a.id });
    report((await follows(b.id, a.id)) === 0, 'följa: sluta följa tar bort följningen');
    report((await rpc(a.client, 'follow_person', { p_target: a.id })) === 'invalid', 'följa: man kan inte följa sig själv');

    // Privat profil: ingen följning direkt, bara en förfrågan.
    await a.client.from('profiles').update({ is_public: false }).eq('id', a.id);
    const direct = await b.client.from('follows').insert({ user_id: b.id, target_type: 'person', target_id: a.id });
    report(denied(direct.error), 'följa: en privat profil kan inte följas direkt', direct.error?.code ?? 'accepterades');
    const writeRequest = await b.client.from('follow_requests').insert({ requester_id: b.id, target_id: a.id });
    report(!!writeRequest.error, 'förfrågan: kan inte skrivas direkt i tabellen', writeRequest.error?.code ?? 'accepterades');
    const asked = await rpc(b.client, 'follow_person', { p_target: a.id });
    const requestList = (await a.client.rpc('follow_requests_list')).data as { user_id: string }[] | null;
    report(
      asked === 'requested' &&
        (await notes(a.id, 'follow_request', b.id)) === 1 &&
        (await rpc(a.client, 'follow_requests_count')) === 1 &&
        requestList?.[0]?.user_id === b.id,
      'förfrågan: privat profil ger en förfrågan, notis och rad i ägarens lista',
      String(asked),
    );
    const pending = await view(b.client, a.id);
    report(!!pending?.requested && !pending.following && !pending.can_see, 'förfrågan: den som frågar ser "skickad" men inte samlingarna');
    await rpc(b.client, 'withdraw_follow_request', { p_target: a.id });
    report(
      (await notes(a.id, 'follow_request', b.id)) === 0 && (await rpc(a.client, 'follow_requests_count')) === 0,
      'förfrågan: dra tillbaka tar bort förfrågan och ägarens notis',
    );

    // Neka: inga spår för den som frågade.
    await rpc(b.client, 'follow_person', { p_target: a.id });
    const declined = await rpc(a.client, 'decline_follow_request', { p_requester: b.id });
    const afterDecline = await view(b.client, a.id);
    const bRequests = ((await b.client.from('follow_requests').select('target_id')).data ?? []).length;
    const bNotes = await count(`select count(*)::int as n from public.notifications where user_id = '${b.id}'`);
    report(
      declined === 'ok' && !afterDecline?.requested && !afterDecline?.following && bRequests === 0 && bNotes === 0,
      'neka: förfrågan försvinner utan notis eller spår för den som frågade',
      `${declined}, förfrågningar ${bRequests}, notiser ${bNotes}`,
    );
    report((await notes(a.id, 'follow_request', b.id)) === 0, 'neka: ägarens notis försvinner');

    // Godkänn: följning, notis till den som frågade, samlingarna syns.
    await rpc(b.client, 'follow_person', { p_target: a.id });
    const newBefore = await notes(a.id, 'follow_new', b.id);
    const approved = await rpc(a.client, 'approve_follow_request', { p_requester: b.id });
    report(
      approved === 'ok' &&
        (await follows(b.id, a.id)) === 1 &&
        (await notes(b.id, 'follow_accepted', a.id)) === 1 &&
        (await notes(a.id, 'follow_request', b.id)) === 0 &&
        (await notes(a.id, 'follow_new', b.id)) === newBefore,
      'godkänn: förfrågan blir en följning, den som frågade får en notis, ägaren ingen ny',
      String(approved),
    );
    const bProfile = ((await b.client.from('profiles').select('id').eq('id', a.id)).data ?? []).length;
    report((await sees(b.client)) && bProfile === 1 && !!(await view(b.client, a.id))?.can_see, 'godkänn: följaren ser den privata profilen och samlingen märkt Publik');

    // En utomstående ser bara toppen.
    const cProfile = ((await c.client.from('profiles').select('id').eq('id', a.id)).data ?? []).length;
    const cTop = await view(c.client, a.id);
    const cFollows = ((await c.client.from('follows').select('user_id').eq('target_id', a.id)).data ?? []).length;
    const cFollowers = ((await c.client.rpc('followers_list')).data ?? []) as unknown[];
    report(
      !(await sees(c.client)) && cProfile === 0 && !!cTop && cTop.can_see === false && cTop.name !== undefined,
      'privat profil: en annan ser toppen via profile_view men inte raden eller samlingen',
    );
    report(cFollows === 0 && cFollowers.length === 0, 'privat profil: en annan kan inte läsa följarna');
    const aFollowers = ((await a.client.rpc('followers_list')).data ?? []) as { user_id: string }[];
    report(aFollowers.length === 1 && aFollowers[0].user_id === b.id, 'följare: ägaren ser sina följare');

    // Ta bort följare: tyst, och åtkomsten försvinner.
    const bNotesBefore = await count(`select count(*)::int as n from public.notifications where user_id = '${b.id}'`);
    const removed = await rpc(a.client, 'remove_follower', { p_user: b.id });
    const bNotesAfter = await count(`select count(*)::int as n from public.notifications where user_id = '${b.id}'`);
    report(
      removed === 'ok' && (await follows(b.id, a.id)) === 0 && !(await sees(b.client)) && bNotesAfter === bNotesBefore,
      'ta bort följare: tyst, och samlingen syns inte längre',
      String(removed),
    );
    const foreignRemove = await rpc(c.client, 'remove_follower', { p_user: b.id });
    report(foreignRemove === 'invalid', 'ta bort följare: bara ägarens egna följare', String(foreignRemove));

    // Privat → publik: förfrågningarna blir följningar, utan notiser.
    await rpc(c.client, 'follow_person', { p_target: a.id });
    await a.client.from('profiles').update({ is_public: true }).eq('id', a.id);
    report(
      (await follows(c.id, a.id)) === 1 &&
        (await rpc(a.client, 'follow_requests_count')) === 0 &&
        (await notes(c.id, 'follow_accepted', a.id)) === 0 &&
        (await notes(a.id, 'follow_new', c.id)) === 0 &&
        (await notes(a.id, 'follow_request', c.id)) === 0,
      'privat → publik: väntande förfrågningar blir följningar utan notiser',
    );
    // Publik → privat: följningarna ligger kvar.
    await a.client.from('profiles').update({ is_public: false }).eq('id', a.id);
    report((await follows(c.id, a.id)) === 1 && (await sees(c.client)), 'publik → privat: de som följer behåller åtkomsten');

    // Gäster följer och frågar inte.
    const guest = await testGuest();
    const guestFollow = await rpc(guest.client, 'follow_person', { p_target: a.id });
    report(guestFollow === 'denied' && (await follows(guest.id, a.id)) === 0, 'gäst: kan inte följa eller be om att följa', String(guestFollow));
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

/**
 * Profilbilder (brief 133): bara riktiga konton, bara i den egna mappen.
 * Innan migrationen avatars är körd finns ingen bucket; då syns det i utskriften
 * och kontrollen hoppas över (den räknas inte som godkänd).
 */
async function checkAvatarStorage(admin: SupabaseClient) {
  const bucket = await admin.storage.getBucket('avatars');
  if (bucket.error) {
    console.log('⚠️  profilbilder: INTE KONTROLLERAT, bucketen avatars saknas (kör migrationen 20261215200000_avatars)');
    return;
  }
  report(bucket.data.public, 'profilbilder: bucketen är publik');
  const ids: string[] = [];
  const paths: string[] = [];
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const upload = (client: SupabaseClient, folder: string) => {
    const path = `${folder}/${randomBytes(4).toString('hex')}.jpg`;
    paths.push(path);
    return client.storage.from('avatars').upload(path, jpeg, { contentType: 'image/jpeg' });
  };
  try {
    const owner = await newPermanent(admin, 'avatar');
    ids.push(owner.id);
    const other = await newPermanent(admin, 'avatar2');
    ids.push(other.id);
    const guest = await testGuest();

    const own = await upload(owner.client, owner.id);
    report(!own.error, 'profilbilder: ett riktigt konto kan skriva i sin egen mapp', own.error?.message ?? '');
    const rls = (message?: string) => !!message && /row-level security/i.test(message);
    const foreign = await upload(other.client, owner.id);
    report(rls(foreign.error?.message), 'profilbilder: en användare kan inte skriva i en annans mapp', foreign.error?.message ?? 'accepterades');
    const anonymous = await upload(guest.client, guest.id);
    report(rls(anonymous.error?.message), 'profilbilder: en gäst kan inte skriva alls', anonymous.error?.message ?? 'accepterades');
    const loggedOut = await upload(createClient(env.url, env.anonKey, noSession), owner.id);
    report(rls(loggedOut.error?.message), 'profilbilder: utan inloggning går det inte att skriva', loggedOut.error?.message ?? 'accepterades');

    const ownPath = own.data?.path ?? '';
    const exists = async () => ((await admin.storage.from('avatars').list(owner.id)).data ?? []).some((f) => `${owner.id}/${f.name}` === ownPath);
    await other.client.storage.from('avatars').remove([ownPath]);
    report(await exists(), 'profilbilder: en annan användare kan inte ta bort bilden');
    const read = await fetch(admin.storage.from('avatars').getPublicUrl(ownPath).data.publicUrl);
    report(read.ok, 'profilbilder: alla kan läsa bilden via adressen', `${read.status}`);
    await owner.client.storage.from('avatars').remove([ownPath]);
    report(!(await exists()), 'profilbilder: ägaren kan ta bort sin bild');
  } finally {
    await admin.storage.from('avatars').remove(paths);
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

async function checkDeleteAccount(admin: SupabaseClient, productId: string) {
  const ids: string[] = [];
  const callDelete = (bearer: string) =>
    fetch(`${env.url}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bearer}`, apikey: env.anonKey },
    });
  try {
    const noUser = await callDelete(env.anonKey);
    report(noUser.status === 401, 'delete-account avvisar ett anrop utan användar-JWT', `${noUser.status}`);

    // En annan användare som följer kontots lista och personen: den återanvända testgästen (brief 98).
    const follower = await testGuest();

    for (const kind of ['ett riktigt konto', 'en gäst'] as const) {
      // Ett riktigt konto skapas utan anonym inloggning; gästen måste vara en ny anonym.
      const guest = kind === 'ett riktigt konto' ? await newPermanent(admin, 'delete') : await newGuest();
      ids.push(guest.id);
      const client = guest.client;
      const token = guest.token;
      await client.from('saved_products').insert({ user_id: guest.id, product_id: productId });
      // Listan skapas med service role (en gäst får inte skapa listor sedan brief 91).
      const list = await admin.from('collections').insert({ name: 'Radera (kontroll)', owner_user_id: guest.id }).select('id').single();
      await client.from('collection_items').insert({ collection_id: list.data!.id, product_id: productId });
      const area = (await admin.from('areas').select('id').limit(1).single()).data as { id: string };
      await client.from('follows').insert({ user_id: guest.id, target_type: 'area', target_id: area.id });
      await admin.rpc('consume_ai_call', { p_user: guest.id });
      await admin.from('follows').insert([
        { user_id: follower.id, target_type: 'collection', target_id: list.data!.id },
        { user_id: follower.id, target_type: 'person', target_id: guest.id },
      ]);
      const before = await rowsFor(guest.id);
      const res = await callDelete(token);
      const after = await rowsFor(guest.id);
      const othersLeft = await count(
        `select count(*)::int as n from public.follows where user_id = '${follower.id}' and target_id in ('${list.data!.id}', '${guest.id}')`,
      );
      report(
        res.status === 200 && before > 0 && after === 0 && othersLeft === 0,
        `delete-account raderar ${kind} och alla rader`,
        `${res.status}, ${before} → ${after} rader, andras följningar kvar: ${othersLeft}`,
      );
    }
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
    const follower = await testGuest();
    await pg().query(`delete from public.follows where user_id = $1 and target_type = 'person'`, [follower.id]);
    await resetTestGuest(pg(), follower.id);
  }
}

let pgClient: Client | null = null;
const pg = () => pgClient!;
const count = async (sql: string) => (await pg().query<{ n: number }>(sql)).rows[0].n;

async function main() {
  pgClient = new Client(dbConfig);
  await pgClient.connect();
  const pg = pgClient;
  const admin = createClient(env.url, env.secretKey, noSession);
  const anon = createClient(env.url, env.anonKey, noSession);

  // --- Antal rader mot facit ----------------------------------------------
  console.log('Antal rader');
  for (const [table, expected] of Object.entries(FACIT)) {
    const n = await count(`select count(*)::int as n from public.${table}${SEEDED_ONLY[table] ?? ''}`);
    report(n === expected, table, `${n} av ${expected}`);
  }
  // Inlästa produkters bilder (brief 94) har slugs som börjar med en bokstav; seedens är tal.
  const objects = await count(
    `select count(*)::int as n from storage.objects where bucket_id = 'catalog' and name !~ '^products/[a-z]'`,
  );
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
  report(
    (await count(`select count(*)::int as n from pg_views where schemaname = 'public' and viewname = 'product_cards'`)) === 0,
    'vyn product_cards är borttagen (brief 94)',
  );
  report(
    (await count(`select count(*)::int as n from public.categories where parent_id is null`)) === 3 &&
      (await count(`select count(*)::int as n from public.categories where slug in ('stol', 'soffa', 'förvaring', 'matta')`)) === 0,
    'kategoriträdet: rötterna Mode, Hem & inredning och Elektronik, inga gamla kategorier',
  );
  report(
    (await count(`select count(*)::int as n from public.category_google_ids`)) > 0,
    'Google-id finns för trädets kategorier',
  );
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
    const anonSources = await anon.from('sources').select('id');
    report(!!anonSources.error || anonSources.data.length === 0, 'kan inte läsa källor (sources)', anonSources.error?.code ?? '');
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

    // Profilen skapas av triggern (brief 88); användaren kan ändra den.
    const profile = await user.from('profiles').update({ name: 'Kontroll' }).eq('id', userA.id).select('id');
    report(!profile.error && profile.data?.length === 1, 'kan ändra sin profil', profile.error?.message ?? '');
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

    // --- Anonymt konto (brief 88) --------------------------------------------
    console.log('\nAnonymt konto');
    // Den återanvända testgästen (brief 98): en ny anonym inloggning bara första
    // gången eller när token har gått ut. Rader som kontrollen lägger till städas.
    const reused = await testGuest();
    const guest = reused.client;
    const guestId = reused.id;
    report(reused.isAnonymous, 'kan logga in anonymt', reused.created ? 'ny testgäst' : 'återanvänd testgäst');
    await resetTestGuest(pg, guestId);
    if (guestId) {
      try {
        const own = await guest.from('profiles').select('id, name, is_public').eq('id', guestId).maybeSingle();
        report(
          !own.error && own.data?.name === '' && own.data.is_public === false,
          'får en profil automatiskt (tomt namn, inte publik)',
          own.error?.message ?? '',
        );
        const follows = await guest.from('follows').select('target_id').eq('target_type', 'collection');
        const expected = await count(`select count(*)::int as n from public.collections where default_followed`);
        report(expected === DEFAULT_FOLLOWED, 'förvalt följda samlingar i databasen', `${expected} av ${DEFAULT_FOLLOWED}`);
        report(
          !follows.error && follows.data.length === expected,
          'följer de förvalt följda från start',
          `${follows.data?.length ?? 0} av ${expected}`,
        );
        const guestSave = await guest.from('saved_products').insert({ user_id: guestId, product_id: productId });
        report(!guestSave.error, 'kan spara en produkt', guestSave.error?.message ?? '');
        const guestList = await guest
          .from('collections')
          .insert({ name: 'Gäst (kontroll)', owner_user_id: guestId, kind: 'wishlist' })
          .select('id')
          .single();
        // Sedan brief 91 kräver egna listor ett riktigt konto.
        report(denied(guestList.error), 'kan inte skapa en önskelista (brief 91)', guestList.error?.code ?? 'accepterades');
        const guestForeign = await guest.from('saved_products').select('product_id').eq('user_id', userB.id);
        report(!guestForeign.error && guestForeign.data.length === 0, 'kan inte läsa en annan användares sparade produkter');
        const usage = await guest.schema('private').from('ai_usage').select('count');
        report(!!usage.error, 'kan inte läsa AI-taket (private.ai_usage)', usage.error?.code ?? 'accepterades');
        const consume = await guest.rpc('consume_ai_call', { p_user: guestId });
        report(denied(consume.error), 'kan inte räkna upp AI-taket själv', consume.error?.code ?? 'accepterades');
        const first = await admin.rpc('consume_ai_call', { p_user: guestId });
        const second = await admin.rpc('consume_ai_call', { p_user: guestId });
        report(
          !first.error && first.data === 1 && second.data === 2,
          'service role räknar anropen per användare och dygn',
          first.error?.message ?? `${first.data}, ${second.data}`,
        );
      } finally {
        await resetTestGuest(pg, guestId);
      }
      // Att ett raderat konto inte lämnar rader kvar kontrolleras av delete-account nedan.
    }
    const trigger = await count(
      `select count(*)::int as n from pg_trigger where tgname in ('on_auth_user_created', 'on_auth_user_upgraded') and tgrelid = 'auth.users'::regclass`,
    );
    report(trigger === 2, 'triggrarna på auth.users finns');

    // --- Riktigt konto och ihopslagning (brief 89) ---------------------------
    console.log('\nRiktigt konto (brief 89)');
    await checkPermanentAccounts(admin, productId);

    // --- Gäster, privat profil och handle (brief 91) --------------------------
    console.log('\nGäster, privat profil och handle (brief 91)');
    await checkGuestLimitsAndProfiles(admin, productId);

    // --- Radera konto (brief 90) ----------------------------------------------
    console.log('\nRadera konto (brief 90)');
    await checkDeleteAccount(admin, productId);
    await checkAvatarStorage(admin);

    // --- Listmotorn (brief 95) --------------------------------------------------
    console.log('\nListmotorn (brief 95)');
    await checkListEngine(pg, report);

    // --- Hem och Följer (brief 96) ----------------------------------------------
    console.log('\nHem och Följer (brief 96)');
    await checkHomeAndFeed(pg, report);

    // --- Tumnaglar (brief 97) ----------------------------------------------------
    console.log('\nTumnaglar (brief 97)');
    await checkThumbnails(pg, report);

    // --- Modeller och matchningskön (brief 99) ------------------------------------
    console.log('\nMatchningskön (brief 99)');
    await checkMatchQueue(pg, report);

    // --- Fältkällor och lås (brief 101) ---------------------------------------------
    console.log('\nFältkällor och lås (brief 101)');
    await checkFieldSources(pg, report);

    // --- Storlek och mått (brief 109) ------------------------------------------------
    console.log('\nStorlek och mått (brief 109)');
    await checkSizes(pg, report);
    await checkSizeFacets(pg, report);
    await checkVariantWriteAsService(admin);

    // --- Säljs inte längre (brief 111) ----------------------------------------------
    console.log('\nSäljs inte längre (brief 111)');
    await checkUnavailable(pg, report);

    // --- Varumärkessidor (brief 112) -------------------------------------------------
    console.log('\nVarumärkessidor (brief 112)');
    await checkBrandPages(pg, report);

    // --- Följer och Mer som (brief 127) ----------------------------------------------
    console.log('\nFöljer och Mer som (brief 127)');
    await checkFollowing(pg, report);

    // --- Lager bara från källan (brief 114) ------------------------------------------
    console.log('\nLager bara från källan (brief 114)');
    await checkStock(pg, report);

    // --- Finns i N färger (brief 114, del 2) -----------------------------------------
    console.log('\nFinns i N färger (brief 114)');
    await checkColorSiblings(pg, report);

    // --- Frakten i erbjudanderaden (brief 115) -----------------------------------------
    console.log('\nFrakten i erbjudanderaden (brief 115)');
    await checkShipping(pg, report);

    // --- Butikskortet (brief 117) -------------------------------------------------------
    console.log('\nButikskortet (brief 117)');
    await checkOfferCard(pg, report);

    // --- "Från" före priset (brief 131) ----------------------------------------------
    console.log('\n"Från" före priset (brief 131)');
    await checkFromPrice(pg, report);

    // --- Butikslogotyperna (brief 118) -----------------------------------------------
    console.log('\nButikslogotyperna (brief 118)');
    await checkLogos(pg, report);

    // --- Personavatarer (brief 123) -------------------------------------------------
    console.log('\nPersonavatarer (brief 123)');
    checkAvatar(report);
    console.log('\nVisningsnamn (brief 134)');
    checkDisplayNameRules(report);
    await checkDisplayNameInDb(admin);
    console.log('\nProfilens topp (brief 143)');
    checkProfileTopRules(report);
    await checkProfileTopInDb(admin);
    console.log('\nAnvändarnamn (brief 144a)');
    await checkHandleRulesInDb(admin);
    console.log('\nFölja och följförfrågningar (brief 144b)');
    await checkFollowRequestsInDb(admin);

    // --- Delade önskelistor (brief 136) ---------------------------------------------
    console.log('\nDelade önskelistor (brief 136)');
    await checkSharedWishlists({ pg, admin, report, newPermanent, guest: testGuest });

    // --- Spärren på klicken i go (brief 138) ----------------------------------------
    console.log('\nSpärren i go (brief 138)');
    await checkGoLimits({ pg, report, guest: testGuest });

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
