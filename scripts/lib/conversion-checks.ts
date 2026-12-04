/// <reference types="node" />
// Kontroller för köp, retur och provision (brief 104, steg E2). Körs från
// scripts/tracking-verify.ts mot den deployade Edge Functionen `conversion`.
//
// Använder Testbutikens nyckel ur testbutik/.env och skapar ingen ny, eftersom
// en ny nyckel ersätter den som är publicerad på testbutik.kroona.com.
// Alla order-id börjar med VERIFY-, så att cleanupConversions() hittar dem.
// Provisionssatsen ändras tillfälligt och återställs alltid.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import type { Client } from 'pg';
import { env } from './env';
import type { TestGuest } from './test-guest';
import { newClickId } from '../../supabase/functions/go/link';

const PREFIX = 'VERIFY-';
const TESTSHOP_ORIGIN = 'https://testbutik.kroona.com';
const TABLES = [
  'organization_agreements', 'conversions', 'conversion_status_history', 'conversion_returns', 'conversion_rejections',
];

type Report = (ok: boolean, label: string, detail?: string) => void;
type Conversion = {
  id: string;
  click_id: string;
  user_id: string | null;
  value_minor: string;
  shipping_minor: string;
  commission_rate: string;
  commission_minor: string;
  returned_minor: string;
  status: string;
  return_period_ends_at: Date;
  created_at: Date;
};

function testshopKey(): string {
  const file = path.join(__dirname, '..', '..', 'testbutik', '.env');
  if (!existsSync(file)) throw new Error('Saknar testbutik/.env (TESTBUTIK_KEY)');
  const key = readFileSync(file, 'utf8').match(/^TESTBUTIK_KEY=(\S+)/m)?.[1];
  if (!key) throw new Error('TESTBUTIK_KEY saknas i testbutik/.env');
  return key;
}

let originalRate: string | null = null;
let runStart: Date | null = null;

