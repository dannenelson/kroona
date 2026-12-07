/// <reference types="node" />
// Kontroller för lagret (brief 114), körs av db:verify. Kroona använder aldrig
// knapphet som inte är sann: "Få kvar" kommer bara från källan.
// - Inläsningens tolkning (supabase/functions/import-feed/stock.ts): kända fall.
// - Erbjudandets lager över varianterna (lib/db/map.ts groupStock): okänt blir
//   aldrig Få kvar.
// - import_apply skriver radens lager och sätter aldrig in_stock på egen hand.
// - Seedens dummydata har inget påhittat Få kvar (data/offers.ts och databasen).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Client } from 'pg';
import { FEW_LEFT_MAX, stockFrom, type SourceStock } from '../supabase/functions/import-feed/stock';
import { groupStock } from '../lib/db/map';

type Report = (ok: boolean, label: string, detail?: string) => void;

const CASES: [Record<string, string>, SourceStock][] = [
  [{}, null],
  [{ in_stock: '' }, null],
  [{ in_stock: '1' }, 'in_stock'],
  [{ in_stock: '0' }, 'out'],
  [{ in_stock: 'true' }, 'in_stock'],
  [{ stock_quantity: '0', in_stock: '1' }, 'out'],
  [{ stock_quantity: '1' }, 'low'],
  [{ stock_quantity: String(FEW_LEFT_MAX) }, 'low'],
  [{ stock_quantity: String(FEW_LEFT_MAX + 1) }, 'in_stock'],
  [{ number_available: '2' }, 'low'],
  [{ stock_status: 'Out of stock' }, 'out'],
  [{ stock_status: 'Low stock' }, 'low'],
  [{ stock_status: 'In stock', in_stock: '0' }, 'in_stock'],
  [{ stock_status: 'okänd text' }, null],
  [{ stock_quantity: 'många' }, null],
];

export async function checkStock(pg: Client, report: Report) {
  const wrong = CASES.filter(([row, want]) => stockFrom(row) !== want).map(([row, want]) => `${JSON.stringify(row)} → ${stockFrom(row)} (väntat ${want})`);
  report(wrong.length === 0, `inläsningen: ${CASES.length} lagerfall ger källans lager, och utan uppgift inget (Få kvar vid högst ${FEW_LEFT_MAX})`, wrong.join('; '));

  const groups: [Parameters<typeof groupStock>[0], ReturnType<typeof groupStock>][] = [
    [['in_stock', 'low', null], 'in_stock'],
    [['low', null], undefined],
    [['low', 'out'], 'few_left'],
    [['out', 'out'], 'out_of_stock'],
    [[null], undefined],
  ];
  const wrongGroups = groups.filter(([s, want]) => groupStock(s) !== want).map(([s]) => JSON.stringify(s));
  report(wrongGroups.length === 0, 'erbjudandets lager över varianterna: okänt lager blir aldrig Få kvar', wrongGroups.join('; '));

  const def = (await pg.query<{ d: string }>(`select pg_get_functiondef('public.import_apply(uuid, jsonb)'::regprocedure) d`)).rows[0].d;
  report(
    def.includes("r->>'stock'") && !def.includes("'in_stock'"),
    'import_apply skriver radens lager och sätter aldrig in_stock på egen hand',
  );

  const nullable = (await pg.query<{ n: string }>(
    `select is_nullable n from information_schema.columns where table_schema = 'public' and table_name = 'offers' and column_name = 'stock'`,
  )).rows[0].n;
  report(nullable === 'YES', 'offers.stock får vara tomt (källan anger inget lager)');

  const seedLow = Number((await pg.query<{ n: string }>(`select count(*) n from public.offers where stock = 'low' and source_id is null`)).rows[0].n);
  const file = readFileSync(path.join(__dirname, '..', 'data', 'offers.ts'), 'utf8');
  report(seedLow === 0 && !file.includes("'few_left'"), 'seedens dummydata har inget påhittat Få kvar (databasen och data/offers.ts)', `${seedLow} i databasen`);
}
