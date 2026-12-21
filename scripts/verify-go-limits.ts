/// <reference types="node" />
// Spärren på klicken i go (brief 138), körs av db:verify mot den riktiga
// databasen och den deployade funktionen. Fallen 1–6 i briefen. Kräver
// migrationen go_rate, go deployad med spärren och secreten GO_RATE_SECRET.
// Innan migrationen är körd syns det i utskriften och kontrollerna hoppas över
// (räknas inte som godkända). Skriptet tar bort sina klick och sina rader i
// private.go_rate efteråt.
//
// Alla GET från skriptet kommer från samma IP, alltså samma nyckel. Fall 2
// fyller nyckelns tak och körs därför sist; räkningen utgår från de rader
// nyckeln redan har i fönstret och görs i private.go_rate, inte via Location.
//
// Bara erbjudanden vars säljare har en kanal som bär click_id i länken
// (direct, eller network med Awin). Kanal none får länken orörd: klicket
// sparas ändå, men syns inte i Location. Städningen går via spärrtabellen:
// alla rader för testets nycklar (IP och testgästen) som skapats under
// körningen, och klicken de pekar på.
import type { Client } from 'pg';
import { env } from './lib/env';

type Report = (ok: boolean, label: string, detail?: string) => void;
type Account = { id: string; token: string };
type Deps = { pg: Client; report: Report; guest: () => Promise<Account> };

const GO = `${env.url}/functions/v1/go`;
/** Samma tal som GO_LIMITS i supabase/functions/go/index.ts. */
const WINDOW_MINUTES = 10;
const MAX_PER_KEY = 30;
const CLICK = /(?:cid|clickref)=(kr_[a-z0-9]{12})/;

type OfferRow = { id: string; url: string };

