/// <reference types="node" />
// Tumnaglar för befintliga bilder (brief 97). Skapar en tumnagel för varje
// produkts första bild som saknar en: hämtar originalet ur Storage, skalar
// ned (scripts/lib/thumbs.ts), laddar upp bredvid originalet och sätter
// product_images.thumb_url. Samma bild på flera produkter får samma tumnagel.
// Går att köra om: en andra körning hittar inget att göra.
//
// Kör: npm run images:thumbs
import { Client } from 'pg';
import { createClient } from '@supabase/supabase-js';
import { dbConfig, env } from './lib/env';
import { makeThumb, thumbKey } from './lib/thumbs';

const BUCKET = 'catalog';
const PARALLEL = 6;

async function main() {
  const pg = new Client(dbConfig);
  await pg.connect();
  const db = createClient(env.url, env.secretKey, { auth: { persistSession: false } });
  const prefix = `${env.url}/storage/v1/object/public/${BUCKET}/`;
  try {
    const urls = (
      await pg.query<{ url: string }>(
        `select distinct url from public.product_images where position = 0 and thumb_url is null and url like $1 order by url`,
        [`${prefix}%`],
      )
    ).rows.map((r) => r.url);
    console.log(`${urls.length} bilder saknar tumnagel`);
    let done = 0;
    let bytes = 0;
    const failed: string[] = [];
    for (let i = 0; i < urls.length; i += PARALLEL) {
      const updates: [string, string][] = [];
      await Promise.all(
        urls.slice(i, i + PARALLEL).map(async (url) => {
          try {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`hämta ${res.status}`);
            const thumb = await makeThumb(Buffer.from(await res.arrayBuffer()));
            const key = thumbKey(url.slice(prefix.length));
            const up = await db.storage.from(BUCKET).upload(key, thumb, {
              contentType: 'image/jpeg',
              upsert: true,
              cacheControl: '31536000',
            });
            if (up.error) throw new Error(up.error.message);
            updates.push([`${prefix}${key}`, url]);
            done++;
            bytes += thumb.length;
          } catch (e) {
            failed.push(`${url.slice(prefix.length)}: ${e instanceof Error ? e.message : e}`);
          }
        }),
      );
      // En fråga i taget på samma anslutning.
      for (const [thumbUrl, url] of updates) {
        await pg.query(`update public.product_images set thumb_url = $1 where url = $2 and position = 0`, [thumbUrl, url]);
      }
    }
    const refresh = await db.rpc('refresh_product_list');
    if (refresh.error) throw new Error(refresh.error.message);
    console.log(`Klart: ${done} tumnaglar, snitt ${done ? Math.round(bytes / done / 1024) : 0} kB.`);
    if (failed.length) {
      console.log(`${failed.length} misslyckades:\n${failed.join('\n')}`);
      process.exitCode = 1;
    }
  } finally {
    await pg.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
