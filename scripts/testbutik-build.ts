/// <reference types="node" />
// Bygger Testbutiken (brief 104) till testbutik/dist/:
// - products.json ur supabase/fixtures/feeds/testbutiken-v5.csv (rader med pris)
// - sidorna, css, js och .htaccess ur testbutik/src/
// - config.js med funktionens adress och Testbutikens nyckel ur testbutik/.env
// Avbryter om något som liknar en hemlig nyckel (service role, sb_secret_,
// databaslösenordet) hamnar i dist/.
//
// Kör: npm run testbutik:build
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..');
const src = path.join(root, 'testbutik', 'src');
const dist = path.join(root, 'testbutik', 'dist');
const feed = path.join(root, 'supabase', 'fixtures', 'feeds', 'testbutiken-v5.csv');

function readEnv(file: string): Record<string, string> {
  if (!existsSync(file)) throw new Error(`Saknar ${path.relative(root, file)}. Kopiera testbutik/.env.example och fyll i.`);
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

function minor(value: string): number | null {
  const m = value.trim().match(/^(\d+(?:[.,]\d{1,2})?)/);
  return m ? Math.round(parseFloat(m[1].replace(',', '.')) * 100) : null;
}

type Product = {
  id: string;
  name: string;
  brand: string;
  image: string;
  price_minor: number;
  shipping_minor: number;
};

function products(): Product[] {
  const [header, ...lines] = readFileSync(feed, 'utf8').split(/\r?\n/).filter(Boolean);
  const cols = header.split('|');
  const at = (row: string[], name: string) => row[cols.indexOf(name)] ?? '';
  const out: Product[] = [];
  for (const line of lines) {
    const row = line.split('|');
    const price = minor(at(row, 'search_price'));
    const id = at(row, 'merchant_product_id');
    if (!id || price === null || at(row, 'currency') !== 'SEK') continue; // felrader i testfilen
    out.push({
      id,
      name: at(row, 'product_name'),
      brand: at(row, 'brand_name'),
      image: at(row, 'merchant_image_url'),
      price_minor: price,
      shipping_minor: minor(at(row, 'delivery_cost')) ?? 0,
    });
  }
  return out;
}

function main() {
  const env = readEnv(path.join(root, 'testbutik', '.env'));
  const url = env.TESTBUTIK_CONVERSION_URL;
  const key = env.TESTBUTIK_KEY;
  if (!url || !/^https:\/\/.+\/functions\/v1\/conversion$/.test(url)) throw new Error('TESTBUTIK_CONVERSION_URL saknas eller har fel form');
  if (!key || !key.startsWith('kr_test_')) {
    throw new Error('TESTBUTIK_KEY saknas eller börjar inte med kr_test_ (bara en påhittad butiks nyckel får ligga öppet)');
  }

  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  for (const file of readdirSync(src)) copyFileSync(path.join(src, file), path.join(dist, file));

  const list = products();
  writeFileSync(path.join(dist, 'products.json'), JSON.stringify(list, null, 1));
  writeFileSync(
    path.join(dist, 'config.js'),
    `// Byggd av scripts/testbutik-build.ts. Nyckeln är Testbutikens (påhittad organisation,\n` +
      `// kr_test_). En riktig butik rapporterar alltid server-side och visar aldrig sin nyckel.\n` +
      `window.TESTBUTIK = ${JSON.stringify({ conversionUrl: url, key })};\n`,
  );

  // Inga hemligheter i dist/.
  const secrets: string[] = [];
  const rootEnv = path.join(root, '.env.local');
  if (existsSync(rootEnv)) {
    const local = readEnv(rootEnv);
    for (const name of ['SUPABASE_SECRET_KEY', 'SUPABASE_DB_PASSWORD', 'SUPABASE_SERVICE_ROLE_KEY']) {
      if (local[name]) secrets.push(local[name]);
    }
  }
  const leaks: string[] = [];
  for (const file of readdirSync(dist)) {
    const text = readFileSync(path.join(dist, file), 'utf8');
    if (/sb_secret_/.test(text) || /"role"\s*:\s*"service_role"/.test(text) || /service_role/.test(text)) leaks.push(file);
    if (secrets.some((s) => s.length >= 8 && text.includes(s))) leaks.push(file);
  }
  if (leaks.length) {
    rmSync(dist, { recursive: true, force: true });
    throw new Error(`Hemlig nyckel hittad i ${[...new Set(leaks)].join(', ')}. dist/ är borttagen.`);
  }

  console.log(`✅ testbutik/dist/: ${list.length} produkter, ${readdirSync(dist).length} filer, inga hemliga nycklar`);
}

try {
  main();
} catch (e) {
  console.error(`❌ ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
