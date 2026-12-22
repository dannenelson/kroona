/// <reference types="node" />
// Enhetstest för Apples klienthemlighet (brief 147), körs av db:verify och går
// att köra för sig: npx tsx scripts/verify-apple-secret.ts
// En egen testnyckel (P-256) skapas här; Daniels riktiga nyckel används aldrig.
// Kontrollerar header (ES256, kid), fälten (iss, iat, exp högst 5 minuter, aud,
// sub), att signaturen går att verifiera med den publika nyckeln, och att .p8
// med riktiga radbrytningar och med "\n" ger samma nyckel.
import { generateKeyPairSync, verify } from 'node:crypto';
import { APPLE_CLIENT_ID, appleClientSecret, appleSubOf, exchangeCode, revokeToken } from '../supabase/functions/_shared/apple';

type Report = (ok: boolean, label: string, detail?: string) => void;

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

export async function checkAppleSecret(report: Report) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const now = 1_800_000_000;
  const config = { teamId: 'TEAMID1234', keyId: 'KEYID56789', privateKey: pem, clientId: APPLE_CLIENT_ID };

  const jwt = await appleClientSecret(config, now);
  const [h, p, s] = jwt.split('.');
  const header = decode(h);
  const payload = decode(p);
  report(
    header.alg === 'ES256' && header.kid === config.keyId && header.typ === 'JWT' && Object.keys(header).length === 3,
    'Apples klienthemlighet: header { alg: ES256, kid, typ }',
    JSON.stringify(header),
  );
  report(
    payload.iss === config.teamId &&
      payload.iat === now &&
      payload.exp === now + 300 &&
      payload.aud === 'https://appleid.apple.com' &&
      payload.sub === 'com.kroona.app' &&
      Object.keys(payload).length === 5,
    'Apples klienthemlighet: iss (team), iat, exp 5 minuter, aud appleid.apple.com, sub com.kroona.app',
    JSON.stringify(payload),
  );

  const signature = Buffer.from(s, 'base64url');
  const valid =
    signature.length === 64 &&
    verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature);
  report(valid, 'Apples klienthemlighet: signaturen (r || s, 64 byte) går att verifiera med den publika nyckeln');

  const otherKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey;
  const wrong = verify('sha256', Buffer.from(`${h}.${p}`), { key: otherKey, dsaEncoding: 'ieee-p1363' }, signature);
  report(!wrong, 'Apples klienthemlighet: en annan nyckel godtar inte signaturen');

  // Secrets klistras ofta in med "\n" i stället för radbrytningar.
  const escaped = pem.trim().replace(/\n/g, '\\n');
  const fromEscaped = await appleClientSecret({ ...config, privateKey: escaped }, now);
  const [eh, ep, es] = fromEscaped.split('.');
  const escapedOk =
    !escaped.includes('\n') &&
    verify('sha256', Buffer.from(`${eh}.${ep}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(es, 'base64url'));
  report(escapedOk, 'Apples klienthemlighet: nyckeln med "\\n" i stället för radbrytningar fungerar');

  const bad = await appleClientSecret({ ...config, privateKey: 'inte en nyckel' }, now).then(
    () => false,
    () => true,
  );
  report(bad, 'Apples klienthemlighet: en ogiltig nyckel ger ett fel');

  const subs = [
    appleSubOf({ identities: [{ provider: 'email', id: 'x' }, { provider: 'apple', id: 'p', identity_data: { sub: 's' } }] }) === 's',
    appleSubOf({ identities: [{ provider: 'apple', id: 'p' }] }) === 'p',
    appleSubOf({ identities: [{ provider: 'email', id: 'x' }] }) === null,
    appleSubOf({ identities: null }) === null,
  ];
  report(subs.every(Boolean), 'Apple-identiteten: sub ur identity_data, annars id, null utan Apple', subs.join(' '));

  // Apples svar med en låtsad fetch (inget anrop till Apple): bara felkoden går vidare.
  const realFetch = globalThis.fetch;
  const answer = (status: number, body: string) => {
    globalThis.fetch = (async () => new Response(body, { status })) as typeof fetch;
  };
  const idToken = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
  try {
    answer(400, JSON.stringify({ error: 'invalid_grant', error_description: 'hemligt' }));
    const grant = await exchangeCode(config, 'kod');
    answer(400, JSON.stringify({ error: 'invalid_client' }));
    const client = await exchangeCode(config, 'kod');
    answer(500, '<html>något annat med data</html>');
    const other = await exchangeCode(config, 'kod');
    report(
      JSON.stringify([grant, client, other]) ===
        JSON.stringify([
          { ok: false, error: 'invalid_grant' },
          { ok: false, error: 'invalid_client' },
          { ok: false, error: 'apple_error' },
        ]),
      'Apples fel: invalid_grant och invalid_client skiljs åt, annat blir apple_error, inget mer följer med',
      JSON.stringify([grant, client, other]),
    );
    answer(200, JSON.stringify({ refresh_token: 'rt', id_token: idToken({ sub: '001.abc', aud: APPLE_CLIENT_ID }) }));
    const ok = await exchangeCode(config, 'kod');
    answer(200, JSON.stringify({ id_token: idToken({ sub: '001.abc' }) }));
    const missing = await exchangeCode(config, 'kod');
    report(
      ok.ok && ok.refreshToken === 'rt' && ok.sub === '001.abc' && ok.aud === APPLE_CLIENT_ID && !missing.ok && missing.error === 'bad_response',
      'Apples svar: refresh_token, sub och aud läses; saknad token ger bad_response',
    );
    const noKey = await exchangeCode({ ...config, privateKey: 'fel' }, 'kod');
    report(!noKey.ok && noKey.error === 'invalid_key', 'Apples anrop: en nyckel som inte går att läsa ger invalid_key utan anrop');
    answer(200, '');
    const revoked = await revokeToken(config, 'rt');
    answer(400, JSON.stringify({ error: 'invalid_client' }));
    const notRevoked = await revokeToken(config, 'rt');
    globalThis.fetch = (async () => {
      throw new TypeError('network');
    }) as typeof fetch;
    const offline = await revokeToken(config, 'rt');
    report(
      revoked.ok && !notRevoked.ok && notRevoked.error === 'invalid_client' && !offline.ok && offline.error === 'network',
      'Apples återkallelse: 200 = återkallad, fel ger felkoden, nätverksfel ger network',
    );
  } finally {
    globalThis.fetch = realFetch;
  }
}

// Körs direkt (inte via db:verify).
if (require.main === module) {
  let failed = 0;
  void checkAppleSecret((ok, label, detail) => {
    if (!ok) failed++;
    console.log(`${ok ? '✅' : '❌'} ${label}${!ok && detail ? ` (${detail})` : ''}`);
  }).then(() => process.exit(failed ? 1 : 0));
}
