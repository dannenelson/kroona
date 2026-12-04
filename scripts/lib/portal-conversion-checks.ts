/// <reference types="node" />
// Kontroller för portalens Köp och provision (brief 106, steg E4). Körs från
// scripts/verify-portal.ts.
//
// - Behörighet: anon och en vanlig användare får 42501 på de nya funktionerna.
// - Inga hemligheter: ingen funktion returnerar nyckelns hash, key_prefix eller user_id.
// - Sammanställningen och filtren mot påhittade klick, köp, Awin-transaktioner
//   och avvisningar hos en påhittad organisation. Allt görs i en transaktion som
//   rullas tillbaka, så inget ligger kvar.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Client } from 'pg';

type Report = (ok: boolean, label: string, detail?: string) => void;

const NIL = '00000000-0000-0000-0000-000000000000';

export const CONVERSION_FUNCTIONS: [string, Record<string, unknown>][] = [
  ['admin_conversion_summary', { p_days: 30, p_organization: null, p_channel: null }],
  ['admin_conversions_list', { p_days: 30, p_organization: null, p_channel: null, p_status: null, p_click: null, p_limit: 5, p_offset: 0 }],
  ['admin_conversion', { p_id: NIL }],
  ['admin_rejections', { p_limit: 5, p_organization: null }],
  ['admin_clicks', { p_days: 30, p_organization: null, p_channel: null, p_limit: 5 }],
  ['admin_network_transactions', { p_limit: 5, p_problems_only: false }],
  ['admin_conversion_organizations', {}],
];

export async function conversionAccessChecks(report: Report, anon: SupabaseClient, guest: SupabaseClient) {
  console.log('\nKöp och provision: behörighet');
  const leaks: string[] = [];
  for (const [fn, args] of CONVERSION_FUNCTIONS) {
    const a = await anon.rpc(fn, args);
    const g = await guest.rpc(fn, args);
    if (a.error?.code !== '42501' || a.data != null) leaks.push(`${fn} (anon ${a.error?.code ?? 'ok'})`);
    if (g.error?.code !== '42501' || g.data != null) leaks.push(`${fn} (gäst ${g.error?.code ?? 'ok'})`);
  }
  report(leaks.length === 0, 'anon och vanliga användare får 42501 på alla nya funktioner', leaks.join(', ') || `${CONVERSION_FUNCTIONS.length} funktioner`);
}

/** Alla nya funktioners utdata som text (direkt anslutning = admin). */
async function allOutputs(pg: Client, org: string | null, ids: string[]): Promise<string> {
  const rows = (await pg.query(
    `select public.admin_conversion_summary(90, $1, null) as v
     union all select public.admin_conversions_list(90, $1, null, null, null, 200, 0)
     union all select public.admin_rejections(500, $1)
     union all select public.admin_clicks(90, $1, null, 200)
     union all select public.admin_network_transactions(500, false)
     union all select public.admin_conversion_organizations()
     union all select coalesce(jsonb_agg(public.admin_conversion(id)), '[]'::jsonb) from unnest($2::uuid[]) id`,
    [org, ids],
  )).rows;
  return JSON.stringify(rows);
}

async function secretChecks(report: Report, pg: Client, text: string, label: string) {
  const prefixes = (await pg.query(`select key_prefix from public.organization_agreements where key_prefix is not null`)).rows.map((r) => r.key_prefix as string);
  const found = ['key_hash', 'key_prefix', 'user_id', ...prefixes].filter((s) => text.includes(s));
  report(found.length === 0, `ingen ny funktion returnerar nyckelns hash, key_prefix eller user_id (${label})`, found.join(', '));
}

let seq = 0;
const clickId = () => `kr_${(Date.now().toString(36) + (++seq).toString(36) + 'xxxxxxxxxxxx').slice(0, 12)}`;

