/// <reference types="node" />
// Kontroller för frakten i erbjudanderaden (brief 115), körs av db:verify.
// Beloppet läses bara ur texter som anger det uttryckligen; allt annat är okänt.
import type { Client } from 'pg';
import { shippingCost, shippingLabel } from '../lib/offerShipping';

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

  // Inläsningens texter ("Frakt N kr", "Fri frakt") ska alla ge ett belopp.
  const imported = (
    await pg.query<{ shipping: string; price: number }>(
      `select distinct shipping, price_minor / 100.0 price from public.offers where source_id is not null and shipping is not null limit 500`,
    )
  ).rows;
  const unread = imported.filter((r) => shippingCost({ shipping: r.shipping, price: Number(r.price) }) === undefined).map((r) => r.shipping);
  report(unread.length === 0, `inlästa erbjudanden: alla ${imported.length} fraktexter ger ett belopp`, [...new Set(unread)].slice(0, 5).join('; '));
}
