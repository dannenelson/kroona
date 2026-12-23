/// <reference types="node" />
// Kontroll av databasen (brief 86): antal rader mot facit, integritet,
// åtkomstregler (som anon och som påhittad användare) och constraints.
// Skriver ✅ eller ❌ per kontroll och avslutas med felkod om något fallerar.
//
// Kör: npm run db:verify
import { randomBytes } from 'node:crypto';
import { Client } from 'pg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { noSession, retryCount } from './lib/retry-fetch';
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
import { checkWishlistLink } from './verify-wishlist-link';
import { checkAppleSecret } from './verify-apple-secret';
import { checkDisplayNameRules } from './verify-display-name';
import { checkProfileTopRules } from './verify-profile-top';
import { checkSharedWishlists } from './verify-wishlists';
import { checkGoLimits } from './verify-go-limits';
import { resetTestGuest, testGuest } from './lib/test-guest';
import { GUIDELINES_VERSION } from '../lib/guidelinesConfig';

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

/**
 * Ett förberedande steg (fynd brief 149): misslyckas det blir det ett eget ❌
 * med felets text, i stället för att synas som ett fel i en senare kontroll.
 * Ett steg som går igenom skrivs inte ut.
 */
function prep(label: string, ok: boolean, detail = ''): boolean {
  if (!ok) report(false, `förberedelse: ${label}`, detail);
  return ok;
}

type ResultError = { code?: string; message: string; status?: number; statusCode?: string };

/**
 * Samma för ett svar från Supabase. "Finns redan" (23505, eller 409 från
 * Storage) räknas som gjort: ett omförsök efter ett nätfel ger det när det
 * första anropet ändå gick fram.
 */
function prepResult<T extends { error: ResultError | null }>(label: string, result: T): T {
  const e = result.error;
  const exists = e?.code === '23505' || e?.status === 409 || e?.statusCode === '409';
  prep(label, !e || exists, e ? `${e.code ?? e.statusCode ?? ''} ${e.message}`.trim() : '');
  return result;
}

/** Samma för en status från en databasfunktion: ett av de väntade svaren. Fel ger "fel:…". */
function prepStatus(label: string, value: unknown, ...expected: unknown[]): unknown {
  prep(label, expected.includes(value), String(value).slice(0, 120));
  return value;
}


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
async function newPermanent(admin: SupabaseClient, tag: string, options: { guidelines?: boolean } = {}) {
  const email = `verify-${tag}-${randomBytes(3).toString('hex')}@${TEST_DOMAIN}`;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`Kunde inte skapa testkonto: ${created.error?.message}`);
  const client = createClient(env.url, env.anonKey, noSession);
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const signed = await client.auth.verifyOtp({ email, token: (link.data.properties as { email_otp?: string }).email_otp ?? '', type: 'email' });
  // Utan session gör kontot allt som anon, och kontrollerna faller av fel skäl
  // (t.ex. när Supabase Auths gräns för antal inloggningar slår till).
  if (!signed.data.session) {
    throw new Error(`Testkontot ${tag} fick ingen session: ${signed.error?.message ?? link.error?.message ?? 'okänt fel'}`);
  }
  // Riktlinjerna (brief 145): appen godkänner när kontot blir riktigt. Utan
  // godkännande kan kontot inte publicera. Före migrationen finns inte funktionen.
  if (options.guidelines !== false) await client.rpc('accept_guidelines', { p_version: GUIDELINES_VERSION });
  return { client, id: created.data.user.id, token: signed.data.session?.access_token ?? '' };
}

/**
 * Återanvända testkonton. Varje inloggning med kod räknas mot Supabase Auths
 * gräns (30 kodverifieringar per 5 minuter och IP), och db:verify skapade 28
 * konton per körning. Nu skapas fyra konton en gång per körning och återställs
 * före varje del; bara kontroller som kräver ett rent konto (riktlinjerna,
 * radera konto) skapar egna. Kontona tas bort när körningen är klar.
 */
type Account = { client: SupabaseClient; id: string; token: string };
type PoolAccount = Account & { profile: Record<string, unknown>; meta: unknown };
const POOL_SIZE = 4;
const pool: PoolAccount[] = [];

/** Profilens kolumner som återställs (allt utom id och created_at). */
const PROFILE_COLUMNS = [
  'slug', 'name', 'handle', 'bio', 'avatar_url', 'initial', 'is_public', 'is_kroona_admin', 'handle_set_by_user',
  'name_set_by_user', 'cover_url', 'social', 'guidelines_accepted_at', 'guidelines_version', 'name_hidden_at',
  'bio_hidden_at', 'avatar_hidden_at', 'cover_hidden_at',
];

/** n återställda konton ur poolen (de skapas första gången de behövs). */
async function accounts(admin: SupabaseClient, n: number): Promise<Account[]> {
  if (n > POOL_SIZE) throw new Error(`Poolen har ${POOL_SIZE} testkonton, ${n} begärdes`);
  const columns = (
    await pg().query<{ c: string }>(
      `select column_name as c from information_schema.columns
       where table_schema = 'public' and table_name = 'profiles' and column_name = any($1::text[])`,
      [PROFILE_COLUMNS],
    )
  ).rows.map((r) => r.c);
  while (pool.length < n) {
    const a = await newPermanent(admin, `pool${pool.length + 1}`);
    const profile = (await pg().query(`select ${columns.join(', ')} from public.profiles where id = $1`, [a.id])).rows[0];
    const meta = (await pg().query(`select raw_user_meta_data from auth.users where id = $1`, [a.id])).rows[0].raw_user_meta_data;
    pool.push({ ...a, profile, meta });
  }
  const chosen = pool.slice(0, n);
  for (const a of chosen) await resetAccount(a);
  return chosen.map(({ client, id, token }) => ({ client, id, token }));
}

const tableExists = async (table: string) =>
  (await pg().query(`select to_regclass($1) is not null as ok`, [table])).rows[0].ok as boolean;

/**
 * Tar bort allt kontot har gjort och allt som pekar på det (följningar,
 * förfrågningar, blockeringar, rapporter, samlingar, notiser, dolt innehåll)
 * och sätter tillbaka profilen som den var när kontot skapades. Körs som
 * postgres, så triggrarnas regler för appens roller gäller inte.
 */
async function resetAccount(a: PoolAccount) {
  const db = pg();
  const id = a.id;
  const run = (sql: string) => db.query(sql, [id]);
  if (await tableExists('public.reports')) {
    await run(
      `delete from public.reports where reporter_id = $1 or target_id = $1
         or target_id in (select c.id from public.collections c where c.owner_user_id = $1)`,
    );
  }
  if (await tableExists('public.blocks')) await run(`delete from public.blocks where blocker_id = $1 or blocked_id = $1`);
  if (await tableExists('public.follow_requests')) await run(`delete from public.follow_requests where requester_id = $1 or target_id = $1`);
  if (await tableExists('private.hidden_content')) await run(`delete from private.hidden_content where user_id = $1`);
  if (await tableExists('private.account_pauses')) await run(`delete from private.account_pauses where user_id = $1`);
  await run(
    `delete from public.follows where user_id = $1 or target_id = $1
       or target_id in (select c.id from public.collections c where c.owner_user_id = $1)`,
  );
  if (await tableExists('public.wishlist_reservations')) {
    await run(`delete from public.wishlist_reservations where user_id = $1`);
    await run(`delete from public.wishlist_members where user_id = $1`);
    await run(`delete from public.notifications where user_id = $1`);
  }
  await run(`delete from public.collections where owner_user_id = $1`);
  await run(`delete from public.saved_products where user_id = $1`);
  await run(`delete from private.ai_usage where user_id = $1`);
  // Metadata först: triggern på auth.users kan skriva namnet i profilen.
  await db.query(`update auth.users set raw_user_meta_data = $2 where id = $1`, [id, a.meta]);
  const cols = Object.keys(a.profile);
  await db.query(
    `update public.profiles set ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')} where id = $1`,
    [id, ...cols.map((c) => (c === 'social' ? JSON.stringify(a.profile[c]) : a.profile[c]))],
  );
}

/** Tar bort poolens konton (körs sist). */
async function deletePool(admin: SupabaseClient) {
  const ids = pool.map((a) => a.id);
  if (ids.length && (await tableExists('public.reports'))) {
    await pg().query(`delete from public.reports where reporter_id = any($1::uuid[]) or target_id = any($1::uuid[])`, [ids]);
  }
  for (const a of pool.splice(0)) await admin.auth.admin.deleteUser(a.id).catch(() => undefined);
}

