/// <reference types="node" />
// Kontroller för "Från" före priset (brief 131), körs av db:verify. Regeln i
// appen (isFromPrice) på styrda fall, och listmotorns priceIsFrom mot appens
// regel på hela katalogen. Innan migrationen card_price_is_from är körd saknas
// fältet: korten visar då inget "Från".
import { queries } from './lib/app-queries';
import { isFromPrice } from '../lib/cardProduct';
import type { CardItem } from '../lib/db/list';
import type { Offer } from '../types/catalog';
import type { Client } from 'pg';

type Report = (ok: boolean, label: string, detail?: string) => void;

const offer = (price: number, extra: Partial<Offer> = {}): Offer => ({
  id: String(price), productId: 'p', retailerId: 'r', price, condition: 'new', shipping: '', ...extra,
});

export async function checkFromPrice(pg: Client, report: Report) {
  report(!isFromPrice(100, [offer(100)]), 'ett erbjudande: inget "Från"');
  report(!isFromPrice(100, [offer(100), offer(100, { condition: 'used' })]), 'alla samma pris: inget "Från"');
  report(isFromPrice(100, [offer(100), offer(150)]), 'olika priser: "Från"');
  report(isFromPrice(100, [offer(100, { condition: 'used' }), offer(150)]), 'begagnat billigare än nytt: "Från" på det lägsta priset');
  report(isFromPrice(100, [offer(100, { maxPrice: 150 })]), 'storlekar med olika pris hos en butik: "Från"');
  report(!isFromPrice(150, [offer(100, { condition: 'used' }), offer(150), offer(200)]), 'priset är inte det lägsta: inget "Från"');
  report(!isFromPrice(100, [offer(100), offer(150, { condition: 'used', conditionGrade: 'F' })]), 'skick F räknas inte');

  const { rows } = await pg.query<{ ok: boolean }>(`select to_regprocedure('private.price_is_from(uuid, integer, jsonb)') is not null as ok`);
  if (!rows[0].ok) {
    console.log('  –  migrationen card_price_is_from är inte körd: listmotorns "Från" kontrolleras inte');
    return;
  }
  const set = await queries.fetchProducts();
  const want = new Map(set.products.map((p) => [p.id, !!p.priceIsFrom]));
  const items: CardItem[] = [];
  for (;;) {
    const page = (
      await pg.query<{ l: { items: CardItem[] } }>('select public.list_products($1) l', [{ offset: items.length, limit: 100 }])
    ).rows[0].l.items;
    items.push(...page);
    if (page.length < 100) break;
  }
  const wrong = items.filter((i) => want.get(i.id) !== !!i.priceIsFrom);
  report(
    items.length > 0 && wrong.length === 0,
    `listmotorns "Från" som appens regel på ${items.length} produkter (${items.filter((i) => i.priceIsFrom).length} med "Från")`,
    wrong.slice(0, 5).map((i) => i.id).join(', '),
  );
}
