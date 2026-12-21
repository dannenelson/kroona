/// <reference types="node" />
// Kontroll av klicket (brief 103, steg E1) och av köp, retur och provision
// (brief 104, steg E2, se scripts/lib/conversion-checks.ts) och köpen från Awin
// (brief 105, steg E3, se scripts/lib/network-checks.ts). Skriver ✅ eller ❌ per kontroll och
// avslutas med felkod om något fallerar.
//
// Kör: npm run tracking:verify
// Förutsätter: migrationen för clicks, Edge Function go deployad och Testbutiken
// inläst med v5 (supabase/fixtures/feeds/testbutiken-v5.csv).
// Skriptet tar bort sina egna klick efteråt. Vägen för Kroona-admin (dold säljare
// via POST) provas i telefonen, eftersom skripten inte har någon admin-inloggning.
import { createClient } from '@supabase/supabase-js';
import { Client } from 'pg';
import { dbConfig, env } from './lib/env';
import { testGuest } from './lib/test-guest';
import { cleanupConversions, conversionChecks } from './lib/conversion-checks';
import { cleanupNetwork, networkChecks, networkUnitTests } from './lib/network-checks';
import { awinTarget, buildTarget, directTarget, newClickId } from '../supabase/functions/go/link';

let failures = 0;
function report(ok: boolean, label: string, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` (${detail})` : ''}`);
}

const GO = `${env.url}/functions/v1/go`;
const DAY = 24 * 60 * 60 * 1000;

type ClickRow = {
  click_id: string;
  offer_id: string;
  product_id: string;
  seller_organization_id: string;
  source_id: string | null;
  channel: string;
  network: string | null;
  user_id: string | null;
  origin: string;
  target_url: string;
  created_at: Date;
  valid_until: Date;
};

function unitTests() {
  console.log('Länkfunktionen');
  const id = 'kr_abc123def456';
  const eq = (label: string, actual: string, expected: string) =>
    report(actual === expected, label, actual === expected ? '' : `fick ${actual}`);

  eq(
    'cread.php: clickref före ued, ued orörd',
    awinTarget('https://www.awin1.com/cread.php?awinmid=12846&awinaffid=1326957&ued=https%3A%2F%2Fwww.homeroom.se%2Fx%3Fa%3D1', id).url,
    `https://www.awin1.com/cread.php?awinmid=12846&awinaffid=1326957&clickref=${id}&ued=https%3A%2F%2Fwww.homeroom.se%2Fx%3Fa%3D1`,
  );
  eq(
    'cread.php: okodad ued med egna parametrar lämnas orörd',
    awinTarget('https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&ued=https://shop.se/x?clickref=keep&b=2#frag', id).url,
    `https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&clickref=${id}&ued=https://shop.se/x?clickref=keep&b=2#frag`,
  );
  eq(
    'pclick.php: clickref före p',
    awinTarget('https://www.awin1.com/pclick.php?p=41095969014&a=1326957&m=12846', id).url,
    `https://www.awin1.com/pclick.php?clickref=${id}&p=41095969014&a=1326957&m=12846`,
  );
  eq(
    'befintlig clickref ersätts',
    awinTarget('https://www.awin1.com/pclick.php?a=1326957&clickref=gammal&p=41095969014&m=12846', id).url,
    `https://www.awin1.com/pclick.php?a=1326957&clickref=${id}&p=41095969014&m=12846`,
  );
  eq(
    'befintlig clickref före ued ersätts',
    awinTarget('https://www.awin1.com/cread.php?clickref=gammal&awinmid=1&ued=https%3A%2F%2Fa.se', id).url,
    `https://www.awin1.com/cread.php?awinmid=1&clickref=${id}&ued=https%3A%2F%2Fa.se`,
  );
  eq('direkt utan ?', directTarget('https://testbutik.kroona.com/p/TB-1001', id), `https://testbutik.kroona.com/p/TB-1001?cid=${id}`);
  eq('direkt med ?', directTarget('https://testbutik.kroona.com/p/TB-1001?c=rod&s=m', id), `https://testbutik.kroona.com/p/TB-1001?c=rod&s=m&cid=${id}`);
  eq('direkt med #', directTarget('https://testbutik.kroona.com/p/TB-1001#bilder', id), `https://testbutik.kroona.com/p/TB-1001?cid=${id}#bilder`);
  eq('direkt med ? och #', directTarget('https://testbutik.kroona.com/p/TB-1001?c=rod#bilder', id), `https://testbutik.kroona.com/p/TB-1001?c=rod&cid=${id}#bilder`);
  eq('direkt: befintlig cid ersätts', directTarget('https://testbutik.kroona.com/p/1?cid=gammal&c=1', id), `https://testbutik.kroona.com/p/1?c=1&cid=${id}`);
  const other = buildTarget('https://track.adtraction.com/t/t?a=1', id, 'network', 'adtraction');
  report(other.url === 'https://track.adtraction.com/t/t?a=1' && !!other.warning, 'annat nätverk: länken oförändrad, med varning');
  const ids = Array.from({ length: 500 }, newClickId);
  report(ids.every((i) => /^kr_[a-z0-9]{12}$/.test(i)) && new Set(ids).size === ids.length, 'click_id: kr_ + 12 tecken a–z0–9, unika', ids[0]);
  let threw = false;
  try {
    buildTarget('https://a.se', 'fel', 'direct', null);
  } catch {
    threw = true;
  }
  report(threw, 'ogiltigt click_id avvisas');
}