export async function checkGoLimits({ pg, report, guest }: Deps) {
  const migrated = (await pg.query(`select to_regclass('private.go_rate') is not null as ok`)).rows[0].ok;
  if (!migrated) {
    console.log('⚠️  spärren i go: INTE KONTROLLERAT (kör migrationen 20261221100000_go_rate)');
    return;
  }
  const count = async (sql: string, params: unknown[] = []) => Number((await pg.query(sql, params)).rows[0].n);
  const created: string[] = [];
  const runStart = (await pg.query<{ t: Date }>(`select now() as t`)).rows[0].t;
  const keys: string[] = [];
  const keep = (id: string | null | undefined) => {
    if (id) created.push(id);
    return id ?? null;
  };

  // Aktiva erbjudanden med länk och spårbar kanal, som går att nå via GET (även dolda säljare).
  const TRACKED = `from public.offers o
       join public.organizations s on s.id = o.seller_organization_id
       left join public.sources src on src.id = o.source_id
       where o.status = 'active' and o.url is not null
         and (s.commercial_mode = 'direct' or (s.commercial_mode = 'network' and src.network = 'awin'))`;
  const offers = (
    await pg.query<OfferRow>(`select o.id, o.url ${TRACKED} and s.status in ('active', 'hidden') order by o.id`)
  ).rows;
  // POST som vanlig användare kräver en aktiv säljare.
  const postable = (
    await pg.query<OfferRow>(`select o.id, o.url ${TRACKED} and s.status = 'active' order by o.id limit 2`)
  ).rows;
  if (offers.length < MAX_PER_KEY + 4 || postable.length < 2) {
    report(false, 'spärren i go: för få aktiva erbjudanden att prova med', `${offers.length} st`);
    return;
  }

  const get = (offerId: string, init: RequestInit = {}) =>
    fetch(`${GO}/${offerId}`, { redirect: 'manual', ...init });
  const post = (offerId: string, token: string) =>
    fetch(GO, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: env.anonKey, 'content-type': 'application/json' },
      body: JSON.stringify({ offer_id: offerId, origin: 'product_detail' }),
    });
  const clicksFor = (offerId: string) => count(`select count(*) as n from public.clicks where offer_id = $1`, [offerId]);

  try {
    // 1. Två GET inom fönstret: en rad, samma click_id.
    const [a, bot, head] = offers;
    const before1 = await clicksFor(a.id);
    const g1 = await get(a.id);
    const g2 = await get(a.id);
    const id1 = keep(g1.headers.get('location')?.match(CLICK)?.[1]);
    const id2 = g2.headers.get('location')?.match(CLICK)?.[1] ?? null;
    const added1 = (await clicksFor(a.id)) - before1;
    const rate1 = id1
      ? (await pg.query<{ visitor_key: string | null }>(`select visitor_key from private.go_rate where click_id = $1`, [id1])).rows[0]
      : undefined;
    report(
      g1.status === 302 && g2.status === 302 && !!id1 && id1 === id2 && added1 === 1,
      '1. två GET mot samma erbjudande inom 10 minuter ger en rad och samma click_id',
      `${added1} rad(er), ${id1 ?? '–'} / ${id2 ?? '–'}${!rate1 ? ', ingen rad i go_rate (go inte deployad med spärren?)' : rate1.visitor_key ? '' : ', ingen nyckel (GO_RATE_SECRET saknas?)'}`,
    );

    // 3. Förhandsvisning och HEAD: 302 till butikens vanliga adress, ingen rad.
    const beforeBot = await clicksFor(bot.id);
    const b = await get(bot.id, { headers: { 'user-agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' } });
    report(
      b.status === 302 && b.headers.get('location') === bot.url && (await clicksFor(bot.id)) === beforeBot,
      '3. user agent facebookexternalhit ger 302 utan click_id och ingen rad',
      `${b.status}`,
    );
    const beforeHead = await clicksFor(head.id);
    const h = await get(head.id, { method: 'HEAD' });
    report(
      h.status === 302 && h.headers.get('location') === head.url && (await clicksFor(head.id)) === beforeHead,
      '3. HEAD ger 302 utan click_id och ingen rad',
      `${h.status}`,
    );

    // 4. POST med samma användare två gånger: samma click_id.
    const user = await guest();
    keys.push(`u:${user.id}`);
    const p1 = (await (await post(postable[0].id, user.token)).json().catch(() => ({}))) as { url?: string; click_id?: string | null };
    const p2 = (await (await post(postable[0].id, user.token)).json().catch(() => ({}))) as { url?: string; click_id?: string | null };
    keep(p1.click_id);
    report(
      !!p1.click_id && p1.click_id === p2.click_id && p1.url === p2.url,
      '4. POST med samma användare två gånger ger samma click_id',
      `${p1.click_id ?? '–'} / ${p2.click_id ?? '–'}`,
    );

    // 6. Ett vanligt köp i appen: POST ger ett klick med click_id, som i brief 103.
    const p3res = await post(postable[1].id, user.token);
    const p3 = (await p3res.json().catch(() => ({}))) as { url?: string; click_id?: string | null };
    keep(p3.click_id);
    const row6 = p3.click_id
      ? (await pg.query(`select user_id, origin, target_url from public.clicks where click_id = $1`, [p3.click_id])).rows[0]
      : undefined;
    report(
      p3res.status === 200 && !!row6 && row6.user_id === user.id && row6.origin === 'product_detail' &&
        row6.target_url === p3.url && !!p3.url?.includes(p3.click_id ?? '-'),
      '6. ett vanligt köp i appen ger ett klick med click_id',
      `${p3res.status}`,
    );

    // 5. Ingen IP-adress i klartext i spärrtabellen, och inga kolumner för IP eller user agent.
    const badKeys = await count(
      `select count(*) as n from private.go_rate
       where visitor_key is not null and visitor_key !~ '^(u:[0-9a-f-]{36}|ip:[0-9a-f]{64})$'
          or visitor_key ~ '[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}'`,
    );
    const ipColumns = await count(
      `select count(*) as n from information_schema.columns
       where (table_schema, table_name) in (('public', 'clicks'), ('private', 'go_rate'))
         and (column_name ~* '(^|_)ip($|_)|agent|cookie')`,
    );
    report(badKeys === 0 && ipColumns === 0, '5. spärrtabellen innehåller ingen IP-adress i klartext', `${badKeys} nycklar, ${ipColumns} kolumner`);

    // 2. Taket per nyckel: fyll upp till 30 nya klick, det 31:a räknas inte.
    const key = rate1?.visitor_key ?? null;
    if (key) keys.push(key);
    if (!key) {
      report(false, '2. det 31:a klicket ger 302 utan click_id och ingen rad', 'ingen IP-nyckel att prova med');
    } else {
      const used = (
        await pg.query<{ offer_id: string }>(
          `select offer_id from private.go_rate where visitor_key = $1 and created_at > now() - make_interval(mins => $2)`,
          [key, WINDOW_MINUTES],
        )
      ).rows;
      const usedOffers = new Set(used.map((r) => r.offer_id));
      const fresh = offers.filter((o) => !usedOffers.has(o.id));
      const toFill = MAX_PER_KEY - used.length;
      for (const o of fresh.slice(0, Math.max(0, toFill))) {
        const r = await get(o.id);
        keep(r.headers.get('location')?.match(CLICK)?.[1]);
      }
      const inWindow = () =>
        count(
          `select count(*) as n from private.go_rate where visitor_key = $1 and created_at > now() - make_interval(mins => $2)`,
          [key, WINDOW_MINUTES],
        );
      const full = await inWindow();
      const filled = full - used.length;
      const last = fresh[Math.max(0, toFill)];
      const beforeLast = await clicksFor(last.id);
      const over = await get(last.id);
      const overLocation = over.headers.get('location') ?? '';
      keep(overLocation.match(CLICK)?.[1]);
      report(
        full === MAX_PER_KEY && over.status === 302 && overLocation === last.url &&
          (await clicksFor(last.id)) === beforeLast && (await inWindow()) === MAX_PER_KEY,
        `2. ${MAX_PER_KEY + 1}:a klicket från samma nyckel ger 302 utan click_id och ingen rad`,
        `${used.length} i fönstret före, ${filled} nya, sista ${over.status}`,
      );
    }
  } finally {
    // Alla rader för testets nycklar från körningen, och klicken de pekar på.
    const fromRate = (
      await pg.query<{ click_id: string }>(
        `delete from private.go_rate where visitor_key = any($1) and created_at >= $2 returning click_id`,
        [keys, runStart],
      )
    ).rows.map((r) => r.click_id);
    const all = [...new Set([...created, ...fromRate])];
    if (all.length) {
      await pg.query(`delete from private.go_rate where click_id = any($1)`, [all]);
      await pg.query(`delete from public.clicks where click_id = any($1)`, [all]);
    }
    const left =
      (await count(`select count(*) as n from public.clicks where click_id = any($1)`, [all])) +
      (await count(`select count(*) as n from private.go_rate where click_id = any($1)`, [all])) +
      (await count(`select count(*) as n from private.go_rate where visitor_key = any($1) and created_at >= $2`, [keys, runStart]));
    report(left === 0, 'spärrens testklick och rader i go_rate är borttagna', `${all.length} st`);
  }
}