export async function conversionChecks(ctx: {
  pg: Client;
  report: Report;
  guest: TestGuest;
  testshop: { id: string; url: string };
  homeroom: { id: string; url: string };
  created: string[];
  get: (offerId: string, from?: string) => Promise<Response>;
}) {
  const { pg, report, guest, testshop, homeroom, created, get } = ctx;
  const q = async <T>(sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as T[];
  const key = testshopKey();
  const URL_ = `${env.url}/functions/v1/conversion`;
  runStart = (await q<{ now: Date }>(`select now()`))[0].now;
  let n = 0;
  const orderId = () => `${PREFIX}${Date.now()}-${++n}`;

  const call = async (
    pathPart: '' | '/return',
    body: unknown,
    opts: { key?: string; origin?: string | null } = {},
  ) => {
    const headers: Record<string, string> = { 'content-type': 'application/json', Authorization: `Bearer ${opts.key ?? key}` };
    const origin = opts.origin === undefined ? TESTSHOP_ORIGIN : opts.origin;
    if (origin) headers.Origin = origin;
    const res = await fetch(URL_ + pathPart, { method: 'POST', headers, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, data, acao: res.headers.get('access-control-allow-origin') };
  };
  const buy = (clickId: string, order: string, value = 10000, opts: { key?: string; origin?: string | null } = {}) =>
    call('', { click_id: clickId, order_id: order, value_minor: value, shipping_minor: 3920, currency: 'SEK' }, opts);
  const ret = (order: string, returnId: string, amount: number) =>
    call('/return', { order_id: order, return_id: returnId, amount_minor: amount });
  const conv = async (order: string) =>
    (await q<Conversion>(
      `select c.* from public.conversions c join public.organizations o on o.id = c.seller_organization_id
       where o.slug = 'testbutiken' and c.order_id = $1`,
      [order],
    ))[0];

  // Klick: via GET mot go (som en webbläsare), eller direkt i tabellen för specialfall.
  const clickViaGet = async () => {
    const res = await get(testshop.id);
    const id = (res.headers.get('location') ?? '').match(/cid=(kr_[a-z0-9]{12})/)?.[1];
    if (!id) throw new Error(`GET mot go gav inget klick (${res.status})`);
    created.push(id);
    return id;
  };
  const clickInsert = async (offerId: string, opts: { userId?: string | null; expired?: boolean } = {}) => {
    const id = newClickId();
    await pg.query(
      `insert into public.clicks (click_id, offer_id, product_id, variant_id, seller_organization_id, source_id,
                                  channel, network, user_id, origin, target_url, valid_until)
       select $1, o.id, o.product_id, o.variant_id, o.seller_organization_id, o.source_id,
              org.commercial_mode, s.network, $2, 'web', o.url,
              case when $3 then now() - interval '1 day' else now() + interval '30 days' end
       from public.offers o
       join public.organizations org on org.id = o.seller_organization_id
       left join public.sources s on s.id = o.source_id
       where o.id = $4`,
      [id, opts.userId ?? null, opts.expired ?? false, offerId],
    );
    created.push(id);
    return id;
  };

  console.log('\nKöp, retur och provision (E2)');

  // --- Databasen ----------------------------------------------------------------------
  const agreement = (await q<{ commission_rate: string; return_period_days: number; key_prefix: string | null }>(
    `select a.commission_rate, a.return_period_days, a.key_prefix from public.organization_agreements a
     join public.organizations o on o.id = a.organization_id where o.slug = 'testbutiken'`,
  ))[0];
  originalRate = agreement?.commission_rate ?? null;
  report(
    Number(agreement?.commission_rate) === 0.1 && agreement?.return_period_days === 14 && key.startsWith(agreement?.key_prefix ?? '-'),
    'Testbutikens avtal: 10 %, 14 dagar, nyckeln i testbutik/.env stämmer med prefixet',
  );
  const others = Number((await q<{ n: string }>(
    `select count(*) as n from public.organization_agreements a join public.organizations o on o.id = a.organization_id
     where o.slug in ('homeroom', 'testmarket')`,
  ))[0].n);
  report(others === 0, 'HomeRoom och Testmärket har inget avtal');
  const job = (await q<{ schedule: string; command: string; active: boolean }>(
    `select schedule, command, active from cron.job where jobname = 'conversions-confirm-due'`,
  ))[0];
  report(job?.active === true && job.schedule === '7 * * * *' && job.command.includes('private.conversions_confirm_due()'),
    'pg_cron: conversions-confirm-due varje timme', job ? job.schedule : 'saknas');

  // --- 1. Klick → köp → Pending → Confirmed → Paid ------------------------------------
  console.log('\n1. Hela kedjan');
  const click1 = await clickViaGet();
  const order1 = orderId();
  const b1 = await buy(click1, order1);
  const c1 = await conv(order1);
  report(b1.status === 201 && b1.data.status === 'pending' && b1.data.commission_minor === 1000,
    'köp ger 201, pending och provision 10 % av 100 kr = 10 kr', `${b1.status} ${JSON.stringify(b1.data)}`);
  report(!!c1 && c1.click_id === click1 && Number(c1.value_minor) === 10000 && Number(c1.shipping_minor) === 3920 &&
    Number(c1.commission_rate) === 0.1, 'köpet sparas med klick, värde, frakt och sats');
  const days = c1 ? (c1.return_period_ends_at.getTime() - c1.created_at.getTime()) / 86400000 : 0;
  report(Math.abs(days - 14) < 0.01, 'returperiodens slut = köpet + 14 dagar', `${days.toFixed(3)} dagar`);
  report(c1?.user_id === null, 'gäst via GET (webben): köpet godkänns med user_id null');
  report(b1.acao === TESTSHOP_ORIGIN, 'CORS: svaret till testbutiken har Access-Control-Allow-Origin');

  // Dubblett (testfall 4) innan köpet ändras.
  const dup = await buy(click1, order1);
  report(dup.status === 409 && dup.data.error === 'duplicate_order', '4. samma order två gånger: den andra avvisas (duplicate_order)', `${dup.status}`);

  const paidBefore = Number((await q<{ v: number }>(`select public.admin_conversions_mark_paid($1) as v`, [[c1.id]]))[0].v);
  report(paidBefore === 0, 'mark_paid ändrar inte ett köp som är pending');
  await pg.query(`select public.admin_conversion_end_return_period($1)`, [c1.id]);
  const confirmed = Number((await q<{ v: number }>(`select public.admin_conversions_confirm_due() as v`))[0].v);
  report(confirmed >= 1 && (await conv(order1)).status === 'confirmed', 'returperiodens slut = nu → confirm_due → confirmed', `${confirmed} st`);

  const late = await ret(order1, 'R-1', 1000);
  report(late.status === 422 && late.data.error === 'not_returnable', 'retur på ett köp som är confirmed avvisas (not_returnable)', `${late.status}`);

  const paid = Number((await q<{ v: number }>(`select public.admin_conversions_mark_paid($1) as v`, [[c1.id]]))[0].v);
  report(paid === 1 && (await conv(order1)).status === 'paid', 'mark_paid → paid');
  const history = await q<{ from_status: string | null; to_status: string; actor: string }>(
    `select from_status, to_status, actor from public.conversion_status_history where conversion_id = $1 order by created_at, id`,
    [c1.id],
  );
  const steps = history.map((h) => `${h.from_status ?? 'null'}→${h.to_status}`).join(', ');
  report(
    history.length === 4 && steps === 'null→pending, pending→pending, pending→confirmed, confirmed→paid' &&
      history[0].actor === 'api' && history.slice(1).every((h) => h.actor.startsWith('admin:')),
    'historiken har fyra rader (skapad, returperioden avslutad, confirmed, paid)',
    steps,
  );
  const detail = (await q<{ v: { history: unknown[]; click: { click_id: string } } }>(`select public.admin_conversion($1) as v`, [c1.id]))[0].v;
  const listed = (await q<{ v: { id: string }[] }>(`select public.admin_conversions(500) as v`))[0].v;
  report(detail.history.length === 4 && detail.click.click_id === click1 && listed.some((x) => x.id === c1.id),
    'admin_conversion (historik, klick) och admin_conversions läser köpet');

  // --- 2. Hel retur ---------------------------------------------------------------------
  console.log('\n2. Hel retur');
  const order2 = orderId();
  await buy(await clickViaGet(), order2);
  const r2 = await ret(order2, 'R-hel', 10000);
  const c2 = await conv(order2);
  report(r2.status === 200 && r2.data.status === 'cancelled' && r2.data.commission_minor === 0 &&
    c2.status === 'cancelled' && Number(c2.commission_minor) === 0, 'hel retur → cancelled, provision 0', `${r2.status} ${JSON.stringify(r2.data)}`);

  // --- 3. Delretur ----------------------------------------------------------------------
  console.log('\n3. Delretur');
  const order3 = orderId();
  await buy(await clickViaGet(), order3);
  const r3 = await ret(order3, 'R-del', 2500);
  const c3 = await conv(order3);
  report(r3.status === 200 && r3.data.status === 'pending' && r3.data.commission_minor === 750 &&
    Number(c3.returned_minor) === 2500 && c3.status === 'pending',
    'delretur 25 kr av 100 kr → provision 7,50 kr, statusen står kvar', `${r3.status} ${JSON.stringify(r3.data)}`);
  const sameReturn = await ret(order3, 'R-del', 2500);
  report(sameReturn.status === 409 && sameReturn.data.error === 'duplicate_return', 'samma retur-id två gånger avvisas (duplicate_return)', `${sameReturn.status}`);
  const tooMuch = await ret(order3, 'R-mer', 8000);
  report(tooMuch.status === 422 && tooMuch.data.error === 'return_exceeds_value', 'retur större än det som finns kvar avvisas (return_exceeds_value)', `${tooMuch.status}`);
  const unknownOrder = await ret(`${PREFIX}finns-inte`, 'R-x', 100);
  report(unknownOrder.status === 404 && unknownOrder.data.error === 'unknown_order', 'retur på okänd order avvisas (unknown_order)');

  // --- 5. Utgånget klick ----------------------------------------------------------------
  console.log('\n5. Utgånget klick');
  const expired = await buy(await clickInsert(testshop.id, { expired: true }), orderId());
  report(expired.status === 410 && expired.data.error === 'click_expired', 'klick med valid_until i det förflutna avvisas (click_expired)', `${expired.status}`);

  // --- 6. Klick som gäst ----------------------------------------------------------------
  console.log('\n6. Gäst');
  const order6 = orderId();
  const b6 = await buy(await clickInsert(testshop.id, { userId: guest.id }), order6);
  const c6 = await conv(order6);
  report(b6.status === 201 && c6?.user_id === guest.id, 'klick som gäst → köp godkänt med gästens user_id');

  // --- Avvisningar ------------------------------------------------------------------------
  console.log('\nAvvisningar');
  const badKey = await buy(click1, orderId(), 100, { key: `kr_test_${'0'.repeat(48)}` });
  report(badKey.status === 401 && badKey.data.error === 'bad_key', 'fel nyckel avvisas (bad_key)', `${badKey.status}`);
  const wrongOrg = await buy(await clickInsert(homeroom.id), orderId());
  report(wrongOrg.status === 403 && wrongOrg.data.error === 'wrong_organization', 'klick från en annan organisation avvisas (wrong_organization)', `${wrongOrg.status}`);
  const unknownClick = await buy(newClickId(), orderId());
  report(unknownClick.status === 404 && unknownClick.data.error === 'unknown_click', 'okänt klick avvisas (unknown_click)');
  const euro = await call('', { click_id: click1, order_id: orderId(), value_minor: 100, shipping_minor: 0, currency: 'EUR' });
  const decimal = await call('', { click_id: click1, order_id: orderId(), value_minor: 10.5, shipping_minor: 0, currency: 'SEK' });
  const negative = await call('', { click_id: click1, order_id: orderId(), value_minor: -1, shipping_minor: 0, currency: 'SEK' });
  report([euro, decimal, negative].every((r) => r.status === 400 && r.data.error === 'invalid_payload'),
    'annan valuta, decimaltal och negativt belopp avvisas (invalid_payload)');
  const rejections = await q<{ reason: string; organization_id: string | null; payload: Record<string, unknown> }>(
    `select reason, organization_id, payload from public.conversion_rejections
     where created_at >= $1 and payload->>'order_id' like $2`,
    [runStart, `${PREFIX}%`],
  );
  const reasons = new Set(rejections.map((r) => r.reason));
  const wanted = ['bad_key', 'wrong_organization', 'click_expired', 'duplicate_order', 'invalid_payload', 'unknown_click',
    'unknown_order', 'not_returnable', 'return_exceeds_value', 'duplicate_return'];
  report(wanted.every((r) => reasons.has(r)), 'alla tio orsakerna sparas i conversion_rejections',
    wanted.filter((r) => !reasons.has(r)).join(', '));
  const badKeyRow = rejections.find((r) => r.reason === 'bad_key');
  report(!!badKeyRow && badKeyRow.organization_id === null && !JSON.stringify(rejections).includes(key),
    'avvisningen för fel nyckel saknar organisation, och ingen nyckel sparas');

  // --- CORS -----------------------------------------------------------------------------
  console.log('\nCORS');
  const preflight = async (origin: string) =>
    (await fetch(URL_, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } }))
      .headers.get('access-control-allow-origin');
  const allowed = await Promise.all(['https://testbutik.kroona.com', 'http://localhost:5174', 'http://127.0.0.1:5174'].map(preflight));
  report(allowed.every((a, i) => a === ['https://testbutik.kroona.com', 'http://localhost:5174', 'http://127.0.0.1:5174'][i]),
    'preflight tillåter testbutiken, localhost:5174 och 127.0.0.1:5174');
  const evilPre = await preflight('https://example.com');
  const evilPost = await buy(click1, orderId(), 100, { origin: 'https://example.com' });
  report(evilPre === null && evilPost.acao === null, 'annan Origin får ingen Access-Control-Allow-Origin');
  const order7 = orderId();
  const noOrigin = await buy(await clickViaGet(), order7, 5000, { origin: null });
  report(noOrigin.status === 201 && noOrigin.acao === null, 'köp utan Origin (server-side) godkänns', `${noOrigin.status}`);

  // --- Provisionssatsen -----------------------------------------------------------------
  console.log('\nProvisionssatsen');
  await pg.query(
    `update public.organization_agreements set commission_rate = 0.20
     where organization_id = (select id from public.organizations where slug = 'testbutiken')`,
  );
  const order8 = orderId();
  const b8 = await buy(await clickViaGet(), order8);
  const r3b = await ret(order3, 'R-del-2', 500);
  const old = await conv(order3);
  report(b8.status === 201 && b8.data.commission_minor === 2000, 'nytt köp efter ändring till 20 % får 20 %', `${JSON.stringify(b8.data)}`);
  report(r3b.status === 200 && Number(old.commission_rate) === 0.1 && Number(old.commission_minor) === 700,
    'gammalt köp behåller 10 %, även när en retur räknar om provisionen (70 kr × 10 % = 7 kr)', `${old.commission_rate} / ${old.commission_minor}`);
  let rateLocked = false;
  try {
    await pg.query(`update public.conversions set commission_rate = 0.5 where id = $1`, [old.id]);
  } catch {
    rateLocked = true;
  }
  report(rateLocked, 'köpets provisionssats går inte att ändra');
  await restoreRate(pg);

  // --- Behörighet ------------------------------------------------------------------------
  console.log('\nBehörighet');
  const anon = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const leaks: string[] = [];
  for (const [who, client] of [['anon', anon], ['gäst', guest.client]] as const) {
    for (const table of TABLES) {
      const read = await client.from(table).select('*').limit(1);
      if (!read.error && (read.data ?? []).length > 0) leaks.push(`${who} läser ${table}`);
    }
    const write = await client.from('conversions').update({ status: 'paid' }).eq('id', c3.id).select('id');
    if (!write.error && (write.data ?? []).length > 0) leaks.push(`${who} skriver conversions`);
    const fns: [string, Record<string, unknown>][] = [
      ['admin_conversions_confirm_due', {}],
      ['admin_conversion_end_return_period', { p_id: c3.id }],
      ['admin_conversions_mark_paid', { p_ids: [c3.id] }],
      ['admin_conversions', { p_limit: 5 }],
      ['admin_conversion', { p_id: c3.id }],
      ['admin_agreement_new_key', { p_organization: '00000000-0000-0000-0000-000000000000' }],
      ['conversion_report', { p_key: key, p_payload: {} }],
      ['conversion_return', { p_key: key, p_payload: {} }],
    ];
    for (const [fn, args] of fns) {
      const r = await client.rpc(fn, args);
      if (r.error?.code !== '42501') leaks.push(`${who} ${fn} (${r.error?.code ?? 'inget fel'})`);
    }
  }
  report(leaks.length === 0, 'anon och vanliga användare når varken tabellerna eller funktionerna (42501)', leaks.join(', '));
  report((await conv(order3)).status === 'pending', 'köpet är oförändrat efter försöken');
}

async function restoreRate(pg: Client) {
  if (originalRate === null) return;
  await pg.query(
    `update public.organization_agreements set commission_rate = $1
     where organization_id = (select id from public.organizations where slug = 'testbutiken')`,
    [originalRate],
  );
}

/** Tar bort skriptets köp (historik och returer följer med) och avvisningar, och återställer satsen. */
export async function cleanupConversions(pg: Client): Promise<boolean> {
  await restoreRate(pg);
  if (!runStart) return true;
  await pg.query(`delete from public.conversions where order_id like $1`, [`${PREFIX}%`]);
  await pg.query(
    `delete from public.conversion_rejections where created_at >= $1 and payload->>'order_id' like $2`,
    [runStart, `${PREFIX}%`],
  );
  const left = (await pg.query(
    `select (select count(*) from public.conversions where order_id like $1)
          + (select count(*) from public.conversion_rejections where payload->>'order_id' like $1) as n`,
    [`${PREFIX}%`],
  )).rows[0].n;
  const rate = (await pg.query(
    `select commission_rate from public.organization_agreements a join public.organizations o on o.id = a.organization_id
     where o.slug = 'testbutiken'`,
  )).rows[0]?.commission_rate;
  return Number(left) === 0 && rate === originalRate;
}
