/// <reference types="node" />
// Kontroller av storlekstolkningen (brief 109), körs av db:verify. Kända värden
// ger rätt typ, mått och nyckel; triggern tolkar vid skrivning och när
// produkten byter kategori (i en transaktion som rullas tillbaka); alla
// varianter med storlek är tolkade eller listas som okända.
import type { Client } from 'pg';

type Report = (ok: boolean, label: string, detail?: string) => void;

/** [värde, rot, nivå 2, typ, bredd, längd, nyckel] */
const CASES: [string, string | null, string | null, string | null, number | null, number | null, string | null][] = [
  ['M', 'mode', 'klader', 'apparel', null, null, 'M'],
  ['s/m', 'mode', 'klader', 'apparel', null, null, 'S/M'],
  ['L / XL', 'mode', 'klader', 'apparel', null, null, 'L/XL'],
  ['2XL', 'mode', 'klader', 'apparel', null, null, 'XXL'],
  ['XXS', 'mode', 'klader', 'apparel', null, null, 'XXS'],
  ['42', 'mode', 'skor', 'shoe', null, null, '42'],
  ['42,5', 'mode', 'skor', 'shoe', null, null, '42.5'],
  ['60', 'mode', 'skor', null, null, null, null],
  ['32', 'mode', 'klader', null, null, null, null],
  ['160X230', 'hem-inredning', 'textil', 'dimension', 160, 230, '160x230'],
  ['160x230', 'hem-inredning', 'textil', 'dimension', 160, 230, '160x230'],
  ['160 × 230 cm', 'hem-inredning', 'textil', 'dimension', 160, 230, '160x230'],
  ['45,5*45', 'hem-inredning', 'textil', 'dimension', 45.5, 45, '45.5x45'],
  ['90X200', 'hem-inredning', 'mobler', 'dimension', 90, 200, '90x200'],
  ['200', 'hem-inredning', 'textil', 'diameter', 200, null, 'ø200'],
  ['Ø 120', 'mode', 'accessoarer', 'diameter', 120, null, 'ø120'],
  ['One size', 'hem-inredning', 'mobler', 'one_size', null, null, 'One size'],
  ['ONESIZE', 'mode', 'accessoarer', 'one_size', null, null, 'One size'],
  ['No size', 'hem-inredning', 'mobler', null, null, null, null],
  ['', 'hem-inredning', 'mobler', null, null, null, null],
  ['120', 'elektronik', 'teknik', null, null, null, null],
];

/** Sorteringen: kläder i skalans ordning, skor stigande, One size sist; mått efter yta, sedan bredd. */
const ORDER_SIZES: [string, string, string][] = [
  ['XS', 'mode', 'klader'],
  ['S/M', 'mode', 'klader'],
  ['M', 'mode', 'klader'],
  ['XXL', 'mode', 'klader'],
  ['36', 'mode', 'skor'],
  ['42.5', 'mode', 'skor'],
  ['One size', 'mode', 'klader'],
];
// Ø 50 (yta ca 1 963) före 45 × 45 (2 025); Ø 200 (ca 31 416) före 160 × 230 (36 800).
const ORDER_DIMENSIONS = ['50', '45X45', '70X150', '150X70', '200', '160X230', '200X300'];

export async function checkSizes(pg: Client, report: Report) {
  // Kända värden.
  const wrong: string[] = [];
  for (const [value, root, level2, kind, width, length, key] of CASES) {
    const r = (
      await pg.query<{ kind: string | null; width_cm: string | null; length_cm: string | null; key: string | null }>(
        'select kind, width_cm, length_cm, key from private.parse_size($1, $2, $3)',
        [value, root, level2],
      )
    ).rows[0];
    const got = [r.kind, r.width_cm === null ? null : Number(r.width_cm), r.length_cm === null ? null : Number(r.length_cm), r.key];
    if (JSON.stringify(got) !== JSON.stringify([kind, width, length, key])) wrong.push(`${value} (${root}/${level2}) → ${JSON.stringify(got)}`);
  }
  report(wrong.length === 0, `${CASES.length} kända storleksvärden ger rätt typ, mått och nyckel`, wrong.join('; '));

  // Sorteringen.
  const sortOf = async (value: string, root: string, level2: string) =>
    Number((await pg.query<{ sort: string }>('select sort from private.parse_size($1, $2, $3)', [value, root, level2])).rows[0].sort);
  const sizes: number[] = [];
  for (const [v, r, l] of ORDER_SIZES) sizes.push(await sortOf(v, r, l));
  report(sizes.every((s, i) => i === 0 || s > sizes[i - 1]), 'Storlek sorteras XS → XXL, skor stigande, One size sist');
  const dims: number[] = [];
  for (const v of ORDER_DIMENSIONS) dims.push(await sortOf(v, 'hem-inredning', 'textil'));
  report(dims.every((s, i) => i === 0 || s > dims[i - 1]), 'Mått sorteras efter yta, sedan bredd (runda räknas på ytan)');

  // Alla varianter med storlek är tolkade, eller listas.
  const unknown = (
    await pg.query<{ size: string; n: string }>(
      `select size, count(*) n from public.variants where size is not null and size_kind is null group by size order by 2 desc`,
    )
  ).rows;
  const expectedNull = /^(no size|)$/i;
  const surprising = unknown.filter((u) => !expectedNull.test(u.size.trim()));
  report(
    surprising.length === 0,
    'alla varianter med storlek är tolkade (utom No size)',
    surprising.map((u) => `${u.size} (${u.n})`).join(', '),
  );
  const stale = Number(
    (
      await pg.query<{ n: string }>(
        `select count(*) n from public.variants v join public.products p on p.id = v.product_id,
           private.category_group(p.category_id) g, private.parse_size(v.size, g.root, g.level2) r
         where v.size is not null and (v.size_kind is distinct from r.kind or v.size_key is distinct from r.key
           or v.size_sort is distinct from r.sort)`,
      )
    ).rows[0].n,
  );
  report(stale === 0, 'tolkningen i varianterna stämmer med tolkningen av size', `${stale} avviker`);

  // Triggern: vid skrivning och vid kategoribyte (rullas tillbaka).
  await pg.query('begin');
  try {
    const v = (
      await pg.query<{ id: string; product_id: string }>(
        `select v.id, v.product_id from public.variants v join public.products p on p.id = v.product_id,
           private.category_group(p.category_id) g
         where g.level2 = 'skor' order by v.id limit 1`,
      )
    ).rows[0];
    if (!v) {
      report(false, 'triggern: det finns en variant i Skor att pröva på');
    } else {
      await pg.query(`update public.variants set size = '41' where id = $1`, [v.id]);
      const shoe = (await pg.query(`select size_kind, size_key from public.variants where id = $1`, [v.id])).rows[0];
      report(shoe.size_kind === 'shoe' && shoe.size_key === '41', 'triggern tolkar "41" i Skor som skostorlek');
      await pg.query(`update public.products set category_id = (select id from public.categories where slug = 'mattor') where id = $1`, [v.product_id]);
      const moved = (await pg.query(`select size_kind, size_key from public.variants where id = $1`, [v.id])).rows[0];
      report(moved.size_kind === 'diameter' && moved.size_key === 'ø41', 'kategoribyte till Mattor tolkar om "41" som diameter');
    }
  } finally {
    await pg.query('rollback');
  }
}
