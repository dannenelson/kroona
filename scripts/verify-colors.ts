/// <reference types="node" />
// Kontroller för "Finns i N färger" (brief 114), körs av db:verify. Appens
// fråga (fetchProducts med model) ger modellens produkter som säljs (samma som
// listmotorns synliga), och produkten bär sin modell. En produkt utan modell
// har ingen rad.
import { queries } from './lib/app-queries';
import { colorSiblings } from '../lib/colorSiblings';
import type { Client } from 'pg';

type Report = (ok: boolean, label: string, detail?: string) => void;

export async function checkColorSiblings(pg: Client, report: Report) {
  const models = (
    await pg.query<{ model_id: string; n: string; slug: string }>(
      `select p.model_id, count(*) n, min(p.slug) slug from public.products p
       join private.product_list pl on pl.slug = p.slug
       where p.model_id is not null group by p.model_id having count(*) >= 2 order by count(*) desc limit 5`,
    )
  ).rows;
  if (!models.length) {
    report(false, 'det finns en modell med minst två synliga produkter att pröva på');
    return;
  }
  const wrong: string[] = [];
  for (const m of models) {
    const set = await queries.fetchProducts({ model: m.model_id });
    if (set.products.length !== Number(m.n) || set.products.some((p) => p.unavailable || p.modelId !== m.model_id)) {
      wrong.push(`${m.slug}: ${set.products.length} av ${m.n}`);
    }
  }
  report(wrong.length === 0, `${models.length} modeller: appen får modellens produkter som säljs, var och en med modellen`, wrong.join('; '));

  // Fast ordning (brief 117): samma ordning oavsett vilken färg som visas.
  const set = (await queries.fetchProducts({ model: models[0].model_id })).products;
  const orders = new Set(set.map((current) => colorSiblings(set, current).map((p) => p.id).join(',')));
  report(orders.size === 1, `fast ordning: ${set.length} färger står i samma ordning på alla ${set.length} produkter`, [...orders].join(' | '));

  const one = await queries.fetchProducts({ slugs: [models[0].slug] });
  report(one.products[0]?.modelId === models[0].model_id, 'Produktdetaljens produkt bär sin modell', models[0].slug);

  const lone = (
    await pg.query<{ slug: string }>(
      `select p.slug from public.products p join private.product_list pl on pl.slug = p.slug where p.model_id is null order by p.slug limit 1`,
    )
  ).rows[0];
  if (lone) {
    const set = await queries.fetchProducts({ slugs: [lone.slug] });
    report(set.products[0] !== undefined && set.products[0].modelId === undefined, 'en produkt utan modell har ingen modell (ingen rad)', lone.slug);
  }
}
