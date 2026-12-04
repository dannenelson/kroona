/// <reference types="node" />
// Kontroller för köpen från Awin (brief 105, steg E3). Körs från
// scripts/tracking-verify.ts efter E1 och E2.
//
// - Enhetstester för mappningen (awin-sync/map.ts) och hämtningen (awin.ts)
//   med påhittade Awin-svar.
// - Fall 1–11 i briefen: påhittade Awin-transaktioner går genom samma kod som
//   de riktiga (mapTransaction → network_transaction_upsert med service role).
//   Alla transaktions-id börjar med VERIFY-, så att cleanupNetwork() hittar dem.
// - Ett riktigt anrop mot Awin via den deployade awin-sync, och ett via
//   admin_network_sync_now (pg_cron-vägen). Riktiga transaktioner rörs inte.
import { createClient } from '@supabase/supabase-js';
import type { Client } from 'pg';
import { env } from './env';
import type { TestGuest } from './test-guest';
import { newClickId } from '../../supabase/functions/go/link';
import { dedupe, mapTransaction, toIsoUtc, toMinor, windows } from '../../supabase/functions/awin-sync/map';
import { fetchTransactions, retryAfterMs, TOKEN_ERROR, transactionsUrl } from '../../supabase/functions/awin-sync/awin';

const PREFIX = 'VERIFY-';
const ADVERTISER = 12846;
const SYNC = `${env.url}/functions/v1/awin-sync`;

type Report = (ok: boolean, label: string, detail?: string) => void;
type Row = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Påhittade Awin-transaktioner, i Awins form
// ---------------------------------------------------------------------------
let seq = 0;
const txId = () => `${PREFIX}${Date.now()}-${++seq}`;