async function checkGuestLimitsAndProfiles(admin: SupabaseClient, productId: string) {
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
    const [owner, other] = await accounts(admin, 2);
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
  const nameOf = async (id: string) => ((await admin.from('profiles').select('name').eq('id', id).single()).data as { name: string }).name;
  const [owner, other] = await accounts(admin, 2);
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
  type Row = { bio: string | null; social: Record<string, string>; cover_url: string | null };
  const rowOf = async (id: string) =>
    (await admin.from('profiles').select('bio, social, cover_url').eq('id', id).single()).data as Row;
  const [owner, other] = await accounts(admin, 2);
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
}

/** Användarnamn (brief 144a): 3–30 tecken och reserverade namn, även företagens. */
async function checkHandleRulesInDb(admin: SupabaseClient) {
  const migrated = await count(`select count(*)::int as n from pg_proc where proname = 'handle_reserved'`);
  if (!migrated) {
    console.log('⚠️  användarnamn: INTE KONTROLLERAT (kör migrationen 20261222090000_handle_rules)');
    return;
  }
  const [owner] = await accounts(admin, 1);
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
  const [a, b, c] = await accounts(admin, 3);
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
  prepResult('följa: A blir publik', await a.client.from('profiles').update({ is_public: true }).eq('id', a.id));
  const list = prepResult(
    'följa: A:s samling skapas',
    await a.client
      .from('collections')
      .insert({ name: 'Följarnas samling (kontroll)', owner_user_id: a.id, visibility: 'public' })
      .select('id')
      .single(),
  );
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
  prepStatus('följa: B slutar följa A', await rpc(b.client, 'unfollow_person', { p_target: a.id }), 'ok');
  report((await follows(b.id, a.id)) === 0, 'följa: sluta följa tar bort följningen');
  report((await rpc(a.client, 'follow_person', { p_target: a.id })) === 'invalid', 'följa: man kan inte följa sig själv');

  // Privat profil: ingen följning direkt, bara en förfrågan.
  prepResult('förfrågan: A blir privat', await a.client.from('profiles').update({ is_public: false }).eq('id', a.id));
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
  prepStatus('förfrågan: B drar tillbaka', await rpc(b.client, 'withdraw_follow_request', { p_target: a.id }), 'ok');
  report(
    (await notes(a.id, 'follow_request', b.id)) === 0 && (await rpc(a.client, 'follow_requests_count')) === 0,
    'förfrågan: dra tillbaka tar bort förfrågan och ägarens notis',
  );

  // Neka: inga spår för den som frågade.
  prepStatus('neka: B ber om att följa A', await rpc(b.client, 'follow_person', { p_target: a.id }), 'requested');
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
  prepStatus('godkänn: B ber om att följa A', await rpc(b.client, 'follow_person', { p_target: a.id }), 'requested');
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
  prepStatus('privat → publik: C ber om att följa A', await rpc(c.client, 'follow_person', { p_target: a.id }), 'requested');
  prepResult('privat → publik: A blir publik', await a.client.from('profiles').update({ is_public: true }).eq('id', a.id));
  report(
    (await follows(c.id, a.id)) === 1 &&
      (await rpc(a.client, 'follow_requests_count')) === 0 &&
      (await notes(c.id, 'follow_accepted', a.id)) === 0 &&
      (await notes(a.id, 'follow_new', c.id)) === 0 &&
      (await notes(a.id, 'follow_request', c.id)) === 0,
    'privat → publik: väntande förfrågningar blir följningar utan notiser',
  );
  // Publik → privat: följningarna ligger kvar.
  prepResult('publik → privat: A blir privat', await a.client.from('profiles').update({ is_public: false }).eq('id', a.id));
  report((await follows(c.id, a.id)) === 1 && (await sees(c.client)), 'publik → privat: de som följer behåller åtkomsten');

  // Gäster följer och frågar inte.
  const guest = await testGuest();
  const guestFollow = await rpc(guest.client, 'follow_person', { p_target: a.id });
  report(guestFollow === 'denied' && (await follows(guest.id, a.id)) === 0, 'gäst: kan inte följa eller be om att följa', String(guestFollow));
}

/**
 * Brief 145: riktlinjer, ordfilter, rapportera, blockera och dölj. Före
 * migrationen moderation hoppas kontrollen över (räknas inte som godkänd).
 */
