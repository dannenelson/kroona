/// <reference types="node" />
// Enhetstest för token ur en länk till en önskelista (brief 140), körs av
// db:verify och går att köra för sig: npx tsx scripts/verify-wishlist-link.ts
// Bara https://kroona.com/o/<token> och kroona://o/<token> med 16–64 tecken ur
// A–Z a–z 0–9 _ - godtas (samma regel som webbsidan, snedstreck sist tillåtet).
import { parseWishlistToken } from '../lib/wishlistLink';

type Report = (ok: boolean, label: string, detail?: string) => void;

const T16 = 'abcdEFGH1234_-xy';
const T64 = 'A'.repeat(64);
const T32 = 'Zq9_-aB3cD4eF5gH6iJ7kL8mN0pR1sT2';

export function checkWishlistLink(report: Report) {
  const accepted: [string, string][] = [
    [`https://kroona.com/o/${T32}`, T32],
    [`https://kroona.com/o/${T16}`, T16],
    [`https://kroona.com/o/${T64}`, T64],
    [`https://kroona.com/o/${T32}/`, T32],
    [`kroona://o/${T32}`, T32],
    [`kroona://o/${T32}/`, T32],
  ];
  const wrongAccepted = accepted.filter(([url, want]) => parseWishlistToken(url) !== want);
  report(wrongAccepted.length === 0, 'länken till önskelistan: rätt länkar godtas', wrongAccepted.map(([u]) => u).join(', '));

  const rejected: [string, string][] = [
    ['fel domän', `https://evil.com/o/${T32}`],
    ['fel domän (underdomän)', `https://www.kroona.com/o/${T32}`],
    ['fel domän (förlängd)', `https://kroona.com.evil.com/o/${T32}`],
    ['fel domän (användare före)', `https://kroona.com@evil.com/o/${T32}`],
    ['fel domän (versaler)', `https://KROONA.com/o/${T32}`],
    ['http', `http://kroona.com/o/${T32}`],
    ['annat schema', `exp://kroona.com/o/${T32}`],
    ['annan sökväg', `https://kroona.com/p/${T32}`],
    ['annan sökväg (app)', `kroona://product/${T32}`],
    ['utan sökväg', 'https://kroona.com/'],
    ['för kort token (15)', `https://kroona.com/o/${T16.slice(1)}`],
    ['för lång token (65)', `https://kroona.com/o/${T64}A`],
    ['otillåtet tecken', `https://kroona.com/o/${T32.slice(1)}.`],
    ['kodat tecken', `https://kroona.com/o/${T32}%20`],
    ['extra del', `https://kroona.com/o/${T32}/x`],
    ['extra del (app)', `kroona://o/${T32}/x`],
    ['frågetecken', `https://kroona.com/o/${T32}?a=1`],
    ['#', `https://kroona.com/o/${T32}#x`],
    ['två snedstreck sist', `https://kroona.com/o/${T32}//`],
    ['mellanslag före', ` https://kroona.com/o/${T32}`],
    ['radbrytning efter', `https://kroona.com/o/${T32}\n`],
    ['vanlig text', `kolla in ${T32}`],
    ['bara token', T32],
    ['tom', ''],
  ];
  const wrongRejected = rejected.filter(([, url]) => parseWishlistToken(url) !== null);
  report(
    wrongRejected.length === 0,
    'länken till önskelistan: fel domän, http, andra sökvägar, för kort token och extra delar nekas',
    wrongRejected.map(([why]) => why).join(', '),
  );

  const empty = [null, undefined].every((v) => parseWishlistToken(v) === null);
  report(empty, 'länken till önskelistan: null och undefined ger null');
}

// Körs direkt (inte via db:verify).
if (require.main === module) {
  let failed = 0;
  checkWishlistLink((ok, label, detail) => {
    if (!ok) failed++;
    console.log(`${ok ? '✅' : '❌'} ${label}${!ok && detail ? ` (${detail})` : ''}`);
  });
  process.exit(failed ? 1 : 0);
}