export async function conversionChecks(report: Report, pg: Client) {
  const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as T[];
  const v = async <T = any>(sql: string, params: unknown[] = []) => (await q<{ v: T }>(sql, params))[0].v;

  console.log('\nKöp och provision: inga hemligheter');
  const realIds = (await q<{ id: string }>(`select id from public.conversions`)).map((r) => r.id);
  await secretChecks(report, pg, await allOutputs(pg, null, realIds), 'riktiga data');

  console.log('\nKöp och provision: sammanställning och filter (påhittade data, rullas tillbaka)');
  const before = await q(`select id, status, updated_at from public.conversions order by id`);
  await pg.query('begin');
  try {
    const tag = Date.now().toString(36);
    const org = (await q<{ id: string }>(
      `insert into public.organizations (slug, name, profile_type, commercial_mode, status)
       values ($1, 'E4 Kontroll', 'store', 'direct', 'hidden') returning id`, [`e4-kontroll-${tag}`],
    ))[0].id;
    await pg.query(`insert into public.organization_agreements (organization_id, commission_rate, return_period_days, is_test, key_prefix)
                    values ($1, 0.10, 14, true, 'kr_test_e4kontroll')`, [org]);
    const program = `E4${tag}`;
    await pg.query(
      `insert into public.sources (slug, organization_id, type, format, url_secret, network, program_id, is_active)
       values ($1, $2, 'network', 'awin_csv', 'e4-kontroll', 'awin', $3, false)`, [`e4-kontroll-${tag}`, org, program],
    );

    // Klick: K1, K2, K5 direkt, K3 nätverk (i perioden), K4 direkt för 40 dagar sedan.
    const click = async (channel: string, daysAgo: number) => {
      const id = clickId();
      await pg.query(
        `insert into public.clicks (click_id, seller_organization_id, channel, origin, target_url, created_at, valid_until)
         values ($1, $2, $3, 'web', 'https://example.com', now() - make_interval(days => $4), now() - make_interval(days => $4) + interval '30 days')`,
        [id, org, channel, daysAgo],
      );
      return id;
    };
    const K1 = await click('direct', 1);
    const K2 = await click('direct', 2);
    const K3 = await click('network', 1);
    const K4 = await click('direct', 40);
    await click('direct', 0);

    // Direktköp
    const direct = async (click: string, value: number, returned: number, status: string, daysAgo = 0) =>
      (await q<{ id: string }>(
        `insert into public.conversions (click_id, seller_organization_id, order_id, value_minor, returned_minor, commission_rate,
                                         status, return_period_ends_at, channel, created_at)
         values ($1, $2, $3, $4, $5, 0.10, $6, now() + interval '14 days', 'direct', now() - make_interval(days => $7)) returning id`,
        [click, org, `E4-${++seq}`, value, returned, status, daysAgo],
      ))[0].id;
    const D1 = await direct(K1, 10000, 0, 'pending');
    await direct(K2, 20000, 5000, 'confirmed');
    await direct(K1, 30000, 30000, 'cancelled');
    await direct(K1, 40000, 0, 'paid');
    await direct(K4, 50000, 0, 'pending', 40);

    // Nätverksköp via samma funktion som awin-sync
    const yesterday = new Date(Date.now() - 86400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const tx = async (id: string, o: Record<string, unknown>) =>
      v<{ result: string; conversion_id: string | null }>(`select public.network_transaction_upsert('awin', $1::jsonb) as v`, [JSON.stringify({
        transaction_id: `E4-${tag}-${id}`, advertiser_id: program, click_ref: null, network_status: 'pending',
        paid_to_publisher: false, sale_amount_minor: 1000, commission_minor: 50, currency: 'SEK',
        transaction_date: yesterday, validation_date: null, amended: false, raw: { id, e4: true }, ...o,
      })]);
    const N1 = await tx('N1', { click_ref: K3, sale_amount_minor: 60000, commission_minor: 3000 });
    await tx('N2', { network_status: 'approved', sale_amount_minor: 70000, commission_minor: 3500 });
    await tx('N3', { sale_amount_minor: -100, commission_minor: -5 });
    await tx('N4', { advertiser_id: `E4X${tag}` });
    await v(`select public.network_transaction_upsert('awin', $1::jsonb) as v`, [JSON.stringify({ transaction_id: `E4-${tag}-N5`, advertiser_id: program, format_error: 'okänt format: commissionStatus', raw: { e4: true } })]);
    await tx('N6', { network_status: 'approved', paid_to_publisher: true, sale_amount_minor: 80000, commission_minor: 4000 });
    const conflict = await tx('N6', { network_status: 'pending', sale_amount_minor: 80000, commission_minor: 4000 });
    await tx('N7', { currency: 'EUR', sale_amount_minor: 1000, commission_minor: 50 });
    report(N1.result === 'new' && conflict.result === 'paid_conflict', 'påhittade Awin-transaktioner sparade (matchad och paid_conflict)', `${N1.result}, ${conflict.result}`);

    // Avvisningar, en med en kropp över 2 kB
    await pg.query(
      `insert into public.conversion_rejections (organization_id, endpoint, reason, payload)
       values ($1, 'conversion', 'click_expired', '{"order_id":"E4-R1"}'), ($1, 'return', 'unknown_order', jsonb_build_object('note', repeat('x', 3000)))`,
      [org],
    );

    // --- Sammanställningen ---------------------------------------------------------
    type Summary = {
      clicks: number; with_click: number; without_click: number; conversion_rate: number | null;
      value: { currency: string; minor: number }[]; commission: { status: string; currency: string; count: number; minor: number }[];
      currencies: string[];
    };
    const sum = (days: number, channel: string | null) => v<Summary>(`select public.admin_conversion_summary($1, $2, $3) as v`, [days, org, channel]);
    const s30 = await sum(30, null);
    const c = (status: string, cur = 'SEK') => s30.commission.find((x) => x.status === status && x.currency === cur);
    const val = (cur: string) => Number(s30.value.find((x) => x.currency === cur)?.minor ?? 0);
    report(s30.clicks === 4, 'klick i 30 dagar = 4 (klicket för 40 dagar sedan räknas inte)', String(s30.clicks));
    report(s30.with_click === 5 && s30.without_click === 3, 'köp med Kroona-klick 5, utan 3 (Cancelled räknas med)', `${s30.with_click}/${s30.without_click}`);
    report(Number(s30.conversion_rate) === 1.25, 'konvertering = köp med klick / klick = 1,25', String(s30.conversion_rate));
    report(val('SEK') === 275000 && val('EUR') === 1000, 'ordervärde: SEK 2 750 kr (utan Cancelled, minus retur), EUR separat', `${val('SEK')} / ${val('EUR')}`);
    const commOk =
      Number(c('pending')?.count) === 2 && Number(c('pending')?.minor) === 4000 &&
      Number(c('confirmed')?.count) === 2 && Number(c('confirmed')?.minor) === 5000 &&
      Number(c('cancelled')?.count) === 1 && Number(c('cancelled')?.minor) === 0 &&
      Number(c('paid')?.count) === 2 && Number(c('paid')?.minor) === 8000 &&
      Number(c('pending', 'EUR')?.count) === 1 && Number(c('pending', 'EUR')?.minor) === 50;
    report(commOk, 'provision per status: antal och belopp per valuta', JSON.stringify(s30.commission));
    report(s30.currencies.includes('EUR') && s30.currencies.includes('SEK'), 'valutorna listas (SEK och EUR)');

    const s90 = await sum(90, null);
    report(s90.clicks === 5 && s90.with_click === 6, 'period 90 dagar: 5 klick, 6 köp med klick', `${s90.clicks}/${s90.with_click}`);
    const s7 = await sum(7, null);
    report(s7.clicks === 4 && s7.with_click + s7.without_click === 8, 'period 7 dagar: 4 klick, 8 köp', `${s7.clicks}/${s7.with_click + s7.without_click}`);
    const sd = await sum(30, 'direct');
    report(sd.clicks === 3 && sd.with_click === 4 && sd.without_click === 0, 'kanal direkt: 3 klick, 4 köp', `${sd.clicks}/${sd.with_click}/${sd.without_click}`);
    const sn = await sum(30, 'network');
    report(sn.clicks === 1 && sn.with_click === 1 && sn.without_click === 3, 'kanal nätverk: 1 klick, 1 köp med och 3 utan klick', `${sn.clicks}/${sn.with_click}/${sn.without_click}`);

    // --- Listan och filtren ----------------------------------------------------------
    const list = (status: string | null, click: string | null, channel: string | null = null, days = 30, limit = 50, offset = 0) =>
      v<{ total: number; rows: { id: string }[] }>(`select public.admin_conversions_list($1, $2, $3, $4, $5, $6, $7) as v`, [days, org, channel, status, click, limit, offset]);
    const all = await list(null, null);
    report(all.total === 8 && all.rows.length === 8, 'listan: 8 köp i 30 dagar', String(all.total));
    report((await list('confirmed', null)).total === 2, 'filter status Confirmed: 2');
    report((await list(null, 'without')).total === 3 && (await list(null, 'with')).total === 5, 'filter med/utan Kroona-klick: 5 och 3');
    report((await list(null, null, 'network')).total === 4, 'filter kanal nätverk: 4');
    report((await list('paid', null, 'direct')).total === 1, 'filter Paid och direkt: 1');
    const p1 = await list(null, null, null, 30, 3, 0);
    const p3 = await list(null, null, null, 30, 3, 6);
    report(p1.rows.length === 3 && p3.rows.length === 2 && p1.total === 8, 'sidvisning: 3 + … + 2 av 8');

    // --- Klick, avvisningar, Awin, Ett köp ------------------------------------------
    const clicks = await v<{ click_id: string; converted: boolean; logged_in: boolean }[]>(`select public.admin_clicks(30, $1, null, 200) as v`, [org]);
    report(clicks.length === 4 && clicks.filter((k) => k.converted).length === 3 && clicks.every((k) => !k.logged_in),
      'klicken: 4 i perioden, 3 ledde till köp, alla gäster', `${clicks.length}/${clicks.filter((k) => k.converted).length}`);
    const rej = await v<{ payload: { truncated?: boolean; preview?: string } }[]>(`select public.admin_rejections(100, $1) as v`, [org]);
    report(rej.length === 2 && rej.some((r) => r.payload.truncated && (r.payload.preview?.length ?? 0) <= 2000), 'avvisningarna: 2, kroppen över 2 kB kortas');
    const nts = await v<{ transaction_id: string; problem: string | null }[]>(`select public.admin_network_transactions(500, true) as v`);
    const mine = Object.fromEntries(nts.filter((t) => t.transaction_id.startsWith(`E4-${tag}-`)).map((t) => [t.transaction_id.split('-').pop(), t.problem]));
    report(
      mine.N3 === 'invalid_amount' && mine.N4 === 'unknown_advertiser' && mine.N5 === 'format' && mine.N6 === 'paid_conflict' && Object.keys(mine).length === 4,
      'Awin-problem: ogiltigt belopp, okänd annonsör, format och paid_conflict (bara problem)', JSON.stringify(mine),
    );
    const n1 = await v<{ network: { status: string } | null; match_status: string; click: { click_id: string } | null }>(`select public.admin_conversion($1) as v`, [N1.conversion_id]);
    const d1 = await v<{ logged_in: boolean; is_test: boolean; network: unknown; click: { target_url: string } }>(`select public.admin_conversion($1) as v`, [D1]);
    report(n1.network?.status === 'pending' && n1.match_status === 'matched' && n1.click?.click_id === K3, 'Ett köp (nätverk): Awins status och det matchade klicket');
    report(d1.logged_in === false && d1.is_test && d1.network === null && !!d1.click.target_url, 'Ett köp (direkt): gäst, test, klickets adress');
    const orgs = await v<{ id: string }[]>(`select public.admin_conversion_organizations() as v`);
    report(orgs.some((o) => o.id === org), 'organisationen finns i filtret');

    await secretChecks(report, pg, await allOutputs(pg, org, [D1, N1.conversion_id!]), 'påhittade data');
  } finally {
    await pg.query('rollback');
  }
  const after = await q(`select id, status, updated_at from public.conversions order by id`);
  report(JSON.stringify(before) === JSON.stringify(after), 'inga påhittade köp ligger kvar och befintliga köp är orörda', `${after.length} köp`);
}