async function checkModerationInDb(admin: SupabaseClient) {
  const migrated = await count(`select count(*)::int as n from pg_tables where tablename = 'reports'`);
  if (!migrated) {
    console.log('⚠️  moderering: INTE KONTROLLERAT (kör migrationen 20261222150000_moderation)');
    return;
  }
  const ids: string[] = [];
  try {
    const rpc = async (client: SupabaseClient, fn: string, args: Record<string, unknown> = {}) => {
      const res = await client.rpc(fn, args);
      return res.error ? `fel:${res.error.code}` : res.data;
    };
    const code = (error: { code?: string } | null) => error?.code ?? 'accepterades';

    // --- Riktlinjer --------------------------------------------------------------
    const raw = await newPermanent(admin, 'rules', { guidelines: false });
    ids.push(raw.id);
    const rawPublic = await raw.client.from('profiles').update({ is_public: true }).eq('id', raw.id);
    const rawBio = await raw.client.from('profiles').update({ bio: 'Hej' }).eq('id', raw.id);
    const rawName = await raw.client.from('profiles').update({ name: 'Nytt namn' }).eq('id', raw.id);
    const rawList = await raw.client.from('collections').insert({ name: 'Publik (riktlinjer)', owner_user_id: raw.id, visibility: 'public' });
    report(
      [rawPublic, rawBio, rawName, rawList].every((r) => denied(r.error) && r.error?.message.includes('guidelines_required')),
      'riktlinjer: utan godkännande kan kontot inte publicera (profil, bio, namn, publik samling)',
      [rawPublic, rawBio, rawName, rawList].map((r) => code(r.error)).join(' '),
    );
    const rawPrivate = await raw.client.from('collections').insert({ name: 'Privat (riktlinjer)', owner_user_id: raw.id }).select('id').single();
    report(!rawPrivate.error, 'riktlinjer: utan godkännande går det att spara privat', rawPrivate.error?.message ?? '');
    const sneak = await raw.client
      .from('profiles')
      .update({ guidelines_accepted_at: new Date().toISOString(), guidelines_version: GUIDELINES_VERSION })
      .eq('id', raw.id);
    const sneaked = (await admin.from('profiles').select('guidelines_accepted_at').eq('id', raw.id).single()).data as {
      guidelines_accepted_at: string | null;
    };
    report(!sneaked.guidelines_accepted_at, 'riktlinjer: godkännandet kan inte skrivas direkt i profilen', code(sneak.error));
    const wrong = await rpc(raw.client, 'accept_guidelines', { p_version: '2000-01' });
    const accepted = await rpc(raw.client, 'accept_guidelines', { p_version: GUIDELINES_VERSION });
    const afterAccept = await raw.client.from('profiles').update({ bio: 'Hej' }).eq('id', raw.id);
    report(
      wrong === 'invalid' && accepted === 'ok' && !afterAccept.error,
      'riktlinjer: fel version nekas, rätt version godkänns och sedan går det att publicera',
      `${wrong} ${accepted} ${code(afterAccept.error)}`,
    );
    const guest = await testGuest();
    report((await rpc(guest.client, 'accept_guidelines', { p_version: GUIDELINES_VERSION })) === 'denied', 'riktlinjer: en gäst kan inte godkänna');

    // --- Ordfilter ---------------------------------------------------------------
    const [w] = await accounts(admin, 1);
    const banned = (error: { code?: string; message?: string } | null) => error?.code === '23514' && !!error.message?.includes('banned_words');
    const nameRes = await w.client.from('profiles').update({ name: 'Fuck Off' }).eq('id', w.id);
    const bioRes = await w.client.from('profiles').update({ bio: 'Jag är en h0ra' }).eq('id', w.id);
    const handleRes = await w.client.from('profiles').update({ handle: `fuckyou${randomBytes(2).toString('hex')}` }).eq('id', w.id);
    const handleCheck = await rpc(w.client, 'handle_available', { p_handle: 'motherfucker1' });
    const listName = await w.client.from('collections').insert({ name: 'Kuk', owner_user_id: w.id });
    const wishlist = await w.client
      .from('collections')
      .insert({ name: 'Önskningar (ord)', owner_user_id: w.id, kind: 'wishlist' })
      .select('id')
      .single();
    const listDesc = await w.client.from('collections').update({ description: 'för fittor' }).eq('id', wishlist.data?.id ?? '');
    const productId = ((await admin.from('products').select('id').limit(1).single()).data as { id: string }).id;
    await w.client.from('collection_items').insert({ collection_id: wishlist.data?.id, product_id: productId });
    const note = await w.client
      .from('collection_items')
      .update({ note: 'Till min neger' })
      .eq('collection_id', wishlist.data?.id ?? '')
      .eq('product_id', productId);
    report(
      banned(nameRes.error) && banned(bioRes.error) && banned(listName.error) && banned(listDesc.error) && banned(note.error),
      'ordfilter: visningsnamn, bio, samlingens namn och beskrivning och anteckningen nekas med banned_words',
      [nameRes, bioRes, listName, listDesc, note].map((r) => code(r.error)).join(' '),
    );
    report(
      handleRes.error?.code === '23514' && handleCheck === 'taken',
      'ordfilter: användarnamn med ett ord ur listan är reserverade',
      `${code(handleRes.error)} ${handleCheck}`,
    );
    const clean = await w.client.from('profiles').update({ bio: 'Slutet gott, allting gott. Fagerlund, Hora­zio?' }).eq('id', w.id);
    const cleanHandle = await rpc(w.client, 'handle_available', { p_handle: `grapes${randomBytes(2).toString('hex')}` });
    report(!clean.error && cleanHandle === 'ok', 'ordfilter: vanliga ord som liknar ord ur listan går igenom', `${code(clean.error)} ${cleanHandle}`);

    // --- Rapportera ----------------------------------------------------------------
    const [r1, r2] = await accounts(admin, 2);
    const r2List = await r2.client
      .from('collections')
      .insert({ name: 'Rapporterad (kontroll)', owner_user_id: r2.id, visibility: 'public' })
      .select('id')
      .single();
    const first = await rpc(r1.client, 'report_content', { p_type: 'profile', p_target: r2.id, p_reason: 'spam' });
    const again = await rpc(r1.client, 'report_content', { p_type: 'profile', p_target: r2.id, p_reason: 'inappropriate' });
    const otherEmpty = await rpc(r1.client, 'report_content', { p_type: 'collection', p_target: r2List.data?.id, p_reason: 'other' });
    const otherText = await rpc(r1.client, 'report_content', {
      p_type: 'collection',
      p_target: r2List.data?.id,
      p_reason: 'other',
      p_details: 'Konstig samling',
    });
    const self = await rpc(r1.client, 'report_content', { p_type: 'profile', p_target: r1.id, p_reason: 'spam' });
    const kroonaList = (
      await pg().query<{ id: string }>(`select id from public.collections where owner_is_kroona limit 1`)
    ).rows[0]?.id;
    const kroona = await rpc(r1.client, 'report_content', { p_type: 'collection', p_target: kroonaList, p_reason: 'spam' });
    const guestReport = await rpc(guest.client, 'report_content', { p_type: 'profile', p_target: r2.id, p_reason: 'spam' });
    const stored = await count(`select count(*)::int as n from public.reports where reporter_id = '${r1.id}'`);
    report(
      first === 'ok' && again === 'already' && otherEmpty === 'invalid' && otherText === 'ok' && stored === 2,
      'rapportera: en gång per mål medan den är öppen, Annat kräver text',
      `${first} ${again} ${otherEmpty} ${otherText} (${stored} rader)`,
    );
    report(
      self === 'invalid' && kroona === 'invalid' && guestReport === 'denied',
      'rapportera: inte sig själv, inte Kroonas samlingar, inte som gäst',
      `${self} ${kroona} ${guestReport}`,
    );
    const readOwn = await r1.client.from('reports').select('id');
    const readOther = await r2.client.from('reports').select('id');
    const writeDirect = await r1.client.from('reports').insert({ reporter_id: r1.id, target_type: 'profile', target_id: r2.id, reason: 'spam' });
    report(
      !!readOwn.error && !!readOther.error && !!writeDirect.error,
      'rapportera: ingen läser rapporter, inte heller rapportören, och ingen skriver direkt',
      `${code(readOwn.error)} ${code(readOther.error)} ${code(writeDirect.error)}`,
    );
    const adminList = await rpc(r1.client, 'admin_reports', { p_status: 'open' });
    report(String(adminList).startsWith('fel:42501'), 'rapportera: portalens lista kräver Kroona-admin', String(adminList).slice(0, 20));

    // Avfärda görs här, innan kontona återställs för blockeringen.
    const dismiss = await admin.rpc('admin_dismiss_reports', { p_type: 'collection', p_target: r2List.data?.id });
    const dismissed = await count(`select count(*)::int as n from public.reports where target_id = '${r2List.data?.id}' and status = 'dismissed'`);
    report(!dismiss.error && dismissed === 1, 'avfärda: målets öppna rapporter blir dismissed', dismiss.error?.message ?? String(dismissed));

    // --- Blockera -------------------------------------------------------------------
    const [a, b, c] = await accounts(admin, 3);
    await a.client.from('profiles').update({ is_public: true }).eq('id', a.id);
    await b.client.from('profiles').update({ is_public: true }).eq('id', b.id);
    const aList = await a.client
      .from('collections')
      .insert({ name: 'A:s samling (blockera)', owner_user_id: a.id, visibility: 'public' })
      .select('id')
      .single();
    await rpc(b.client, 'follow_person', { p_target: a.id });
    await rpc(a.client, 'follow_person', { p_target: b.id });
    // A:s önskelista delad med B, med en reservation; B:s delad med A.
    const aWish = await a.client.from('collections').insert({ name: 'A önskar', owner_user_id: a.id, kind: 'wishlist' }).select('id').single();
    const bWish = await b.client.from('collections').insert({ name: 'B önskar', owner_user_id: b.id, kind: 'wishlist' }).select('id').single();
    await a.client.from('collection_items').insert({ collection_id: aWish.data?.id, product_id: productId });
    const aToken = (await rpc(a.client, 'wishlist_share_link', { p_collection: aWish.data?.id })) as string;
    const bToken = (await rpc(b.client, 'wishlist_share_link', { p_collection: bWish.data?.id })) as string;
    await rpc(b.client, 'wishlist_join', { p_token: aToken });
    await rpc(a.client, 'wishlist_join', { p_token: bToken });
    await rpc(b.client, 'wishlist_reserve', { p_collection: aWish.data?.id, p_product: productId });
    const before = await count(
      `select ((select count(*) from public.follows where target_type = 'person' and ((user_id = '${a.id}' and target_id = '${b.id}') or (user_id = '${b.id}' and target_id = '${a.id}')))
        + (select count(*) from public.wishlist_members where user_id in ('${a.id}', '${b.id}') and collection_id in ('${aWish.data?.id}', '${bWish.data?.id}'))
        + (select count(*) from public.wishlist_reservations where user_id = '${b.id}'))::int as n`,
    );

    const blocked = await rpc(a.client, 'block_user', { p_target: b.id });
    const after = await count(
      `select ((select count(*) from public.follows where target_type = 'person' and ((user_id = '${a.id}' and target_id = '${b.id}') or (user_id = '${b.id}' and target_id = '${a.id}')))
        + (select count(*) from public.wishlist_members where user_id in ('${a.id}', '${b.id}') and collection_id in ('${aWish.data?.id}', '${bWish.data?.id}'))
        + (select count(*) from public.wishlist_reservations where user_id = '${b.id}')
        + (select count(*) from public.notifications where type like 'follow_%' and ((user_id = '${a.id}' and payload->>'user_id' = '${b.id}') or (user_id = '${b.id}' and payload->>'user_id' = '${a.id}')))
        + (select count(*) from public.notifications where user_id = '${b.id}' and type like 'wishlist_%'))::int as n`,
    );
    report(
      blocked === 'ok' && before === 5 && after === 0,
      'blockera: följningar, mottagare och reservationer åt båda hållen borta, utan notiser',
      `${blocked}, före ${before}, efter ${after}`,
    );
    const seesProfile = async (client: SupabaseClient, target: string) =>
      ((await client.from('profiles').select('id').eq('id', target)).data ?? []).length === 1;
    const bSeesA = await seesProfile(b.client, a.id);
    const aSeesB = await seesProfile(a.client, b.id);
    const bView = await b.client.rpc('profile_view', { p_key: a.id });
    const aView = await a.client.rpc('profile_view', { p_key: b.id });
    const bSeesList = ((await b.client.from('collections').select('id').eq('id', aList.data?.id ?? '')).data ?? []).length;
    report(
      !bSeesA && !aSeesB && bView.data === null && aView.data === null && bSeesList === 0,
      'blockera: profil, profilsida och samlingar osynliga åt båda hållen',
      `${bSeesA} ${aSeesB} ${JSON.stringify(bView.data)?.slice(0, 20)} ${bSeesList}`,
    );
    const cSeesA = await seesProfile(c.client, a.id);
    report(cSeesA, 'blockera: andra ser fortfarande profilen');
    const followAgain = await rpc(b.client, 'follow_person', { p_target: a.id });
    const followBack = await rpc(a.client, 'follow_person', { p_target: b.id });
    const directFollow = await b.client.from('follows').insert({ user_id: b.id, target_type: 'person', target_id: a.id });
    report(
      followAgain === 'invalid' && followBack === 'invalid' && !!directFollow.error,
      'blockera: ingen kan följa eller be om att följa åt något håll',
      `${followAgain} ${followBack} ${code(directFollow.error)}`,
    );
    const joinA = (await rpc(b.client, 'wishlist_join', { p_token: aToken })) as { status: string } | string;
    const joinB = (await rpc(a.client, 'wishlist_join', { p_token: bToken })) as { status: string } | string;
    report(
      typeof joinA === 'object' && joinA.status === 'invalid' && typeof joinB === 'object' && joinB.status === 'invalid',
      'blockera: länken till den andras önskelista svarar invalid',
      `${JSON.stringify(joinA)} ${JSON.stringify(joinB)}`,
    );
    const aBlocks = ((await a.client.rpc('blocked_list')).data ?? []) as { user_id: string }[];
    const bBlocks = (await b.client.from('blocks').select('blocker_id')).data ?? [];
    report(
      aBlocks.length === 1 && aBlocks[0].user_id === b.id && bBlocks.length === 0,
      'blockera: den som blockerar ser listan, den blockerade ser ingenting',
    );
    const writeBlock = await b.client.from('blocks').insert({ blocker_id: b.id, blocked_id: c.id });
    report(!!writeBlock.error, 'blockera: kan inte skrivas direkt i tabellen', code(writeBlock.error));
    const unblocked = await rpc(a.client, 'unblock_user', { p_target: b.id });
    const followsAfter = await count(
      `select count(*)::int as n from public.follows where target_type = 'person' and user_id in ('${a.id}', '${b.id}') and target_id in ('${a.id}', '${b.id}')`,
    );
    report(
      unblocked === 'ok' && (await seesProfile(b.client, a.id)) && followsAfter === 0,
      'häv blockering: profilen syns igen, följningarna kommer inte tillbaka',
      `${unblocked}, följningar ${followsAfter}`,
    );
    report((await rpc(guest.client, 'block_user', { p_target: a.id })) === 'denied', 'blockera: en gäst kan inte blockera');

    // --- Dölj -------------------------------------------------------------------------
    const [h, viewer] = await accounts(admin, 2);
    await h.client.from('profiles').update({ is_public: true, bio: 'Min bio (dölj)', name: 'Hedda Dold' }).eq('id', h.id);
    const hList = await h.client
      .from('collections')
      .insert({ name: 'Dold samling (kontroll)', owner_user_id: h.id, visibility: 'public' })
      .select('id')
      .single();
    await rpc(viewer.client, 'report_content', { p_type: 'profile', p_target: h.id, p_reason: 'inappropriate' });
    const hideBio = await admin.rpc('admin_hide_profile_part', { p_user: h.id, p_part: 'bio' });
    const hideName = await admin.rpc('admin_hide_profile_part', { p_user: h.id, p_part: 'name' });
    const hideList = await admin.rpc('admin_hide_collection', { p_collection: hList.data?.id });
    const seen = (await viewer.client.from('profiles').select('name, bio').eq('id', h.id).single()).data as {
      name: string;
      bio: string | null;
    } | null;
    const seenView = (await viewer.client.rpc('profile_view', { p_key: h.id })).data as { bio: string | null; collections: number } | null;
    const viewerList = ((await viewer.client.from('collections').select('id').eq('id', hList.data?.id ?? '')).data ?? []).length;
    report(
      !hideBio.error && !hideName.error && !hideList.error && seen?.bio === null && seen?.name === 'Användare' && seenView?.bio === null && seenView?.collections === 0 && viewerList === 0,
      'dölj: andra ser inte bion, namnet blir "Användare" och samlingen är borta',
      `${hideBio.error?.message ?? ''}${hideName.error?.message ?? ''}${hideList.error?.message ?? ''} ${JSON.stringify(seen)} ${viewerList}`,
    );
    const own = ((await h.client.rpc('own_hidden_content')).data ?? []) as { part: string; value: string }[];
    const ownList = ((await h.client.from('collections').select('id, hidden_by_kroona_at').eq('id', hList.data?.id ?? '')).data ?? []).length;
    const hNotes = await count(`select count(*)::int as n from public.notifications where user_id = '${h.id}' and type = 'moderation_hidden'`);
    report(
      own.some((o) => o.part === 'bio' && o.value === 'Min bio (dölj)') && own.some((o) => o.part === 'name' && o.value === 'Hedda Dold') && ownList === 1 && hNotes === 3,
      'dölj: ägaren ser sitt dolda innehåll och sin samling och får en notis per del',
      `${JSON.stringify(own)} ${ownList} notiser ${hNotes}`,
    );
    const viewerHidden = ((await viewer.client.rpc('own_hidden_content')).data ?? []) as unknown[];
    report(viewerHidden.length === 0, 'dölj: ingen annan läser det dolda');
    const actioned = await count(`select count(*)::int as n from public.reports where target_id = '${h.id}' and status = 'actioned'`);
    report(actioned === 1, 'dölj: målets öppna rapporter blir actioned', String(actioned));
    const unhideSelf = await h.client.from('collections').update({ hidden_by_kroona_at: null }).eq('id', hList.data?.id ?? '');
    const stillHidden = await count(`select count(*)::int as n from public.collections where id = '${hList.data?.id}' and hidden_by_kroona_at is not null`);
    report(stillHidden === 1, 'dölj: ägaren kan inte visa sin samling igen själv', code(unhideSelf.error));
    await h.client.from('profiles').update({ bio: 'Ny bio' }).eq('id', h.id);
    const flags = (await admin.from('profiles').select('bio_hidden_at, name_hidden_at').eq('id', h.id).single()).data as {
      bio_hidden_at: string | null;
      name_hidden_at: string | null;
    };
    const left = ((await h.client.rpc('own_hidden_content')).data ?? []) as { part: string }[];
    report(
      flags.bio_hidden_at === null && flags.name_hidden_at !== null && left.length === 1 && left[0].part === 'name',
      'dölj: ändrar ägaren den dolda delen försvinner flaggan för just den',
      JSON.stringify(flags),
    );
    await admin.rpc('admin_show_collection', { p_collection: hList.data?.id });
    const shown = ((await viewer.client.from('collections').select('id').eq('id', hList.data?.id ?? '')).data ?? []).length;
    report(shown === 1, 'dölj: Visa igen gör samlingen synlig');
  } finally {
    await pg().query(`delete from public.reports where reporter_id = any($1::uuid[]) or target_id = any($1::uuid[])`, [ids]).catch(() => undefined);
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }
}