async function main() {
  unitTests();
  await networkUnitTests(report);

  const pg = new Client(dbConfig);
  await pg.connect();
  const q = async <T>(sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as T[];
  const created: string[] = [];
  const clickRow = async (clickId: string) =>
    (await q<ClickRow>(`select * from public.clicks where click_id = $1`, [clickId]))[0];
  // Spärren i go (brief 138) gör samma klick inom 10 minuter till ett. Skriptet
  // vill ha nya klick varje gång, så spärrens rad för varje klick tas bort direkt.
  const hasRate = (await q<{ ok: boolean }>(`select to_regclass('private.go_rate') is not null as ok`))[0].ok;
  const forgetRate = async (clickId: string | undefined | null) => {
    if (hasRate && clickId) await pg.query(`delete from private.go_rate where click_id = $1`, [clickId]);
  };

  try {
    // --- Databasen -----------------------------------------------------------------
    console.log('\nDatabasen');
    const modes = Object.fromEntries(
      (await q<{ slug: string; commercial_mode: string }>(
        `select slug, commercial_mode from public.organizations where slug in ('homeroom', 'testbutiken', 'testmarket')`,
      )).map((r) => [r.slug, r.commercial_mode]),
    );
    report(
      modes.homeroom === 'network' && modes.testbutiken === 'direct' && modes.testmarket === 'direct',
      'commercial_mode: HomeRoom network, Testbutiken och Testmärket direct',
      JSON.stringify(modes),
    );

    const anon = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const guest = await testGuest();
    const leaks: string[] = [];
    for (const [who, client] of [['anon', anon], ['gäst', guest.client]] as const) {
      const read = await client.from('clicks').select('click_id').limit(1);
      if (!read.error && (read.data ?? []).length > 0) leaks.push(`${who} läser`);
      const write = await client.from('clicks').insert({
        click_id: newClickId(), seller_organization_id: '00000000-0000-0000-0000-000000000000',
        channel: 'direct', origin: 'web', target_url: 'https://a.se',
      });
      if (!write.error) leaks.push(`${who} skriver`);
    }
    report(leaks.length === 0, 'anon och en vanlig användare kan inte läsa eller skriva clicks', leaks.join(', '));

    const offerOf = async (sql: string) => (await q<{ id: string; url: string }>(sql))[0];
    const homeroom = await offerOf(
      `select o.id, o.url from public.offers o join public.sources s on s.id = o.source_id
       where s.slug = 'homeroom-awin' and o.status = 'active' and o.url is not null order by o.id limit 1`,
    );
    const testshop = await offerOf(
      `select o.id, o.url from public.offers o join public.sources s on s.id = o.source_id
       where s.slug = 'testbutiken' and o.status = 'active' order by o.seller_item_id limit 1`,
    );
    const expired = await offerOf(
      `select o.id, o.url from public.offers o join public.sources s on s.id = o.source_id
       where s.slug = 'testbutiken' and o.status = 'expired' limit 1`,
    );

    // --- POST med gästens JWT --------------------------------------------------------
    console.log('\nPOST (appen)');
    const post = async (offerId: string, origin = 'product_detail', token = guest.token) => {
      const res = await fetch(GO, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, apikey: env.anonKey, 'content-type': 'application/json' },
        body: JSON.stringify({ offer_id: offerId, origin }),
      });
      await forgetRate(((await res.clone().json().catch(() => ({}))) as { click_id?: string }).click_id);
      return res;
    };
    const res = await post(homeroom.id);
    const body = (await res.json().catch(() => ({}))) as { url?: string; click_id?: string };
    if (body.click_id) created.push(body.click_id);
    const row = body.click_id ? await clickRow(body.click_id) : undefined;
    report(res.status === 200 && !!row, 'POST svarar { url, click_id } och sparar klicket', `${res.status}`);
    if (row) {
      const days = (row.valid_until.getTime() - row.created_at.getTime()) / DAY;
      report(
        row.user_id === guest.id && row.origin === 'product_detail' && row.channel === 'network' && row.network === 'awin',
        'klicket har gästens user_id, origin product_detail och kanal network/awin',
        `${row.channel}/${row.network}, ${row.origin}`,
      );
      report(Math.abs(days - 30) < 1 / 24, 'valid_until = created_at + 30 dagar', `${days.toFixed(3)} dagar`);
      report(
        row.target_url === body.url && /pclick\.php\?clickref=kr_[a-z0-9]{12}&p=/.test(row.target_url) &&
          row.target_url.includes(`clickref=${row.click_id}`),
        'HomeRoom: clickref före p, samma som target_url',
        row.target_url,
      );
      report(row.offer_id === homeroom.id && !!row.product_id && !!row.seller_organization_id && !!row.source_id, 'erbjudande, produkt, säljare och källa sparas');
    }
    const fakeUser = await post(homeroom.id, 'product_detail', env.anonKey);
    const fakeBody = (await fakeUser.json().catch(() => ({}))) as { click_id?: string };
    if (fakeBody.click_id) created.push(fakeBody.click_id);
    const fakeRow = fakeBody.click_id ? await clickRow(fakeBody.click_id) : undefined;
    report(fakeUser.status === 200 && fakeRow?.user_id === null, 'POST med bara den publika nyckeln: klicket sparas utan user_id');
    const badOrigin = await post(homeroom.id, 'hemsidan');
    report(badOrigin.status === 400, 'okänd origin ger 400', `${badOrigin.status}`);

    // --- GET utan JWT ------------------------------------------------------------------
    console.log('\nGET (webben)');
    const get = async (offerId: string, from?: string) => {
      const res = await fetch(`${GO}/${offerId}${from ? `?from=${from}` : ''}`, { redirect: 'manual' });
      await forgetRate((res.headers.get('location') ?? '').match(/(?:cid|clickref)=(kr_[a-z0-9]{12})/)?.[1]);
      return res;
    };
    const g = await get(testshop.id);
    const location = g.headers.get('location') ?? '';
    const gClick = location.match(/cid=(kr_[a-z0-9]{12})/)?.[1];
    if (gClick) created.push(gClick);
    const gRow = gClick ? await clickRow(gClick) : undefined;
    report(g.status === 302 && !!gRow, 'GET utan JWT ger 302 och sparar klicket', `${g.status}`);
    report(
      gRow?.user_id === null && gRow?.origin === 'web' && gRow?.channel === 'direct' && gRow?.network === null,
      'klicket har user_id null, origin web och kanal direct',
    );
    report(
      location === `${testshop.url}?cid=${gClick}` && location.startsWith('https://testbutik.kroona.com/p/'),
      'Testbutiken: cid på butikens länk (dold säljare godtas via GET)',
      location,
    );
    const gFrom = await get(homeroom.id, 'dialog');
    const fromClick = (gFrom.headers.get('location') ?? '').match(/clickref=(kr_[a-z0-9]{12})/)?.[1];
    if (fromClick) created.push(fromClick);
    report(gFrom.status === 302 && (fromClick ? (await clickRow(fromClick))?.origin === 'dialog' : false), 'GET med ?from=dialog ger origin dialog');

    // --- Avvisade ----------------------------------------------------------------------
    console.log('\nAvvisade');
    const before = Number((await q<{ n: string }>(`select count(*) as n from public.clicks`))[0].n);
    const expiredGet = expired ? await get(expired.id) : null;
    report(!!expiredGet && expiredGet.status === 404, 'utgånget erbjudande ger 404', `${expiredGet?.status ?? 'inget utgånget erbjudande'}`);
    const unknown = await post('00000000-0000-0000-0000-000000000000');
    const unknownGet = await get('00000000-0000-0000-0000-000000000000');
    const junk = await get('inte-ett-id');
    report(unknown.status === 404 && unknownGet.status === 404 && junk.status === 404, 'okänt id ger 404 (POST och GET)');
    const hidden = await post(testshop.id);
    report(hidden.status === 404, 'dold säljare via POST som icke-admin ger 404', `${hidden.status}`);
    const after = Number((await q<{ n: string }>(`select count(*) as n from public.clicks`))[0].n);
    report(after === before, 'avvisade anrop sparar inget klick');

    // --- E2: köp, retur och provision ------------------------------------------------
    await conversionChecks({ pg, report, guest, testshop, homeroom, created, get });

    // --- E3: köpen från Awin -------------------------------------------------------------
    await networkChecks({ pg, report, guest, homeroom, testshop, created, get });
  } finally {
    report(await cleanupNetwork(pg), 'skriptets påhittade Awin-transaktioner och deras köp är borttagna');
    report(await cleanupConversions(pg), 'skriptets köp och avvisningar är borttagna');
    if (created.length) await pg.query(`delete from public.clicks where click_id = any($1)`, [created]);
    const left = created.length
      ? Number((await q<{ n: string }>(`select count(*) as n from public.clicks where click_id = any($1)`, [created]))[0].n)
      : 0;
    report(left === 0, 'skriptets egna klick är borttagna', `${created.length} st`);
    await pg.end();
  }
  console.log(failures === 0 ? '\nAlla kontroller gick igenom.' : `\n${failures} kontroll(er) fallerade.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
