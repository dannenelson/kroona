/// <reference types="node" />
// Kontroller av tumnaglarna (brief 97), körs av db:verify. Som anon via
// samma RPC som appen, plus bildernas storlek ur filerna själva.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Client } from 'pg';
import sharp from 'sharp';
import { env } from './lib/env';
import type { ListPage } from '../lib/db/list';
import type { SignalSummary, Summary } from '../lib/db/home';

type Report = (ok: boolean, label: string, detail?: string) => void;

const MAX_WIDTH = 600;
const SAMPLE = 12;

async function rpc<T>(client: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

export async function checkThumbnails(pg: Client, report: Report) {
  const anon = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const isThumb = (url: string) => /-thumb\.jpg$/.test(url);

  const missing = await pg.query<{ n: number }>(
    `select count(*)::int as n from private.product_list where thumb_url is null`,
  );
  const visible = await pg.query<{ n: number }>(`select count(*)::int as n from private.product_list`);
  report(missing.rows[0].n === 0, 'alla synliga produkter har en tumnagel', `${visible.rows[0].n} produkter`);

  const page = await rpc<ListPage>(anon, 'list_products', { params: { category: 'hem-inredning' } });
  const feed = await rpc<ListPage>(anon, 'follow_feed', { params: { keys: ['homeroom'], people: [], seed: 3 } });
  const cards = [...page.items, ...feed.items];
  report(
    cards.length > 0 &&
      cards.every((c) => isThumb(c.imageUrl) && !!c.fullImageUrl && !isThumb(c.fullImageUrl) && c.fullImageUrl !== c.imageUrl),
    'kortraden ger tumnageln (imageUrl) och originalet (fullImageUrl)',
    `${cards.length} kort`,
  );

  const collections = await rpc<({ id: string } & Summary)[]>(anon, 'collection_summaries');
  const areas = await rpc<({ id: string } & Summary)[]>(anon, 'area_summaries');
  const signals = await rpc<SignalSummary[]>(anon, 'signal_summaries', {
    signals: [{ type: 'style', value: 'Skandinavisk' }, { type: 'brand', value: 'Lindex' }],
    items: 4,
  });
  const top = await rpc<({ images: string[] })[]>(anon, 'top_signals', { exclude: [], lim: 4, min_count: 3 });
  const images = [
    ...collections.flatMap((c) => c.images),
    ...areas.flatMap((a) => a.images),
    ...signals.flatMap((s) => s.items.map((i) => i.imageUrl)),
    ...top.flatMap((t) => t.images),
  ].filter(Boolean);
  report(images.length > 0 && images.every(isThumb), 'sammanfattningarna ger tumnaglar', `${images.length} bilder`);

  // Bredden ur filerna: ett urval tumnaglar från varje källa.
  const sample = (
    await pg.query<{ thumb_url: string }>(
      `(select thumb_url from public.product_images where thumb_url like '%/products/%' and thumb_url !~ '/products/[0-9]+/' order by random() limit $1)
       union all
       (select thumb_url from public.product_images where thumb_url ~ '/products/[0-9]+/' order by random() limit 3)`,
      [SAMPLE],
    )
  ).rows.map((r) => r.thumb_url);
  const widths = await Promise.all(
    sample.map(async (url) => (await sharp(Buffer.from(await (await fetch(url)).arrayBuffer())).metadata()).width ?? 0),
  );
  report(
    widths.length > 0 && widths.every((w) => w > 0 && w <= MAX_WIDTH),
    `tumnaglarna är högst ${MAX_WIDTH} px breda (urval)`,
    `${widths.length} filer, ${Math.min(...widths)}–${Math.max(...widths)} px`,
  );
}