function awinTx(id: string, o: {
  status?: string; sale?: number | string; commission?: number | string; currency?: string;
  clickRef?: string | null; paid?: boolean; paymentId?: number; amended?: boolean; advertiserId?: number;
  date?: string; validationDate?: string | null;
} = {}): Row {
  const currency = o.currency ?? 'SEK';
  return {
    id,
    url: 'https://www.homeroom.se',
    advertiserId: o.advertiserId ?? ADVERTISER,
    publisherId: 1326957,
    commissionStatus: o.status ?? 'pending',
    saleAmount: { amount: o.sale ?? 499.2, currency },
    commissionAmount: { amount: o.commission ?? 24.96, currency },
    clickRefs: o.clickRef === null ? {} : { clickRef: o.clickRef },
    transactionDate: o.date ?? new Date().toISOString().slice(0, 19),
    validationDate: o.validationDate ?? null,
    type: 'Commission group transaction',
    amended: o.amended ?? false,
    paidToPublisher: o.paid ?? false,
    paymentId: o.paymentId ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Enhetstester
// ---------------------------------------------------------------------------
export async function networkUnitTests(report: Report) {
  console.log('\nAwin-mappningen (map.ts)');
  const ok = (t: Row) => {
    const m = mapTransaction(t);
    if (!m.ok) throw new Error(`mapTransaction: ${m.error}`);
    return m.body;
  };
  for (const s of ['pending', 'approved', 'declined', 'deleted']) {
    const b = ok(awinTx('1', { status: s.toUpperCase() === s ? s : s }));
    report(b.network_status === s && b.paid_to_publisher === false, `status ${s}`);
  }
  report(ok(awinTx('1', { status: 'Approved' })).network_status === 'approved', 'status oberoende av versaler');
  report(ok(awinTx('1', { status: 'approved', paid: true })).paid_to_publisher === true, 'utbetald: paidToPublisher = true');
  report(ok(awinTx('1', { status: 'approved', paymentId: 4711 })).paid_to_publisher === true, 'utbetald: paymentId > 0');
  report(ok(awinTx('1', { status: 'approved', paymentId: 0 })).paid_to_publisher === false, 'inte utbetald: paymentId 0');
  const amended = ok(awinTx('1', { sale: 399.2, commission: 19.96, amended: true }));
  report(amended.amended && amended.sale_amount_minor === 39920 && amended.commission_minor === 1996, 'ändrat belopp: amended och nya belopp');
  report(ok(awinTx('1', { currency: 'eur' })).currency === 'EUR', 'valuta EUR (versaler)');
  const mixed = mapTransaction({ ...awinTx('1'), commissionAmount: { amount: 1, currency: 'EUR' } });
  report(!mixed.ok && mixed.error.startsWith('olika valutor'), 'olika valutor ger fel', mixed.ok ? '' : mixed.error);
  report(ok(awinTx('1', { clickRef: null })).click_ref === null, 'saknad clickRef → null');
  report(ok(awinTx('1', { clickRef: '  ' })).click_ref === null, 'tom clickRef → null');
  report(ok(awinTx('1', { clickRef: 'kr_abc123def456' })).click_ref === 'kr_abc123def456', 'clickRefs.clickRef');
  const flat = { ...awinTx('1'), clickRefs: undefined, clickRef: 'kr_abc123def456' };
  report(ok(flat).click_ref === 'kr_abc123def456', 'platt clickRef godtas');
  report(
    toMinor(499.2) === 49920 && toMinor('499.20') === 49920 && toMinor(0.125) === 13 && toMinor(-10.5) === -1050 &&
      toMinor(0.1 + 0.2) === 30 && toMinor('1e3') === null && toMinor(null) === null,
    'belopp i ören utan flyttalsfel',
  );
  report(
    toIsoUtc('2026-12-04T10:00:00') === '2026-12-04T10:00:00.000Z' &&
      toIsoUtc('2026-12-04T10:00:00+01:00') === '2026-12-04T09:00:00.000Z' && toIsoUtc('4 dec') === null,
    'datum utan tidszon tolkas som UTC',
  );
  const noSale = mapTransaction({ ...awinTx('77'), saleAmount: undefined });
  report(!noSale.ok && noSale.error === 'okänt format: saleAmount' && noSale.transaction_id === '77', 'saknat belopp: okänt format, id behålls');
  const noId = mapTransaction({ ...awinTx('1'), id: undefined });
  report(!noId.ok && noId.error === 'okänt format: id' && noId.transaction_id === null, 'saknat id: okänt format');
  const noStatus = mapTransaction({ ...awinTx('1'), commissionStatus: 'paid' });
  report(!noStatus.ok && noStatus.error === 'okänt format: commissionStatus', 'okänd status: okänt format');
  const noDate = mapTransaction({ ...awinTx('1'), transactionDate: undefined });
  report(!noDate.ok && noDate.error === 'okänt format: transactionDate', 'saknat datum: okänt format');
  const w = windows(new Date('2026-12-04T12:00:00Z'));
  const span = (Date.parse(`${w[0].endDate}Z`) - Date.parse(`${w[0].startDate}Z`)) / 86400000;
  report(
    w.length === 2 && w[0].dateType === 'transaction' && w[1].dateType === 'validation' && span <= 31 && span > 30.99 &&
      w[0].endDate === '2026-12-04T12:00:00',
    'två fönster, högst 31 dagar',
    `${span.toFixed(4)} dagar`,
  );
  report(dedupe([{ id: 1, a: 1 }, { id: 2 }, { id: 1, a: 2 }]).length === 2, 'dubbletter slås ihop på id');

  console.log('\nAwin-hämtningen (awin.ts)');
  const window = w[0];
  const base = { publisherId: '1326957', token: 't', advertiserIds: ['12846'], window };
  const url = new URL(transactionsUrl(base));
  report(
    url.pathname === '/publishers/1326957/transactions/' && url.searchParams.get('timezone') === 'UTC' &&
      url.searchParams.get('advertiserId') === '12846' && url.searchParams.get('dateType') === 'transaction',
    'adress och parametrar',
  );
  const fake = (statuses: number[], body: unknown = []) => {
    let i = 0;
    const calls: string[] = [];
    return {
      calls,
      fetchImpl: async (u: string, init: { headers: Record<string, string> }) => {
        calls.push(init.headers.Authorization);
        const status = statuses[Math.min(i++, statuses.length - 1)];
        return new Response(status === 200 ? JSON.stringify(body) : 'nej', {
          status, headers: status === 429 ? { 'Retry-After': '1' } : {},
        });
      },
    };
  };
  const err = async (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);
  for (const s of [401, 403]) {
    report((await err(fetchTransactions({ ...base, ...fake([s]) }))) === TOKEN_ERROR, `${s} → "${TOKEN_ERROR}"`);
  }
  const slept: number[] = [];
  const retry = fake([429, 200], [{ id: 1 }]);
  const got = await fetchTransactions({ ...base, fetchImpl: retry.fetchImpl, sleep: async (ms) => { slept.push(ms); } });
  report(got.length === 1 && retry.calls.length === 2 && slept[0] === 1000 && retry.calls[0] === 'Bearer t', '429 → väntar enligt Retry-After och försöker en gång till');
  const twice = fake([429, 429]);
  report(
    (await err(fetchTransactions({ ...base, fetchImpl: twice.fetchImpl, sleep: async () => {} }))).includes('429') && twice.calls.length === 2,
    '429 två gånger → fel',
  );
  report((await err(fetchTransactions({ ...base, ...fake([500]) }))).startsWith('Awin svarade 500'), 'annat fel → statuskoden');
  report((await err(fetchTransactions({ ...base, ...fake([200], { a: 1 }) }))).includes('inte en lista'), 'svar som inte är en lista → fel');
  report(retryAfterMs('120') === 30000 && retryAfterMs(null) === 10000, 'väntan högst 30 s, annars 10 s');
}

// ---------------------------------------------------------------------------
// Databasen och funktionen
// ---------------------------------------------------------------------------
export async function networkChecks(ctx: {
  pg: Client;
  report: Report;
  guest: TestGuest;
  homeroom: { id: string };
  testshop: { id: string };
  created: string[];
  get: (offerId: string, from?: string) => Promise<Response>;
}) {
  const { pg, report, guest, homeroom, testshop, created, get } = ctx;
  const q = async <T = Row>(sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as T[];
  const sr = createClient(env.url, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

  console.log('\nKöpen från Awin (E3)');

  // Samma väg som awin-sync: mapTransaction → network_transaction_upsert (service role).
  const sync = async (t: Row) => {
    const m = mapTransaction(t);
    const payload = m.ok
      ? m.body
      : { transaction_id: m.transaction_id, advertiser_id: m.advertiser_id, format_error: m.error, raw: t };
    const { data, error } = await sr.rpc('network_transaction_upsert', { p_network: 'awin', p_payload: payload });
    if (error) throw new Error(`network_transaction_upsert: ${error.message}`);
    return data as { result: string; status?: string; match_status?: string; conversion_id?: string };
  };
  const conv = async (id: string) =>
    (await q<{ id: string; click_id: string | null; user_id: string | null; status: string; match_status: string;
               value_minor: string; commission_minor: string; currency: string; channel: string; order_id: string;
               commission_rate: string | null }>(
      `select c.* from public.conversions c join public.network_transactions n on n.id = c.network_transaction_id
       where n.network = 'awin' and n.transaction_id = $1`, [id]))[0];
  const history = async (convId: string) =>
    q<{ from_status: string | null; to_status: string; reason: string; actor: string }>(
      `select from_status, to_status, reason, actor from public.conversion_status_history
       where conversion_id = $1 order by created_at, id`, [convId]);

  const clickViaGet = async (offerId: string, param: 'clickref' | 'cid') => {
    const res = await get(offerId);
    const id = (res.headers.get('location') ?? '').match(new RegExp(`${param}=(kr_[a-z0-9]{12})`))?.[1];
    if (!id) throw new Error(`GET mot go gav inget klick (${res.status})`);
    created.push(id);
    return id;
  };
  const clickInsert = async (offerId: string, opts: { userId?: string | null; expired?: boolean } = {}) => {
    const id = newClickId();
    await pg.query(
      `insert into public.clicks (click_id, offer_id, product_id, variant_id, seller_organization_id, source_id,
                                  channel, network, user_id, origin, target_url, created_at, valid_until)
       select $1, o.id, o.product_id, o.variant_id, o.seller_organization_id, o.source_id,
              org.commercial_mode, s.network, $2, 'web', o.url,
              case when $3 then now() - interval '31 days' else now() end,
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

  // --- Läget ----------------------------------------------------------------------------
  const src = (await q<{ program_id: string; org: string }>(
    `select s.program_id, o.slug as org from public.sources s join public.organizations o on o.id = s.organization_id
     where s.slug = 'homeroom-awin'`))[0];
  report(src?.program_id === '12846' && src.org === 'homeroom', 'homeroom-awin har program_id 12846 och organisationen HomeRoom');
  const job = (await q<{ schedule: string; active: boolean }>(`select schedule, active from cron.job where jobname = 'awin-sync'`))[0];
  report(job?.schedule === '13 */6 * * *' && job.active, 'cron-jobbet awin-sync: var sjätte timme, minut 13', job?.schedule);
  const vault = (await q<{ name: string }>(
    `select name from vault.secrets where name in ('project_url', 'awin_sync_secret') order by name`)).map((r) => r.name);
  report(vault.join(',') === 'awin_sync_secret,project_url', 'Vault har awin_sync_secret och project_url');

  // --- Fall 1–4: matchat klick, approved, oförändrat, utbetalt ---------------------------
  const ref1 = await clickViaGet(homeroom.id, 'clickref');
  const t1 = txId();
  const r1 = await sync(awinTx(t1, { clickRef: ref1 }));
  const c1 = await conv(t1);
  const click1 = (await q<{ user_id: string | null }>(`select user_id from public.clicks where click_id = $1`, [ref1]))[0];
  report(
    r1.result === 'new' && c1?.status === 'pending' && c1.match_status === 'matched' && c1.click_id === ref1 &&
      c1.channel === 'network' && c1.user_id === click1.user_id && c1.commission_rate === null &&
      c1.value_minor === '49920' && c1.commission_minor === '2496' && c1.order_id === `awin-${t1}`,
    '1. clickref från GET-klick → Pending, matched, klickets user_id, Awins belopp',
    `${r1.result} ${c1?.status} ${c1?.match_status}`,
  );
  const refGuest = await clickInsert(homeroom.id, { userId: guest.id });
  const tGuest = txId();
  await sync(awinTx(tGuest, { clickRef: refGuest }));
  report((await conv(tGuest))?.user_id === guest.id, '1b. klick med gästens user_id → köpet har gästens user_id');

  const r2 = await sync(awinTx(t1, { clickRef: ref1, status: 'approved' }));
  const h2 = await history(c1.id);
  report(
    r2.result === 'changed' && (await conv(t1)).status === 'confirmed' && h2.length === 2 &&
      h2[1].from_status === 'pending' && h2[1].to_status === 'confirmed' && h2[1].actor === 'awin' && h2[1].reason === 'Awin: approved',
    '2. approved → Confirmed, en ny historikrad (actor awin, orsak Awins status)',
    `${r2.result}, ${h2.length} rader`,
  );
  const r3 = await sync(awinTx(t1, { clickRef: ref1, status: 'approved' }));
  report(r3.result === 'unchanged' && (await history(c1.id)).length === 2, '3. samma transaktion oförändrad → ingen ny historikrad', r3.result);
  const r4 = await sync(awinTx(t1, { clickRef: ref1, status: 'approved', paid: true, paymentId: 900001 }));
  const h4 = await history(c1.id);
  report(
    r4.result === 'changed' && (await conv(t1)).status === 'paid' && h4.length === 3 && h4[2].reason === 'Awin: approved, utbetald',
    '4. utbetald → Paid',
    `${r4.result}, ${h4.length} rader`,
  );
  const r4b = await sync(awinTx(t1, { clickRef: ref1, status: 'declined' }));
  report(
    r4b.result === 'paid_conflict' && (await conv(t1)).status === 'paid' && (await history(c1.id)).length === 3,
    'Paid är slutstatus: declined efteråt → paid_conflict, köpet står kvar',
    r4b.result,
  );

  // --- Fall 5: declined -----------------------------------------------------------------
  const t5 = txId();
  const r5 = await sync(awinTx(t5, { clickRef: ref1, status: 'declined', commission: 0 }));
  const c5 = await conv(t5);
  report(r5.result === 'new' && c5?.status === 'cancelled' && c5.commission_minor === '0', '5. declined → Cancelled, provision enligt Awin (0)');
  const t5b = txId();
  await sync(awinTx(t5b, { status: 'deleted', commission: 24.96 }));
  report((await conv(t5b))?.status === 'cancelled' && (await conv(t5b)).commission_minor === '2496', '5b. deleted → Cancelled, Awins provision sparas som den är');

  // --- Fall 6–10: matchningen -----------------------------------------------------------
  const t6 = txId();
  const r6 = await sync(awinTx(t6, { clickRef: null }));
  const c6 = await conv(t6);
  report(r6.result === 'new' && c6?.match_status === 'no_clickref' && c6.click_id === null && c6.user_id === null, '6. saknad clickref → köp med no_clickref, click_id null');
  const t7 = txId();
  await sync(awinTx(t7, { clickRef: 'kr_zzzzzzzzzzzz' }));
  const c7 = await conv(t7);
  report(c7?.match_status === 'unknown_clickref' && c7.click_id === null, '7. okänd clickref → unknown_clickref');
  const refShop = await clickViaGet(testshop.id, 'cid');
  const t8 = txId();
  await sync(awinTx(t8, { clickRef: refShop }));
  const c8 = await conv(t8);
  report(c8?.match_status === 'wrong_organization' && c8.click_id === null, '8. Testbutikens klick → wrong_organization, click_id null');
  const refOld = await clickInsert(homeroom.id, { userId: guest.id, expired: true });
  const t9 = txId();
  const r9 = await sync(awinTx(t9, { clickRef: refOld }));
  const c9 = await conv(t9);
  report(
    r9.result === 'new' && c9?.match_status === 'click_expired' && c9.click_id === refOld && c9.user_id === guest.id && c9.status === 'pending',
    '9. klick med passerat valid_until → köpet sparas, click_expired',
  );
  const t10 = txId();
  const r10 = await sync(awinTx(t10, { advertiserId: 99999999, clickRef: ref1 }));
  const nt10 = (await q<{ source_id: string | null; conversion_id: string | null }>(
    `select source_id, conversion_id from public.network_transactions where transaction_id = $1`, [t10]))[0];
  report(
    r10.result === 'unknown_advertiser' && !!nt10 && nt10.source_id === null && nt10.conversion_id === null && !(await conv(t10)),
    '10. okänd annonsör → bara i network_transactions',
  );

  // --- Fall 11: Awin drar tillbaka en godkänd transaktion -------------------------------
  const t11 = txId();
  await sync(awinTx(t11, { clickRef: ref1, status: 'approved' }));
  const r11 = await sync(awinTx(t11, { clickRef: ref1, status: 'declined' }));
  const c11 = await conv(t11);
  const h11 = await history(c11.id);
  report(
    r11.result === 'changed' && c11.status === 'cancelled' && h11.length === 2 &&
      h11[0].to_status === 'confirmed' && h11[1].from_status === 'confirmed' && h11[1].to_status === 'cancelled',
    '11. approved → declined: Confirmed → Cancelled, med historik',
  );
  const r11b = await sync(awinTx(t11, { clickRef: ref1, status: 'pending' }));
  report(r11b.result === 'changed' && (await conv(t11)).status === 'pending', 'Cancelled → Pending godtas (Awin häver avslaget)');

  // --- Ändrat belopp, valuta, okänt format -------------------------------------------------
  const tA = txId();
  await sync(awinTx(tA, { clickRef: ref1 }));
  const cA = await conv(tA);
  const rA = await sync(awinTx(tA, { clickRef: ref1, sale: 399.2, commission: 19.96, amended: true }));
  const cA2 = await conv(tA);
  report(
    rA.result === 'changed' && cA2.value_minor === '39920' && cA2.commission_minor === '1996' && (await history(cA.id)).length === 1,
    'ändrat belopp uppdaterar köpet utan ny historikrad (statusen samma)',
  );
  const tE = txId();
  await sync(awinTx(tE, { currency: 'EUR', sale: 40, commission: 2 }));
  report((await conv(tE))?.currency === 'EUR', 'valuta EUR sparas för nätverk');
  const tF = txId();
  const rF = await sync({ ...awinTx(tF), commissionAmount: undefined });
  const ntF = (await q<{ format_error: string | null; conversion_id: string | null; raw: Row }>(
    `select format_error, conversion_id, raw from public.network_transactions where transaction_id = $1`, [tF]))[0];
  report(
    rF.result === 'format_error' && ntF?.format_error === 'okänt format: commissionAmount' && ntF.conversion_id === null &&
      ntF.raw?.id === tF && !(await conv(tF)),
    'okänt format → bara raden med raw och felet, inget köp',
  );
  const rF2 = await sync({ ...awinTx(tA), saleAmount: { currency: 'SEK' } });
  report(rF2.result === 'format_error' && (await conv(tA)).value_minor === '39920', 'okänt format rör inte ett befintligt köp');
  const tN = txId();
  const rN = await sync(awinTx(tN, { sale: -100, commission: -5 }));
  report(rN.result === 'invalid_amount' && !(await conv(tN)), 'negativt belopp → inget köp (invalid_amount)');

  // --- Direktspåret rör inte nätverksköp --------------------------------------------------
  const tC = txId();
  await sync(awinTx(tC, { status: 'approved' }));
  const cC = await conv(tC);
  const marked = (await q<{ n: number }>(`select public.admin_conversions_mark_paid(array[$1]::uuid[]) as n`, [cC.id]))[0].n;
  await q(`select public.admin_conversions_confirm_due()`);
  report(
    marked === 0 && (await conv(tC)).status === 'confirmed' && (await conv(t6)).status === 'pending' && (await conv(t11)).status === 'pending',
    'mark_paid och confirm_due rör inte köp via nätverk',
  );
  let blocked = false;
  try {
    await pg.query(`update public.conversions set status = 'confirmed' where id = $1`, [c1.id]);
  } catch {
    blocked = true;
  }
  report(blocked, 'Paid → Confirmed för nätverk stoppas av triggern');

  // --- awin-sync ------------------------------------------------------------------------
  console.log('\nawin-sync');
  const runs = async () => Number((await q<{ n: string }>(`select count(*) as n from public.network_sync_runs`))[0].n);
  const before = await runs();
  const noSecret = await fetch(SYNC, { method: 'POST', body: '{}' });
  const wrongSecret = await fetch(SYNC, { method: 'POST', headers: { 'x-kroona-sync-secret': 'fel' }, body: '{}' });
  report(noSecret.status === 401 && wrongSecret.status === 401 && (await runs()) === before, 'utan eller med fel hemlighet: 401 och ingen körning', `${noSecret.status}/${wrongSecret.status}`);
  const secret = (await q<{ s: string }>(`select decrypted_secret as s from vault.decrypted_secrets where name = 'awin_sync_secret'`))[0].s;
  const res = await fetch(SYNC, { method: 'POST', headers: { 'x-kroona-sync-secret': secret, 'content-type': 'application/json' }, body: '{}' });
  const body = (await res.json().catch(() => ({}))) as { run_id?: string; fetched_count?: number; error?: string | null; failed_count?: number };
  const run = body.run_id
    ? (await q<{ finished_at: Date | null; error: string | null; fetched_count: number; windows: unknown[] }>(
        `select * from public.network_sync_runs where id = $1`, [body.run_id]))[0]
    : undefined;
  report(
    res.status === 200 && !!run?.finished_at && run.error === null && run.windows.length === 2,
    'riktigt anrop mot Awin: 200 och en avslutad körning utan fel',
    `${res.status}, ${run?.error ?? 'inget fel'}`,
  );
  console.log(`   Riktiga transaktioner från Awin: ${run?.fetched_count ?? '?'} (fel per transaktion: ${body.failed_count ?? '?'})`);

  // pg_cron-vägen: admin_network_sync_now → pg_net → awin-sync.
  const startedAt = (await q<{ now: Date }>(`select now()`))[0].now;
  const requestId = (await q<{ id: string }>(`select public.admin_network_sync_now() as id`))[0].id;
  let viaNet: { finished_at: Date | null; error: string | null } | undefined;
  for (let i = 0; i < 30 && !viaNet?.finished_at; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    viaNet = (await q<{ finished_at: Date | null; error: string | null }>(
      `select finished_at, error from public.network_sync_runs where started_at >= $1 order by started_at desc limit 1`, [startedAt]))[0];
  }
  report(!!requestId && !!viaNet?.finished_at && viaNet.error === null, 'admin_network_sync_now (pg_net) startar en körning som går klart');

  // --- Behörighet -------------------------------------------------------------------------
  console.log('\nBehörighet (E3)');
  const anon = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const leaks: string[] = [];
  for (const [who, client] of [['anon', anon], ['gäst', guest.client]] as const) {
    for (const table of ['network_transactions', 'network_sync_runs']) {
      const read = await client.from(table).select('*').limit(1);
      if (!read.error && (read.data ?? []).length > 0) leaks.push(`${who} läser ${table}`);
      const write = await client.from(table).insert({ network: 'awin', transaction_id: `${PREFIX}x`, raw: {} });
      if (!write.error) leaks.push(`${who} skriver ${table}`);
    }
    const fns: [string, Record<string, unknown>][] = [
      ['network_transaction_upsert', { p_network: 'awin', p_payload: { transaction_id: `${PREFIX}x` } }],
      ['admin_network_sync_runs', { p_limit: 5 }],
      ['admin_network_sync_now', {}],
    ];
    for (const [fn, args] of fns) {
      const r = await client.rpc(fn, args);
      if (r.error?.code !== '42501') leaks.push(`${who} ${fn} (${r.error?.code ?? 'inget fel'})`);
    }
  }
  report(leaks.length === 0, 'anon och vanliga användare når varken tabellerna eller funktionerna (42501)', leaks.join(', '));
  const adminRuns = (await q<{ r: unknown[] }>(`select public.admin_network_sync_runs(5) as r`))[0].r;
  report(Array.isArray(adminRuns) && adminRuns.length > 0, 'admin_network_sync_runs läser körningarna (som admin)');
}

/** Tar bort skriptets påhittade transaktioner och deras köp (historiken följer med). */
export async function cleanupNetwork(pg: Client): Promise<boolean> {
  await pg.query(
    `delete from public.conversions where network_transaction_id in
       (select id from public.network_transactions where transaction_id like $1)`,
    [`${PREFIX}%`],
  );
  await pg.query(`delete from public.network_transactions where transaction_id like $1`, [`${PREFIX}%`]);
  const left = (await pg.query(
    `select count(*) as n from public.network_transactions where transaction_id like $1`, [`${PREFIX}%`])).rows[0].n;
  return Number(left) === 0;
}
