/// <reference types="node" />
// Beskär butikslogotyperna till sin synliga form (brief 118): ingen tom luft i
// filen, så att appen kan skala alla till samma optiska yta. Filen ritas i 16x
// (sharp), gränserna läses ur alfakanalen och SVG-rotens width/height/viewBox
// sätts till dem. Banorna ändras inte.
//
//   npx tsx scripts/crop-logos.ts           beskär filerna i assets/dummy/logos/retailers
//   npx tsx scripts/crop-logos.ts --upload  laddar dessutom upp dem till Storage
//                                           (catalog/organizations/<slug>.svg, som seeden)
import './lib/node-hooks';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createClient } from '@supabase/supabase-js';
import { env } from './lib/env';
import { RETAILER_LOGOS } from '../data/logos';

const require = createRequire(__filename);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sharp = require('sharp') as typeof import('sharp').default;

/** Upplösning vid mätningen: 16 px per enhet i filens koordinater. */
const SCALE = 16;

type Box = { x: number; y: number; width: number; height: number };

function viewBox(svg: string): Box {
  const m = /viewBox="([-\d.\s]+)"/.exec(svg);
  if (!m) throw new Error('viewBox saknas');
  const [x, y, width, height] = m[1].trim().split(/\s+/).map(Number);
  return { x, y, width, height };
}

/** Den synliga formens gränser i filens koordinater. */
export async function visibleBox(svg: string): Promise<Box> {
  const vb = viewBox(svg);
  const sized = svg.replace(/<svg\b[^>]*>/, (tag) =>
    tag
      .replace(/\swidth="[^"]*"/, '')
      .replace(/\sheight="[^"]*"/, '')
      .replace('<svg', `<svg width="${vb.width * SCALE}" height="${vb.height * SCALE}"`),
  );
  const { data, info } = await sharp(Buffer.from(sized)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) throw new Error('tom logotyp');
  const r = (n: number) => Math.round(n * 100) / 100;
  return { x: r(vb.x + x0 / SCALE), y: r(vb.y + y0 / SCALE), width: r((x1 + 1 - x0) / SCALE), height: r((y1 + 1 - y0) / SCALE) };
}

function cropped(svg: string, box: Box): string {
  return svg.replace(/<svg\b[^>]*>/, (tag) =>
    tag
      .replace(/\swidth="[^"]*"/, ` width="${box.width}"`)
      .replace(/\sheight="[^"]*"/, ` height="${box.height}"`)
      .replace(/viewBox="[^"]*"/, `viewBox="${box.x} ${box.y} ${box.width} ${box.height}"`),
  );
}

async function main() {
  const upload = process.argv.includes('--upload');
  const db = upload ? createClient(env.url, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  for (const [slug, file] of Object.entries(RETAILER_LOGOS)) {
    const path = file as unknown as string;
    const svg = readFileSync(path, 'utf8');
    const box = await visibleBox(svg);
    const before = viewBox(svg);
    const out = before.x === box.x && before.y === box.y && before.width === box.width && before.height === box.height ? svg : cropped(svg, box);
    if (out !== svg) writeFileSync(path, out);
    console.log(`${slug}: ${before.width} × ${before.height} → ${box.width} × ${box.height}`);
    if (db) {
      const { error } = await db.storage
        .from('catalog')
        .upload(`organizations/${slug}.svg`, Buffer.from(out), { contentType: 'image/svg+xml', upsert: true });
      if (error) throw new Error(`${slug}: ${error.message}`);
      console.log(`  uppladdad: organizations/${slug}.svg`);
    }
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
