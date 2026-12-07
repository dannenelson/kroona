/// <reference types="node" />
// Kontroller för frakten i erbjudanderaden (brief 115), körs av db:verify.
// Beloppet läses bara ur texter som anger det uttryckligen; allt annat är okänt.
import type { Client } from 'pg';
import { shippingCost, shippingLabel, sortOfferGroups, sortOffers } from '../lib/offerShipping';

type Report = (ok: boolean, label: string, detail?: string) => void;

const CASES: [string, number, number | undefined][] = [
  ['Fri frakt', 100, 0],
  ['Frakt 49 kr', 100, 49],
  ['Frakt 49,50 kr', 100, 49.5],
  ['Fri frakt över 500 kr, Sverige (demo)', 650, 0],
  ['Fri frakt över 500 kr, Sverige (demo)', 400, undefined],
  ['Leverans 1–3 dagar, Sverige (demo)', 100, undefined],
  ['Skickas eller hämtas i Uppsala (demo)', 100, undefined],
  ['', 100, undefined],
];

export async function checkShipping(pg: Client, report: Report) {
  const wrong = CASES.filter(([shipping, price, want]) => shippingCost({ shipping, price }) !== want).map(
    ([shipping, price, want]) => `"${shipping}" (${price}) → ${shippingCost({ shipping, price })}, väntat ${want}`,
  );
  report(wrong.length === 0, `frakten: ${CASES.length} texter ger belopp bara när de anger det`, wrong.join('; '));
  report(shippingLabel({ shipping: 'Frakt 49 kr', price: 1 }) === 'Frakt 49 kr' && shippingLabel({ shipping: 'Fri frakt', price: 1 }) === 'Fri frakt', 'fraktraden under priset: "Fri frakt" och "Frakt 49 kr"');

  // "Inkl. frakt": priset plus frakt styr ordningen, okänd frakt sist, fri frakt = 0.
  const offers = [
    { id: 'a', price: 500, shipping: 'Frakt 99 kr' },
    { id: 'b', price: 550, shipping: 'Fri frakt' },
    { id: 'c', price: 400, shipping: 'Leverans 1–3 dagar' },
    { id: 'd', price: 560, shipping: 'Frakt 0,50 kr' },
  ];
  const off = sortOffers(offers, false).map((o) => o.id).join('');
  const on = sortOffers(offers, true).map((o) => o.id).join('');
  report(off === 'cabd' && on === 'bdac', 'Inkl. frakt: av sorterar på varans pris, på på pris med frakt och okänd frakt sist', `av ${off}, på ${on}`);
  const groups = sortOfferGroups(
    [
      { name: 'x', offers: [offers[0], offers[2]] },
      { name: 'y', offers: [offers[1]] },
    ],
    true,
  );
  report(groups.map((g) => g.name).join('') === 'yx' && groups[1].offers[0].id === 'a', 'Inkl. frakt: begagnat per tjänst sorteras inom och mellan grupperna');

  // Slut i lager sist (brief 116), oavsett pris och Inkl. frakt; okänt lager räknas inte som slut.
  const stocked = [
    { id: 'o', price: 100, shipping: 'Fri frakt', stock: 'out_of_stock' as const },
    { id: 'n', price: 300, shipping: 'Frakt 49 kr', stock: undefined },
    { id: 'i', price: 200, shipping: 'Frakt 49 kr', stock: 'in_stock' as const },
    { id: 'p', price: 50, shipping: 'Frakt 49 kr', stock: 'out_of_stock' as const },
  ];
  const stockOff = sortOffers(stocked, false).map((o) => o.id).join('');
  const stockOn = sortOffers(stocked, true).map((o) => o.id).join('');
  report(stockOff === 'inpo' && stockOn === 'inpo', 'slut i lager sist, med Inkl. frakt av och på, okänt lager inte som slut', `av ${stockOff}, på ${stockOn}`);

  // Inläsningens texter ("Frakt N kr", "Fri frakt") ska alla ge ett belopp.
  const imported = (
    await pg.query<{ shipping: string; price: number }>(
      `select distinct shipping, price_minor / 100.0 price from public.offers where source_id is not null and shipping is not null limit 500`,
    )
  ).rows;
  const unread = imported.filter((r) => shippingCost({ shipping: r.shipping, price: Number(r.price) }) === undefined).map((r) => r.shipping);
  report(unread.length === 0, `inlästa erbjudanden: alla ${imported.length} fraktexter ger ett belopp`, [...new Set(unread)].slice(0, 5).join('; '));
}