/**
 * Brief 145b: en dold profilbild flyttas till den privata bucketen moderation
 * (Edge Function moderate-image), så att den publika adressen ger 404. Visa
 * igen flyttar tillbaka den. Hoppas över före migrationen eller deployen.
 */
async function checkHiddenImagesInDb(admin: SupabaseClient) {
  const bucket = await admin.storage.getBucket('moderation');
  if (bucket.error || !bucket.data) {
    console.log('⚠️  dolda bilder: INTE KONTROLLERAT (kör migrationen 20261222170000_moderation_images)');
    return;
  }
  const moderate = async (action: 'hide' | 'show', user: string, part: 'avatar' | 'cover') => {
    const res = await fetch(`${env.url}/functions/v1/moderate-image`, {
      method: 'POST',
      headers: { apikey: env.secretKey, Authorization: `Bearer ${env.secretKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, user, part }),
    });
    return { status: res.status, body: (await res.json().catch(() => null)) as { ok?: boolean; path?: string; error?: string } | null };
  };
  const probe = await moderate('hide', '00000000-0000-0000-0000-000000000000', 'avatar');
  if (probe.status === 404 && !probe.body?.error?.includes('Profilen')) {
    console.log('⚠️  dolda bilder: INTE KONTROLLERAT (deploya Edge Function moderate-image)');
    return;
  }
  const paths: string[] = [];
  try {
    const [owner, viewer] = await accounts(admin, 2);
    const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
    const setAvatar = async () => {
      const path = `${owner.id}/${Date.now()}.jpg`;
      paths.push(path);
      prepResult('dolda bilder: ägaren laddar upp en bild', await owner.client.storage.from('avatars').upload(path, jpeg, { contentType: 'image/jpeg' }));
      const url = owner.client.storage.from('avatars').getPublicUrl(path).data.publicUrl;
      prepResult('dolda bilder: bilden blir profilbild', await owner.client.from('profiles').update({ avatar_url: url }).eq('id', owner.id));
      return { path, url };
    };
    const inBucket = async (name: string, path: string) => {
      const slash = path.lastIndexOf('/');
      const { data } = await admin.storage.from(name).list(path.slice(0, slash), { search: path.slice(slash + 1) });
      return (data ?? []).some((f) => f.name === path.slice(slash + 1));
    };
    // Unik fråga, så att en cachad kopia aldrig svarar i stället för Storage.
    const publicStatus = async (url: string) => (await fetch(`${url}?verify=${randomBytes(4).toString('hex')}`)).status;
    const avatarUrl = async () =>
      ((await admin.from('profiles').select('avatar_url').eq('id', owner.id).single()).data as { avatar_url: string | null }).avatar_url;

    const first = await setAvatar();
    const before = await publicStatus(first.url);
    const hidden = await moderate('hide', owner.id, 'avatar');
    const after = await publicStatus(first.url);
    report(
      before === 200 && hidden.status === 200 && hidden.body?.path === first.path && after !== 200 &&
        !(await inBucket('avatars', first.path)) && (await inBucket('moderation', first.path)) && (await avatarUrl()) === null,
      'dölj bild: filen flyttas till moderation och den publika adressen svarar inte längre',
      `före ${before}, dölj ${hidden.status} ${hidden.body?.error ?? ''}, efter ${after}`,
    );

    const own = ((await owner.client.rpc('own_hidden_content')).data ?? []) as { part: string; storage_path: string | null }[];
    const ownSigned = await owner.client.storage.from('moderation').createSignedUrl(first.path, 60);
    const ownStatus = ownSigned.data ? (await fetch(ownSigned.data.signedUrl)).status : 0;
    const viewerSigned = await viewer.client.storage.from('moderation').createSignedUrl(first.path, 60);
    report(
      own.some((o) => o.part === 'avatar' && o.storage_path === first.path) && ownStatus === 200 && !viewerSigned.data,
      'dölj bild: ägaren ser sitt original via signerad adress, andra får ingen',
      `ägaren ${ownStatus}, andra ${viewerSigned.error?.message ?? 'fick en adress'}`,
    );
    await owner.client.storage.from('moderation').remove([first.path]);
    report(await inBucket('moderation', first.path), 'dölj bild: ägaren kan inte ta bort den dolda filen medan den är dold');
    const upload = await owner.client.storage.from('moderation').upload(`${owner.id}/egen.jpg`, jpeg, { contentType: 'image/jpeg' });
    report(!!upload.error, 'dölj bild: ingen laddar upp i moderation', upload.error?.message ?? 'accepterades');

    const shown = await moderate('show', owner.id, 'avatar');
    report(
      shown.status === 200 && (await publicStatus(first.url)) === 200 && (await avatarUrl()) === first.url &&
        !(await inBucket('moderation', first.path)),
      'visa igen: filen flyttas tillbaka och adressen fungerar igen',
      `${shown.status} ${shown.body?.error ?? ''}`,
    );

    // Ägaren byter en dold bild: den dolda filen får tas bort (appen gör det).
    const hiddenAgain = await moderate('hide', owner.id, 'avatar');
    prep('dolda bilder: bilden döljs igen', hiddenAgain.status === 200, `${hiddenAgain.status} ${hiddenAgain.body?.error ?? ''}`);
    await setAvatar();
    const removedHidden = await owner.client.storage.from('moderation').remove([first.path]);
    prepResult('dolda bilder: ägaren tar bort den dolda filen', removedHidden);
    report(!(await inBucket('moderation', first.path)), 'byter ägaren bilden får den dolda filen tas bort');

    // Visa igen för text.
    prepResult('dolda bilder: ägaren skriver en bio', await owner.client.from('profiles').update({ bio: 'Bio som visas igen' }).eq('id', owner.id));
    prepResult('dolda bilder: admin döljer bion', await admin.rpc('admin_hide_profile_part', { p_user: owner.id, p_part: 'bio' }));
    const showBio = await admin.rpc('admin_show_profile_part', { p_user: owner.id, p_part: 'bio' });
    // Via profile_view, som andra läser profiler genom: raden i profiles syns inte för andra när profilen är privat.
    const bio = ((await viewer.client.rpc('profile_view', { p_key: owner.id })).data as { bio: string | null } | null)?.bio;
    report(showBio.data === 'ok' && bio === 'Bio som visas igen', 'visa igen: bion syns igen för andra', `${showBio.data ?? showBio.error?.message} ${bio}`);
  } finally {
    for (const name of ['avatars', 'moderation']) await admin.storage.from(name).remove(paths).catch(() => undefined);
  }
}

/**
 * Profilbilder (brief 133): bara riktiga konton, bara i den egna mappen.
 * Innan migrationen avatars är körd finns ingen bucket; då syns det i utskriften
 * och kontrollen hoppas över (den räknas inte som godkänd).
 */
/**
 * Pausa ett konto (brief 149): andra ser inte profilen, samlingarna eller
 * länken, mottagare behåller listan, den pausade kan inte publicera, följa,
 * godkänna, dela, gå med eller reservera, men kan allt annat. Bara Kroona-admin
 * pausar, aldrig sig själv eller en annan admin. Efter hävd paus är allt som förut.
 */
async function checkAccountPausesInDb(admin: SupabaseClient) {
  if (!(await tableExists('private.account_pauses'))) {
    console.log('⚠️  pausa konto: INTE KONTROLLERAT (kör migrationen 20261223100000_account_pauses)');
    return;
  }
  const [a, b, c, d] = await accounts(admin, 4);
  const anon = createClient(env.url, env.anonKey, noSession);
  const rpc = async (client: SupabaseClient, fn: string, args: Record<string, unknown> = {}) => {
    const res = await client.rpc(fn, args);
    return res.error ? `fel:${res.error.code}:${res.error.message}` : res.data;
  };
  const code = (error: { code?: string; message?: string } | null) => (error ? `${error.code}:${error.message}` : 'accepterades');
  const isPaused = (error: { code?: string; message?: string } | null) => error?.code === '42501' && !!error.message?.includes('account_paused');
  const pausedText = (v: unknown) => typeof v === 'string' && v.startsWith('fel:42501:account_paused');
  const sees = async (client: SupabaseClient, table: string, id: string) =>
    ((await client.from(table).select('id').eq('id', id)).data ?? []).length === 1;
  const view = async (client: SupabaseClient, key: string) =>
    (await client.rpc('profile_view', { p_key: key })).data as { followers: number } | null;
  const listTotal = async (client: SupabaseClient, slug: string) =>
    ((await client.rpc('list_products', { params: { collection: slug, limit: 1 } })).data as { total: number } | null)?.total ?? -1;
  const summaries = async (client: SupabaseClient, slug: string) =>
    ((await client.rpc('collection_summaries', { slugs: [slug] })).data as { count: number }[] | null) ?? [];
  const requestCount = async (requester: string, target: string) =>
    count(`select count(*)::int as n from public.follow_requests where requester_id = '${requester}' and target_id = '${target}'`);
  const follows = async (follower: string, target: string) =>
    count(`select count(*)::int as n from public.follows where user_id = '${follower}' and target_type = 'person' and target_id = '${target}'`);

  try {
    // Två produkter som appen visar (private.product_list): Testbutikens är dolda
    // och räknas aldrig i list_products eller collection_summaries.
    const listed = (await pg().query<{ id: string }>(`select id from private.product_list order by id limit 2`)).rows;
    if (listed.length < 2) throw new Error('pausa: färre än två synliga produkter');
    const [productId, product2] = listed.map((r) => r.id);

    // --- Före pausen ----------------------------------------------------------------
    // A: publik, en publik samling med en produkt, en delad önskelista (B är
    // mottagare och har reserverat), en privat önskelista. A följer B och har
    // bett att få följa C (privat). D har bett att få följa A. A är mottagare av
    // C:s önskelista och har reserverat där.
    prepResult('pausa: A blir publik', await a.client.from('profiles').update({ is_public: true }).eq('id', a.id));
    prepResult('pausa: B blir publik', await b.client.from('profiles').update({ is_public: true }).eq('id', b.id));
    const list = prepResult(
      'pausa: A:s publika samling skapas',
      await a.client
        .from('collections')
        .insert({ name: 'A:s publika samling (paus)', owner_user_id: a.id, visibility: 'public' })
        .select('id, slug')
        .single(),
    );
    const listId = list.data?.id ?? '';
    const listSlug = list.data?.slug ?? '';
    prepResult('pausa: en produkt i A:s samling', await a.client.from('collection_items').insert({ collection_id: listId, product_id: productId }));
    const wish = prepResult(
      'pausa: A:s önskelista skapas',
      await a.client.from('collections').insert({ name: 'A önskar (paus)', owner_user_id: a.id, kind: 'wishlist' }).select('id').single(),
    );
    const wishId = wish.data?.id ?? '';
    prepResult('pausa: en produkt i A:s önskelista', await a.client.from('collection_items').insert({ collection_id: wishId, product_id: productId }));
    const token = (await rpc(a.client, 'wishlist_share_link', { p_collection: wishId })) as string;
    prepStatus('pausa: B går med i A:s önskelista', ((await rpc(b.client, 'wishlist_join', { p_token: token })) as { status?: string })?.status, 'joined', 'already');
    prepStatus('pausa: B reserverar i A:s önskelista', await rpc(b.client, 'wishlist_reserve', { p_collection: wishId, p_product: productId }), 'ok');
    const wish2 = prepResult(
      'pausa: A:s andra önskelista skapas',
      await a.client.from('collections').insert({ name: 'A:s andra (paus)', owner_user_id: a.id, kind: 'wishlist' }).select('id').single(),
    );
    const cWish = prepResult(
      'pausa: C:s önskelista skapas',
      await c.client.from('collections').insert({ name: 'C önskar (paus)', owner_user_id: c.id, kind: 'wishlist' }).select('id').single(),
    );
    const cWishId = cWish.data?.id ?? '';
    prepResult(
      'pausa: två produkter i C:s önskelista',
      await c.client.from('collection_items').insert([
        { collection_id: cWishId, product_id: productId },
        { collection_id: cWishId, product_id: product2 },
      ]),
    );
    const cToken = (await rpc(c.client, 'wishlist_share_link', { p_collection: cWishId })) as string;
    prepStatus('pausa: A går med i C:s önskelista', ((await rpc(a.client, 'wishlist_join', { p_token: cToken })) as { status?: string })?.status, 'joined', 'already');
    prepStatus('pausa: A reserverar i C:s önskelista', await rpc(a.client, 'wishlist_reserve', { p_collection: cWishId, p_product: productId }), 'ok');
    const cWish2 = prepResult(
      'pausa: C:s andra önskelista skapas',
      await c.client.from('collections').insert({ name: 'C:s andra (paus)', owner_user_id: c.id, kind: 'wishlist' }).select('id').single(),
    );
    const cToken2 = (await rpc(c.client, 'wishlist_share_link', { p_collection: cWish2.data?.id })) as string;
    prep('pausa: C:s andra önskelista får en länk', typeof cToken2 === 'string' && !cToken2.startsWith('fel'), String(cToken2));
    prepStatus('pausa: A följer B', await rpc(a.client, 'follow_person', { p_target: b.id }), 'ok', 'already');
    prepStatus('pausa: B följer A', await rpc(b.client, 'follow_person', { p_target: a.id }), 'ok', 'already');
    const aRequested = await rpc(a.client, 'follow_person', { p_target: c.id });
    await pg().query(`insert into public.follow_requests (requester_id, target_id) values ($1, $2)`, [d.id, a.id]);
    const report1 = await rpc(b.client, 'report_content', { p_type: 'profile', p_target: a.id, p_reason: 'spam' });
    report(
      aRequested === 'requested' && report1 === 'ok' && typeof token === 'string' && typeof cToken === 'string',
      'pausa: förberedelsen (samling, delad lista, förfrågan, rapport) gick igenom',
      `${aRequested} ${report1}`,
    );

    // --- Bara Kroona-admin ----------------------------------------------------------
    await pg().query(`update public.profiles set is_kroona_admin = true where id = $1`, [d.id]);
    const notAdmin = await rpc(b.client, 'admin_pause_account', { p_user: a.id });
    const notAdminList = await rpc(b.client, 'admin_paused_accounts');
    const notAdminResume = await rpc(b.client, 'admin_resume_account', { p_user: a.id });
    const anonState = await anon.rpc('account_pause_state');
    report(
      [notAdmin, notAdminList, notAdminResume].every((v) => String(v).startsWith('fel:42501')) && !!anonState.error,
      'pausa: vanliga användare och anon når inte portalens funktioner eller läget',
      [notAdmin, notAdminList, notAdminResume].map((v) => String(v).slice(0, 9)).join(' '),
    );
    const self = await rpc(d.client, 'admin_pause_account', { p_user: d.id });
    await pg().query(`update public.profiles set is_kroona_admin = true where id = $1`, [c.id]);
    const otherAdmin = await rpc(d.client, 'admin_pause_account', { p_user: c.id });
    await pg().query(`update public.profiles set is_kroona_admin = false where id = $1`, [c.id]);
    report(
      String(self).startsWith('fel:42501') && String(otherAdmin).startsWith('fel:42501') &&
        (await count(`select count(*)::int as n from private.account_pauses where user_id in ('${c.id}', '${d.id}')`)) === 0,
      'pausa: en admin kan inte pausa sig själv eller en annan admin',
      `${String(self).slice(0, 40)} · ${String(otherAdmin).slice(0, 40)}`,
    );

    // --- Pausa från rapporten -------------------------------------------------------
    const paused = await rpc(d.client, 'admin_pause_account', {
      p_user: a.id,
      p_note: 'Spam i bion (kontroll)',
      p_report_type: 'profile',
      p_report_target: a.id,
    });
    const again = await rpc(d.client, 'admin_pause_account', { p_user: a.id });
    report(
      paused === 'ok' && again === 'already' &&
        (await count(`select count(*)::int as n from private.account_pauses where user_id = '${a.id}' and lifted_at is null`)) === 1,
      'pausa: admin pausar, högst en aktiv paus',
      `${paused} ${again}`,
    );
    report(
      (await count(`select count(*)::int as n from public.reports where target_id = '${a.id}' and status = 'actioned'`)) === 1 &&
        (await count(`select count(*)::int as n from public.notifications where user_id = '${a.id}' and type = 'account_paused'`)) === 1,
      'pausa: rapportens öppna rapporter blir åtgärdade och personen får en notis',
    );
    const pausedList = (await rpc(d.client, 'admin_paused_accounts')) as { user_id: string; note: string }[];
    report(
      Array.isArray(pausedList) && pausedList.some((p) => p.user_id === a.id && p.note === 'Spam i bion (kontroll)'),
      'pausa: portalens lista visar kontot med anteckningen',
    );
    const own = (await rpc(a.client, 'account_pause_state')) as Record<string, unknown>;
    report(
      own?.paused === true && !!own.since && !('note' in own) && !('by_name' in own),
      'pausa: personen läser sitt eget läge (pausad, sedan när), aldrig anteckningen eller vem',
      JSON.stringify(own),
    );
    const otherState = (await rpc(b.client, 'account_pause_state')) as Record<string, unknown>;
    report(otherState?.paused === false, 'pausa: andra är inte pausade', JSON.stringify(otherState));

    // --- Andra ser inte A ----------------------------------------------------------------
    report(
      !(await sees(b.client, 'profiles', a.id)) && !(await sees(anon, 'profiles', a.id)) && (await sees(a.client, 'profiles', a.id)),
      'pausa: profilen syns inte för andra (följare och anon), men för personen själv',
    );
    report(
      (await view(b.client, a.id)) === null && (await view(a.client, a.id)) !== null,
      'pausa: profildetaljen svarar som en profil som inte finns, utom för personen själv',
    );
    report(
      !(await sees(b.client, 'collections', listId)) && !(await sees(anon, 'collections', listId)) && (await sees(a.client, 'collections', listId)),
      'pausa: den publika samlingen syns inte för andra, men för ägaren',
    );
    const ownTotal = await listTotal(a.client, listSlug);
    const otherTotal = await listTotal(b.client, listSlug);
    const ownSummary = await summaries(a.client, listSlug);
    const otherSummary = await summaries(anon, listSlug);
    report(
      ownTotal === 1 && otherTotal === 0 && ownSummary[0]?.count === 1 && otherSummary.length === 0,
      'pausa: samlingens produkter (list_products, collection_summaries) syns för ägaren men inte för andra',
      `ägaren ${ownTotal}/${ownSummary[0]?.count} andra ${otherTotal}/${otherSummary.length}`,
    );
    const shared = await anon.rpc('shared_wishlist', { p_token: token });
    const joinPaused = (await rpc(c.client, 'wishlist_join', { p_token: token })) as { status: string };
    report(
      !shared.error && shared.data === null && joinPaused?.status === 'invalid',
      'pausa: länken till önskelistan svarar som ogiltig (webben och appen)',
      `${JSON.stringify(shared.data)?.slice(0, 20)} ${joinPaused?.status}`,
    );
    const bSeesWish = await sees(b.client, 'collections', wishId);
    const bItems = ((await b.client.from('collection_items').select('product_id').eq('collection_id', wishId)).data ?? []).length;
    const bState = ((await b.client.rpc('wishlist_state', { p_collection: wishId })).data ?? []) as { reserved_by_me: number }[];
    const bShared = ((await b.client.rpc('wishlists_shared_with_me')).data ?? []) as { collection_id: string }[];
    report(
      bSeesWish && bItems === 1 && bState[0]?.reserved_by_me === 1 && bShared.some((r) => r.collection_id === wishId),
      'pausa: mottagaren har kvar listan, produkterna och sin reservation',
      `${bSeesWish} ${bItems} ${bState[0]?.reserved_by_me} ${bShared.length}`,
    );
    const bView = await view(c.client, b.id);
    const bFollowers = ((await b.client.rpc('followers_list')).data ?? []) as { user_id: string }[];
    report(
      bView?.followers === 0 && !bFollowers.some((f) => f.user_id === a.id) && (await follows(a.id, b.id)) === 1,
      'pausa: följningen ligger kvar men räknas och visas inte',
      `${bView?.followers} ${bFollowers.length}`,
    );
    const followA = await rpc(b.client, 'unfollow_person', { p_target: a.id }).then(() => rpc(b.client, 'follow_person', { p_target: a.id }));
    const directFollow = await c.client.from('follows').insert({ user_id: c.id, target_type: 'person', target_id: a.id });
    report(
      followA === 'invalid' && denied(directFollow.error),
      'pausa: andra kan inte följa den pausade',
      `${followA} ${code(directFollow.error)}`,
    );

    // --- Förfrågan från A till C (privat) -----------------------------------------------
    const cRequests = ((await c.client.rpc('follow_requests_list')).data ?? []) as { user_id: string }[];
    const cCount = await rpc(c.client, 'follow_requests_count');
    const approveA = await rpc(c.client, 'approve_follow_request', { p_requester: a.id });
    report(
      !cRequests.some((r) => r.user_id === a.id) && cCount === 0 && approveA === 'invalid' && (await requestCount(a.id, c.id)) === 1,
      'pausa: förfrågan från den pausade syns och räknas inte, godkänn svarar invalid och den ligger kvar',
      `${cRequests.length} ${cCount} ${approveA}`,
    );
    const cPublic = await c.client.from('profiles').update({ is_public: true }).eq('id', c.id);
    report(
      !cPublic.error && (await requestCount(a.id, c.id)) === 1 && (await follows(a.id, c.id)) === 0,
      'pausa: när någon gör profilen publik hoppas den pausades förfrågan över och ligger kvar',
      code(cPublic.error),
    );

    // --- Det A inte kan --------------------------------------------------------------
    await pg().query(`update public.profiles set is_public = false where id = $1`, [a.id]);
    const changes = [
      await a.client.from('profiles').update({ is_public: true }).eq('id', a.id),
      await a.client.from('profiles').update({ name: 'Nytt namn' }).eq('id', a.id),
      await a.client.from('profiles').update({ handle: `paus${randomBytes(3).toString('hex')}` }).eq('id', a.id),
      await a.client.from('profiles').update({ bio: 'Ny bio' }).eq('id', a.id),
      await a.client.from('profiles').update({ social: { instagram: 'kroonatest' } }).eq('id', a.id),
      await a.client.from('profiles').update({ avatar_url: 'https://example.invalid/a.jpg' }).eq('id', a.id),
      await a.client.from('profiles').update({ cover_url: 'https://example.invalid/c.jpg' }).eq('id', a.id),
      await a.client.from('collections').insert({ name: 'Publik under paus', owner_user_id: a.id, visibility: 'public' }),
    ];
    const priv = await a.client.from('collections').insert({ name: 'Privat under paus', owner_user_id: a.id }).select('id').single();
    const makePublic = await a.client.from('collections').update({ visibility: 'public' }).eq('id', priv.data?.id ?? '');
    report(
      [...changes, makePublic].every((r) => isPaused(r.error)),
      'pausa: profil (publik, namn, användarnamn, bio, kanaler, bilder) och publik samling nekas med account_paused',
      [...changes, makePublic].map((r) => r.error?.message ?? 'accepterades').join(' '),
    );
    const followC = await rpc(a.client, 'follow_person', { p_target: b.id });
    const directOwn = await a.client.from('follows').insert({ user_id: a.id, target_type: 'person', target_id: c.id });
    const approveD = await rpc(a.client, 'approve_follow_request', { p_requester: d.id });
    report(
      followC === 'paused' && isPaused(directOwn.error) && approveD === 'paused' && (await requestCount(d.id, a.id)) === 1,
      'pausa: följa (funktionen och direkt), godkänna följare: paused eller account_paused',
      `${followC} ${code(directOwn.error)} ${approveD}`,
    );
    const share = await rpc(a.client, 'wishlist_share_link', { p_collection: wish2.data?.id });
    const rotate = await rpc(a.client, 'wishlist_rotate_link', { p_collection: wishId });
    const join = (await rpc(a.client, 'wishlist_join', { p_token: cToken2 })) as { status: string };
    const reserve = await rpc(a.client, 'wishlist_reserve', { p_collection: cWishId, p_product: product2 });
    report(
      pausedText(share) && pausedText(rotate) && join?.status === 'paused' && reserve === 'paused' &&
        (await count(`select count(*)::int as n from public.wishlist_links where collection_id = '${wishId}' and revoked_at is null`)) === 1,
      'pausa: dela, ny länk, gå med och reservera nekas',
      `${String(share).slice(0, 30)} ${String(rotate).slice(0, 30)} ${join?.status} ${reserve}`,
    );

    // --- Det A kan -----------------------------------------------------------------
    const save = await a.client.from('saved_products').insert({ user_id: a.id, product_id: productId });
    const privList = await a.client.from('collections').insert({ name: 'Privat lista (paus)', owner_user_id: a.id }).select('id').single();
    const addItem = await a.client.from('collection_items').insert({ collection_id: privList.data?.id, product_id: productId });
    const unreserve = await rpc(a.client, 'wishlist_unreserve', { p_collection: cWishId, p_product: productId });
    const browse = await a.client.rpc('list_products', { params: { category: 'hem-inredning', limit: 1 } });
    const myProfile = await a.client.from('profiles').select('id').eq('id', a.id);
    const removeFollower = await rpc(a.client, 'remove_follower', { p_user: b.id });
    report(
      !save.error && !privList.error && !addItem.error && !String(unreserve).startsWith('fel') && !browse.error &&
        (myProfile.data ?? []).length === 1 && removeFollower === 'invalid' &&
        (await count(`select count(*)::int as n from public.wishlist_reservations where user_id = '${a.id}'`)) === 0,
      'pausa: spara, privata listor, ångra egen reservation, bläddra och läsa sin profil går',
      [code(save.error), code(privList.error), code(addItem.error), String(unreserve).slice(0, 20), code(browse.error)].join(' '),
    );

    // --- Häv pausen --------------------------------------------------------------------
    const resumed = await rpc(d.client, 'admin_resume_account', { p_user: a.id });
    const resumedAgain = await rpc(d.client, 'admin_resume_account', { p_user: a.id });
    report(
      resumed === 'ok' && resumedAgain === 'not_paused' &&
        (await count(`select count(*)::int as n from public.notifications where user_id = '${a.id}' and type = 'account_resumed'`)) === 1 &&
        (await count(`select count(*)::int as n from private.account_pauses where user_id = '${a.id}' and lifted_at is not null`)) === 1,
      'häv pausen: personen får en notis och raden ligger kvar som historik',
      `${resumed} ${resumedAgain}`,
    );
    await pg().query(`update public.profiles set is_public = true where id = $1`, [a.id]);
    const sharedAfter = await anon.rpc('shared_wishlist', { p_token: token });
    report(
      (await sees(b.client, 'profiles', a.id)) && (await view(b.client, a.id)) !== null && (await sees(anon, 'collections', listId)) &&
        (await listTotal(anon, listSlug)) === 1 && sharedAfter.data !== null && (await view(c.client, b.id))?.followers === 1,
      'häv pausen: profil, samling, produkter, länk och följarsiffra som förut',
    );
    const cRequestsAfter = ((await c.client.rpc('follow_requests_list')).data ?? []) as { user_id: string }[];
    const bioAfter = await a.client.from('profiles').update({ bio: 'Tillbaka' }).eq('id', a.id);
    const followAfter = await rpc(b.client, 'follow_person', { p_target: a.id });
    const shareAfter = await rpc(a.client, 'wishlist_share_link', { p_collection: wish2.data?.id });
    report(
      cRequestsAfter.some((r) => r.user_id === a.id) && !bioAfter.error && followAfter === 'ok' && typeof shareAfter === 'string' && !String(shareAfter).startsWith('fel'),
      'häv pausen: förfrågan syns igen, och personen kan publicera och dela, andra kan följa',
      `${cRequestsAfter.length} ${code(bioAfter.error)} ${followAfter}`,
    );
  } finally {
    await pg().query(`update public.profiles set is_kroona_admin = false where id = any($1::uuid[])`, [[c.id, d.id]]);
    await pg().query(`delete from private.account_pauses where user_id = any($1::uuid[])`, [[a.id, b.id, c.id, d.id]]);
  }
}

async function checkAvatarStorage(admin: SupabaseClient) {
  const bucket = await admin.storage.getBucket('avatars');
  if (bucket.error) {
    console.log('⚠️  profilbilder: INTE KONTROLLERAT, bucketen avatars saknas (kör migrationen 20261215200000_avatars)');
    return;
  }
  report(bucket.data.public, 'profilbilder: bucketen är publik');
  const paths: string[] = [];
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const upload = (client: SupabaseClient, folder: string) => {
    const path = `${folder}/${randomBytes(4).toString('hex')}.jpg`;
    paths.push(path);
    return client.storage.from('avatars').upload(path, jpeg, { contentType: 'image/jpeg' });
  };
  try {
    const [owner, other] = await accounts(admin, 2);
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
      const deleteBody = (await res.clone().json().catch(() => null)) as { apple?: string } | null;
      if (deleteBody?.apple !== undefined) {
        report(deleteBody.apple === 'none', `delete-account svarar apple: none för ${kind} utan Apple`, deleteBody.apple);
      }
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

/**
 * Apple-token (brief 147): tabellen och funktionerna är stängda för klienter,
 * raden försvinner med användaren, och Edge Function apple-token nekar anrop
 * utan användare och gäster. En påhittad kod på ett testkonto med en påhittad
 * Apple-identitet ska ge invalid_grant från Apple (rätt nyckel) och inget
 * sparat; invalid_client betyder att Key ID, Team ID eller nyckeln är fel.
 * Testkontot tas alltid bort (finally).
 */
async function checkAppleTokens(admin: SupabaseClient) {
  const exists = await count(`select count(*)::int as n from pg_class where oid = to_regclass('private.apple_tokens')`);
  if (!exists) {
    console.log('⚠️  Apple-token: INTE KONTROLLERAT (kör migrationen 20261222180000_apple_tokens)');
    return;
  }

  // 1. Klienterna når varken tabellen eller funktionerna.
  const privileges = await pg().query<{ role: string; open: boolean }>(
    `select r.role,
            has_table_privilege(r.role, 'private.apple_tokens', 'select, insert, update, delete')
            or has_function_privilege(r.role, 'public.save_apple_token(uuid, text)', 'execute')
            or has_function_privilege(r.role, 'public.get_apple_token(uuid)', 'execute') as open
       from (values ('anon'), ('authenticated')) as r(role)`,
  );
  const open = privileges.rows.filter((r) => r.open).map((r) => r.role);
  report(open.length === 0, 'Apple-token: anon och authenticated når varken tabellen eller funktionerna', open.join(', ') || 'stängt');
  const [account] = await accounts(admin, 1);
  const anon = createClient(env.url, env.anonKey, noSession);
  const calls = [
    await anon.rpc('get_apple_token', { p_user: account.id }),
    await anon.rpc('save_apple_token', { p_user: account.id, p_token: 'x' }),
    await account.client.rpc('get_apple_token', { p_user: account.id }),
    await account.client.rpc('save_apple_token', { p_user: account.id, p_token: 'x' }),
  ];
  report(
    calls.every((c) => c.error && c.data == null),
    'Apple-token: anon och en inloggad användare kan inte anropa funktionerna via API:t',
    calls.map((c) => c.error?.code ?? 'accepterades').join(', '),
  );

  const tokenRows = (userId: string) => count(`select count(*)::int as n from private.apple_tokens where user_id = '${userId}'`);
  const ids: string[] = [];
  try {
    // 2. Raden försvinner med användaren (on delete cascade).
    const plain = await createTestUser(admin, 'apple-cascade');
    ids.push(plain.id);
    const saved = await admin.rpc('save_apple_token', { p_user: plain.id, p_token: 'verify-not-a-real-token' });
    const saved2 = await admin.rpc('save_apple_token', { p_user: plain.id, p_token: 'verify-not-a-real-token-2' });
    const stored = await admin.rpc('get_apple_token', { p_user: plain.id });
    const before = await tokenRows(plain.id);
    await admin.auth.admin.deleteUser(plain.id);
    const after = await tokenRows(plain.id);
    report(
      !saved.error && !saved2.error && stored.data === 'verify-not-a-real-token-2' && before === 1 && after === 0,
      'Apple-token: service role sparar (skriver över) och läser, och raden försvinner med användaren',
      `${saved.error?.code ?? saved2.error?.code ?? 'ok'}, ${before} → ${after}`,
    );

    // 3. Edge Function apple-token.
    const callToken = (bearer: string, body: unknown) =>
      fetch(`${env.url}/functions/v1/apple-token`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearer}`, apikey: env.anonKey, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const noUser = await callToken(env.anonKey, { authorization_code: 'x' });
    if (noUser.status === 404) {
      console.log('⚠️  apple-token: INTE KONTROLLERAT (deploya Edge Function apple-token)');
      return;
    }
    report(noUser.status === 401, 'apple-token nekar ett anrop utan användare', `${noUser.status}`);
    const guest = await testGuest();
    const asGuest = await callToken(guest.token, { authorization_code: 'x' });
    report(asGuest.status === 403, 'apple-token nekar en gäst', `${asGuest.status}`);

    // Ett testkonto med en påhittad Apple-identitet. Sub kan inte vara riktigt:
    // Apples har formen 000000.<32 hex>.0000.
    const fake = await newPermanent(admin, 'apple');
    ids.push(fake.id);
    const fakeSub = `kroona-verify-not-an-apple-sub-${randomBytes(6).toString('hex')}`;
    await pg().query(
      `insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values ($1, $2, $3, 'apple', now(), now(), now())`,
      [fakeSub, fake.id, JSON.stringify({ sub: fakeSub, email: `${fakeSub}@privaterelay.invalid` })],
    );
    const fakeCode = `c${randomBytes(16).toString('hex')}.0.verify.${randomBytes(8).toString('hex')}`;
    const exchanged = await callToken(fake.token, { authorization_code: fakeCode });
    const body = (await exchanged.json().catch(() => null)) as Record<string, unknown> | null;
    const code = typeof body?.error === 'string' ? body.error : '';
    const onlyCode = body !== null && Object.keys(body).length === 1;
    const nothingSaved = (await tokenRows(fake.id)) === 0;
    if (code === 'not_configured') {
      console.log('⚠️  apple-token mot Apple: INTE KONTROLLERAT (secrets APPLE_TEAM_ID, APPLE_KEY_ID och APPLE_PRIVATE_KEY saknas)');
    } else if (code === 'invalid_client') {
      report(false, 'apple-token mot Apple: Apple svarar invalid_client, så Key ID, Team ID eller nyckeln (APPLE_PRIVATE_KEY) är fel', `${exchanged.status}`);
    } else {
      report(
        code === 'invalid_grant' && onlyCode && nothingSaved,
        'apple-token mot Apple: en påhittad kod ger invalid_grant (nyckeln godtas), bara felkoden i svaret och inget sparat',
        `${exchanged.status} ${code || 'inget felkod'}, fält: ${body ? Object.keys(body).join(',') : 'inget'}, sparat: ${!nothingSaved}`,
      );
    }

    // 4. delete-account på kontot med Apple-identitet men utan token: not_revoked.
    const deleted = await fetch(`${env.url}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fake.token}`, apikey: env.anonKey },
    });
    const result = (await deleted.json().catch(() => null)) as { deleted?: boolean; apple?: string } | null;
    if (deleted.ok && result?.apple === undefined) {
      console.log('⚠️  delete-account och Apple: INTE KONTROLLERAT (deploya den nya delete-account)');
    } else {
      report(
        deleted.ok && result?.deleted === true && result.apple === 'not_revoked',
        'delete-account raderar ett Apple-konto utan sparad token och svarar apple: not_revoked',
        `${deleted.status} ${result?.apple ?? ''}`,
      );
    }
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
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
    // Brief 145: utan godkända riktlinjer kan kontot inte ändra profilen.
    await user.rpc('accept_guidelines', { p_version: GUIDELINES_VERSION });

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
    console.log('\nApple-token (brief 147)');
    await checkAppleTokens(admin);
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
    console.log('\nLänken till en önskelista (brief 140)');
    checkWishlistLink(report);
    console.log('\nApples klienthemlighet (brief 147)');
    await checkAppleSecret(report);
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
    console.log('\nRapportera, blockera, ordfilter, riktlinjer och dölj (brief 145)');
    await checkModerationInDb(admin);
    console.log('\nDolda bilder (brief 145b)');
    await checkHiddenImagesInDb(admin);
    console.log('\nPausa ett konto (brief 149)');
    await checkAccountPausesInDb(admin);

    // --- Delade önskelistor (brief 136) ---------------------------------------------
    console.log('\nDelade önskelistor (brief 136)');
    await checkSharedWishlists({ pg, admin, report, accounts: (n) => accounts(admin, n), guest: testGuest });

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
    await deletePool(admin).catch((e: Error) => console.log(`⚠️  testkontona i poolen kunde inte tas bort: ${e.message}`));
    await pg.end();
  }

  // Omförsök vid nätfel (fynd brief 149), se scripts/lib/retry-fetch.ts.
  console.log(`\n${retryCount() === 0 ? 'Inga omförsök vid nätfel.' : `⚠️  ${retryCount()} omförsök vid nätfel.`}`);
  console.log(failures === 0 ? '\nAlla kontroller gick igenom.' : `\n${failures} kontroll(er) fallerade.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
