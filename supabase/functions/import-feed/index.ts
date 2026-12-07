// supabase/functions/import-feed/index.ts
//
// Inläsning av en produktfil (brief 94; fas05-datamodell 1b "Inläsning av en
// fil" och "Matchning"). Samma väg för alla källor. Varje anrop gör ett
// avgränsat steg och svarar med nästa, så att gränserna för Edge Functions
// (CPU-tid per anrop, minne) håller; skriptet `npm run feed:import` anropar
// tills körningen är klar. Allt går att köra om och fortsätter där det slutade.
//
//   start   skapar körningen; källor med adress (url_secret) laddas ned och
//           skrivs strömmande till bucketen feeds (en nedladdning per körning)
//   scan    läser filen strömmande i omgångar: kontrollerar raden, mappar
//           kategorin och mellanlagrar det urvalet behöver (import_staging)
//   select  urvalet i databasen (import_select)
//   load    läser filen igen och skriver de valda raderna (import_apply:
//           matchning regel 1–5, produkt, variant, erbjudande, bildkö)
//   finish  utgångna erbjudanden, räknare (import_finish)
//   images  hämtar köade bilder i omgångar till Storage (catalog)
//
// Behörighet: service role (projektets hemliga nyckel) eller en inloggad
// användare med is_kroona_admin. Adressen till filen finns bara som hemlighet
// och loggas aldrig.
//
// Deploy: npx supabase functions deploy import-feed --remote=<ref> --yes

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";
// Omskalning av tumnaglar för källor utan storleksparameter (brief 97), ren WASM.
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";
import { stockFrom } from "./stock.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

/** Rader per anrop i scan och load (håller CPU-tiden per anrop låg). */
const SCAN_BATCH = 4000;
const LOAD_BATCH = 6000;
/** Rader per anrop till import_apply. */
const APPLY_CHUNK = 100;
/** Bilder per anrop i bildfasen. */
const IMAGE_BATCH = 12;
/** Färre bilder per anrop när tumnaglarna skalas om här (WASM, ~2 s CPU per anrop). */
const IMAGE_BATCH_RESIZE = 3;
/** Tumnagelns bredd och JPEG-kvalitet (samma som scripts/lib/thumbs.ts). */
const THUMB_WIDTH = 540;
const THUMB_QUALITY = 78;

// CORS (brief 102): bara portalen och dess lokala utvecklingsserver. Skripten
// (Node) skickar inget Origin och berörs inte.
const ALLOWED_ORIGINS = new Set(["https://portal.kroona.com", "http://localhost:5173", "http://127.0.0.1:5173"]);

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
  if (ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

/** En körning som ändrats de senaste 15 minuterna räknas som pågående (brief 102). */
const RUN_STALE_MS = 15 * 60 * 1000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function must<T>(result: { data: T; error: { message: string } | null }, label: string): T {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return result.data;
}

// ---------------------------------------------------------------------------
// Behörighet
// ---------------------------------------------------------------------------

/** Projektets hemliga nycklar i funktionens miljö (nya sb_secret_ och äldre service role). */
function serviceKeys(): string[] {
  const keys = [SERVICE_ROLE_KEY];
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      keys.push(...(Array.isArray(parsed) ? parsed : Object.values(parsed)).filter((k): k is string => typeof k === "string"));
    } catch {
      keys.push(raw);
    }
  }
  const extra = Deno.env.get("SUPABASE_SECRET_KEY");
  if (extra) keys.push(extra);
  return keys.filter(Boolean);
}

async function authorized(req: Request, db: SupabaseClient): Promise<boolean> {
  const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const apikey = req.headers.get("apikey") ?? "";
  const keys = serviceKeys();
  if ((bearer && keys.includes(bearer)) || (apikey && keys.includes(apikey) && (!bearer || bearer === apikey))) return true;
  if (!bearer) return false;
  const { data } = await db.auth.getUser(bearer);
  if (!data.user) return false;
  const { data: profile } = await db.from("profiles").select("is_kroona_admin").eq("id", data.user.id).maybeSingle();
  return !!(profile as { is_kroona_admin?: boolean } | null)?.is_kroona_admin;
}

// ---------------------------------------------------------------------------
// Filen: Storage (bucket feeds), gzip och rader
// ---------------------------------------------------------------------------

const storageHeaders = { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, apikey: SERVICE_ROLE_KEY };

/** Filens sökväg i bucketen feeds. */
function feedPath(source: Source): string {
  return source.storage_path ?? `${source.slug}/latest.csv.gz`;
}

/** Läser filen rad för rad (strömmande; hela filen ligger aldrig i minnet). */
async function* lines(path: string): AsyncGenerator<string> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/feeds/${path}`, { headers: storageHeaders });
  if (!res.ok || !res.body) throw new Error(`Kunde inte läsa filen (${res.status})`);
  let stream: ReadableStream<Uint8Array> = res.body;
  if (path.endsWith(".gz")) stream = stream.pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        yield buffer.slice(0, nl).replace(/\r$/, "");
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf("\n");
      }
    }
    if (buffer.length) yield buffer.replace(/\r$/, "");
  } finally {
    reader.releaseLock();
  }
}

/** En rad i Awins format: pipe-avgränsad, fält kan vara citerade ("" = citattecken). */
function parseLine(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i <= line.length) {
    if (line[i] === '"') {
      let value = "";
      i++;
      while (i < line.length) {
        if (line[i] === '"' && line[i + 1] === '"') {
          value += '"';
          i += 2;
        } else if (line[i] === '"') {
          i++;
          break;
        } else {
          value += line[i++];
        }
      }
      out.push(value);
      i++; // avgränsaren
    } else {
      const end = line.indexOf("|", i);
      if (end === -1) {
        out.push(line.slice(i));
        break;
      }
      out.push(line.slice(i, end));
      i = end + 1;
    }
  }
  return out;
}

type Row = Record<string, string>;

/** Läser rader från `from` (0 = första dataraden), högst `count`. Rubrikraden läses alltid. */
async function readRows(path: string, from: number, count: number): Promise<{ rows: { line: number; row: Row }[]; eof: boolean }> {
  let header: string[] | null = null;
  let index = -1;
  const rows: { line: number; row: Row }[] = [];
  for await (const raw of lines(path)) {
    if (!header) {
      header = parseLine(raw.replace(/^﻿/, ""));
      continue;
    }
    index++;
    if (index < from) continue;
    if (index >= from + count) return { rows, eof: false };
    if (!raw.trim()) continue;
    const fields = parseLine(raw);
    const row: Row = {};
    header.forEach((h, k) => (row[h] = fields[k] ?? ""));
    rows.push({ line: index, row });
  }
  return { rows, eof: true };
}

// ---------------------------------------------------------------------------
// Rader: kontroll, kategori och normalisering
// ---------------------------------------------------------------------------

type Source = {
  id: string;
  slug: string;
  url_secret: string | null;
  storage_path: string | null;
  selection: {
    per_category?: number;
    images_per_product?: number;
    /** Källans storleksparameter för tumnaglar (brief 97), t.ex. { name: 'mw', width: 540 }. */
    thumb_param?: { name: string; width: number };
  } | null;
};

type Mapping = { prefix: string; category_id: string | null };

/** Längsta prefix vinner. undefined = okänd kategori, null = hoppa över ('-'). */
function mapCategory(path: string, mappings: Mapping[]): string | null | undefined {
  for (const m of mappings) {
    if (path === m.prefix || path.startsWith(`${m.prefix}>`)) return m.category_id;
  }
  return undefined;
}

const REQUIRED: [string, string][] = [
  ["merchant_product_id", "säljarens id saknas"],
  ["parent_product_id", "grupp-id saknas"],
  ["product_name", "namn saknas"],
  ["brand_name", "varumärke saknas"],
  ["search_price", "pris saknas"],
  ["aw_deep_link", "länk saknas"],
  ["merchant_image_url", "bild saknas"],
  ["merchant_category", "kategori saknas"],
];

function validate(row: Row): { field: string; reason: string } | null {
  for (const [field, reason] of REQUIRED) {
    if (!row[field]?.trim()) return { field, reason };
  }
  const price = Number(row.search_price);
  if (!Number.isFinite(price) || price <= 0) return { field: "search_price", reason: "ogiltigt pris" };
  return null;
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[åä]/g, "a")
    .replace(/ö/g, "o")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const eq = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Rensat namn: dela på " - " och ta bort leden som är varumärket, färgen,
 * butikens sista kategorinivå eller börjar med "Från ". Resten är namnet.
 */
export function cleanName(row: Row): string {
  const lastCategory = row.merchant_category.split(">").pop() ?? "";
  const parts = row.product_name.split(" - ").map((p) => p.trim()).filter(Boolean);
  const kept = parts.filter(
    (p) => !eq(p, row.brand_name) && !(row.colour && eq(p, row.colour)) && !eq(p, lastCategory) && !/^från /i.test(p),
  );
  return (kept.length ? kept : parts).join(" - ");
}

/** Unika bilder (parametern n=) i filens ordning, i storleken mw=1080. */
function images(row: Row): string[] {
  const all = [
    row.merchant_image_url,
    ...(row.alternate_image ?? "").split(","),
    row.alternate_image_two,
    row.alternate_image_three,
    row.alternate_image_four,
  ]
    .map((u) => (u ?? "").trim())
    .filter((u) => /^https?:\/\//.test(u));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of all) {
    const n = u.match(/[?&]n=([^&]+)/)?.[1] ?? u;
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(/[?&]mw=\d+/.test(u) ? u.replace(/([?&])mw=\d+/, "$1mw=1080") : u);
  }
  return out;
}

function minor(value: string | undefined): number | null {
  const n = Number((value ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

function shipping(value: string | undefined): string | null {
  const n = Number((value ?? "").replace(/[^\d.,]/g, "").replace(",", "."));
  if (!value?.trim() || !Number.isFinite(n)) return null;
  return n === 0 ? "Fri frakt" : `Frakt ${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} kr`;
}

function normalize(row: Row, categoryId: string, useSuffix: boolean) {
  const name = cleanName(row);
  const group = row.parent_product_id;
  const id = row.merchant_product_id;
  const suffix = id.startsWith(`${group}-`) ? id.slice(group.length + 1) : id;
  return {
    seller_item_id: id,
    group_id: group,
    gtin: row.product_GTIN || row.ean || "",
    mpn: row.mpn || "",
    name,
    brand: row.brand_name.trim(),
    brand_slug: slugify(row.brand_name) || "varumarke",
    slug_base: slugify(`${row.brand_name} ${name}`) || slugify(id),
    description: row.description ?? "",
    // Flera material är separerade med | i filen.
    material: (row["Fashion:material"] ?? "").split("|").map((m) => m.trim()).filter(Boolean).join(", "),
    category_id: categoryId,
    price_minor: minor(row.search_price),
    original_price_minor: minor(row.product_price_old),
    currency: row.currency || "SEK",
    shipping: shipping(row.delivery_cost),
    // Lagret bara som filen anger det (brief 114); tomt = okänt.
    stock: stockFrom(row) ?? "",
    url: row.aw_deep_link,
    merchant_url: row.merchant_deep_link ?? "",
    color: row.colour ?? "",
    // Hållbarhetsindex: bara en överenskommelse för testdatan (kolumnen
    // kroona_sustainability, brief 101) tills ett riktigt format eller DPP
    // finns. Används bara när källan är varumärkets ägare.
    sustainability_score: row.kroona_sustainability ?? "",
    size: row["Fashion:size"] || (useSuffix ? suffix : ""),
    images: images(row),
  };
}

// ---------------------------------------------------------------------------
// Stegen
// ---------------------------------------------------------------------------

type Run = { id: string; source_id: string; phase: string; cursor: number; status: string };

async function setRun(db: SupabaseClient, id: string, values: Record<string, unknown>) {
  must(await db.from("import_runs").update(values).eq("id", id), "uppdatera körningen");
}

async function bump(db: SupabaseClient, run: string, field: "rows_total" | "skipped" | "errors" | "images_downloaded", by: number) {
  if (!by) return;
  const { data } = await db.from("import_runs").select(field).eq("id", run).single();
  await setRun(db, run, { [field]: ((data as Record<string, number> | null)?.[field] ?? 0) + by });
}

async function start(db: SupabaseClient, source: Source): Promise<Run> {
  if (source.url_secret) {
    const url = Deno.env.get(source.url_secret);
    if (!url) throw new Error(`Hemligheten ${source.url_secret} saknas`);
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`Filen kunde inte hämtas (${res.status})`);
    // Strömmande till Storage: filen ligger aldrig i minnet.
    const up = await fetch(`${SUPABASE_URL}/storage/v1/object/feeds/${feedPath(source)}`, {
      method: "POST",
      headers: { ...storageHeaders, "x-upsert": "true", "content-type": "application/gzip" },
      body: res.body,
      // @ts-ignore Deno: strömmande body kräver duplex.
      duplex: "half",
    });
    if (!up.ok) throw new Error(`Filen kunde inte sparas (${up.status})`);
  }
  const run = must(
    await db.from("import_runs").insert({ source_id: source.id, phase: "scan", cursor: 0 }).select("id, source_id, phase, cursor, status").single(),
    "skapa körningen",
  ) as Run;
  return run;
}

async function scan(db: SupabaseClient, source: Source, run: Run) {
  const mappings = (must(
    await db.from("category_mappings").select("prefix, category_id").eq("source_id", source.id),
    "läs mappningen",
  ) as Mapping[]).sort((a, b) => b.prefix.length - a.prefix.length);
  const { rows, eof } = await readRows(feedPath(source), run.cursor, SCAN_BATCH);
  const staging: Record<string, unknown>[] = [];
  const errors: Record<string, unknown>[] = [];
  let skipped = 0;
  for (const { line, row } of rows) {
    const invalid = validate(row);
    if (invalid) {
      errors.push({ run_id: run.id, seller_item_id: row.merchant_product_id || null, field: invalid.field, reason: invalid.reason, raw: row });
      continue;
    }
    const category = mapCategory(row.merchant_category, mappings);
    if (category === undefined) {
      errors.push({ run_id: run.id, seller_item_id: row.merchant_product_id, field: "merchant_category", reason: "okänd kategori", raw: row });
      continue;
    }
    if (category === null) {
      skipped++;
      continue;
    }
    staging.push({
      run_id: run.id,
      line,
      seller_item_id: row.merchant_product_id,
      group_id: row.parent_product_id,
      category_id: category,
      merchant_path: row.merchant_category,
      color: row.colour || null,
      size: row["Fashion:size"] || null,
    });
  }
  for (let i = 0; i < staging.length; i += 1000) {
    must(await db.from("import_staging").upsert(staging.slice(i, i + 1000), { onConflict: "run_id,line" }), "mellanlagra");
  }
  for (let i = 0; i < errors.length; i += 500) {
    must(await db.from("import_errors").insert(errors.slice(i, i + 500)), "spara fel");
  }
  await bump(db, run.id, "rows_total", rows.length);
  await bump(db, run.id, "skipped", skipped);
  await bump(db, run.id, "errors", errors.length);
  await setRun(db, run.id, eof ? { phase: "select", cursor: 0 } : { cursor: run.cursor + SCAN_BATCH });
}

async function load(db: SupabaseClient, source: Source, run: Run) {
  // De valda raderna (säljarens id) och om storleken ska tas ur id:t.
  const selected = new Map<string, { category: string; useSuffix: boolean }>();
  for (let from = 0; ; from += 1000) {
    const page = must(
      await db
        .from("import_staging")
        .select("seller_item_id, category_id, use_suffix")
        .eq("run_id", run.id)
        .eq("selected", true)
        .range(from, from + 999),
      "läs urvalet",
    ) as { seller_item_id: string; category_id: string; use_suffix: boolean }[];
    page.forEach((r) => selected.set(r.seller_item_id, { category: r.category_id, useSuffix: r.use_suffix }));
    if (page.length < 1000) break;
  }
  const { rows, eof } = await readRows(feedPath(source), run.cursor, LOAD_BATCH);
  const batch = rows.flatMap(({ row }) => {
    const pick = selected.get(row.merchant_product_id);
    return pick ? [normalize(row, pick.category, pick.useSuffix)] : [];
  });
  for (let i = 0; i < batch.length; i += APPLY_CHUNK) {
    must(await db.rpc("import_apply", { p_run: run.id, p_rows: batch.slice(i, i + APPLY_CHUNK) }), "skriv rader");
  }
  await setRun(db, run.id, eof ? { phase: "finish", cursor: 0 } : { cursor: run.cursor + LOAD_BATCH });
}

/**
 * Tumnageln för en bild (brief 97): ~540 px bred JPEG. Har källan en
 * storleksparameter (HomeRooms bildserver tar `mw=`) hämtas den storleken
 * direkt; annars skalas originalet om här med imagescript (WASM).
 */
async function makeThumb(source: Source, sourceUrl: string, original: Uint8Array): Promise<Uint8Array> {
  const param = source.selection?.thumb_param;
  if (param) {
    // Byt bara värdet i adressen (bildservrar som HomeRoom har `$…$` i den,
    // som URLSearchParams skulle koda om); saknas parametern läggs den till.
    const pattern = new RegExp(`([?&]${param.name}=)\\d+`);
    const raw = pattern.test(sourceUrl)
      ? sourceUrl.replace(pattern, `$1${param.width}`)
      : `${sourceUrl}${sourceUrl.includes("?") ? "&" : "?"}${param.name}=${param.width}`;
    const res = await fetch(raw);
    if (!res.ok) throw new Error(`tumnagel ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  const image = await Image.decode(original);
  if (image.width > THUMB_WIDTH) image.resize(THUMB_WIDTH, Image.RESIZE_AUTO);
  return await image.encodeJPEG(THUMB_QUALITY);
}

async function upload(key: string, bytes: Uint8Array, contentType: string) {
  const up = await fetch(`${SUPABASE_URL}/storage/v1/object/catalog/${key}`, {
    method: "POST",
    headers: { ...storageHeaders, "x-upsert": "true", "content-type": contentType, "cache-control": "max-age=31536000" },
    body: bytes,
  });
  if (!up.ok) throw new Error(`uppladdning ${up.status}`);
  return `${SUPABASE_URL}/storage/v1/object/public/catalog/${key}`;
}

async function downloadImages(db: SupabaseClient, source: Source, run: Run) {
  const queue = must(
    await db
      .from("import_image_queue")
      .select("product_id, position, source_url, product:products(slug)")
      .eq("source_id", source.id)
      .order("product_id")
      .order("position")
      .limit(source.selection?.thumb_param ? IMAGE_BATCH : IMAGE_BATCH_RESIZE),
    "läs bildkön",
  ) as unknown as { product_id: string; position: number; source_url: string; product: { slug: string } | null }[];
  if (queue.length === 0) {
    // Listmotorn får de nya bilderna (brief 95; import_finish uppdaterade före bildfasen).
    must(await db.rpc("refresh_product_list"), "uppdatera listmotorn");
    await setRun(db, run.id, { phase: "done", status: "succeeded", finished_at: new Date().toISOString() });
    return;
  }
  let done = 0;
  for (const item of queue) {
    try {
      // Samma bild finns redan på en annan produkt (brief 95): filen återanvänds,
      // och tumnageln med den när den finns (brief 97).
      const existing = must(
        await db.from("product_images").select("url, thumb_url").eq("source_url", item.source_url).order("position").limit(1),
        "sök bilden",
      ) as { url: string; thumb_url: string | null }[];
      let url: string;
      let thumbUrl: string | null = null;
      let original: Uint8Array | null = null;
      if (existing.length > 0) {
        url = existing[0].url;
        thumbUrl = existing[0].thumb_url;
      } else {
        const res = await fetch(item.source_url);
        if (!res.ok) throw new Error(`bild ${res.status}`);
        original = new Uint8Array(await res.arrayBuffer());
        url = await upload(
          `products/${item.product?.slug}/${item.position + 1}.jpg`,
          original,
          res.headers.get("content-type") ?? "image/jpeg",
        );
      }
      // Tumnagel bara för första bilden: korten och mosaikerna visar den.
      if (item.position === 0 && !thumbUrl) {
        if (!original) {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`bild ${res.status}`);
          original = new Uint8Array(await res.arrayBuffer());
        }
        const thumb = await makeThumb(source, item.source_url, original);
        thumbUrl = await upload(`products/${item.product?.slug}/1-thumb.jpg`, thumb, "image/jpeg");
      }
      must(
        await db.from("product_images").upsert(
          {
            product_id: item.product_id,
            url,
            thumb_url: item.position === 0 ? thumbUrl : null,
            position: item.position,
            source_url: item.source_url,
          },
          { onConflict: "product_id,position" },
        ),
        "spara bilden",
      );
      done++;
    } catch (e) {
      must(
        await db.from("import_errors").insert({
          run_id: run.id,
          field: "image",
          reason: `bilden kunde inte hämtas: ${e instanceof Error ? e.message : "okänt fel"}`,
          raw: { product_id: item.product_id, position: item.position },
        }),
        "spara fel",
      );
    }
    must(
      await db.from("import_image_queue").delete().eq("product_id", item.product_id).eq("position", item.position),
      "töm bildkön",
    );
  }
  await bump(db, run.id, "images_downloaded", done);
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const res = await handle(req);
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
});

async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Only POST is supported" }, 405);
  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  if (!(await authorized(req, db))) return json({ error: "Service role or Kroona admin required" }, 401);

  let body: { source?: string; run_id?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  if (!body.source) return json({ error: "'source' is required" }, 400);

  try {
    const source = must(
      await db.from("sources").select("id, slug, url_secret, storage_path, selection").eq("slug", body.source).maybeSingle(),
      "läs källan",
    ) as Source | null;
    if (!source) return json({ error: "Unknown source" }, 404);

    let run: Run;
    if (!body.run_id) {
      // Bara en körning per källa åt gången (brief 102). En körning som inte
      // ändrats på 15 minuter räknas som avbruten och spärrar inte.
      const { data: busy } = await db
        .from("import_runs")
        .select("id, updated_at")
        .eq("source_id", source.id)
        .eq("status", "running")
        .neq("phase", "done")
        .gte("updated_at", new Date(Date.now() - RUN_STALE_MS).toISOString())
        .limit(1);
      if (busy && busy.length > 0) return json({ error: "En körning pågår redan för källan", run_id: busy[0].id }, 409);
      run = await start(db, source);
    } else {
      run = must(
        await db.from("import_runs").select("id, source_id, phase, cursor, status").eq("id", body.run_id).single(),
        "läs körningen",
      ) as Run;
      if (run.source_id !== source.id) return json({ error: "Run does not belong to source" }, 400);
      // En körning som fallerat kan fortsättas där den stannade (brief 102).
      if (run.status === "failed" && run.phase !== "done") await setRun(db, run.id, { status: "running" });
      switch (run.phase) {
        case "scan":
          await scan(db, source, run);
          break;
        case "select":
          must(await db.rpc("import_select", { p_run: run.id }), "urval");
          await setRun(db, run.id, { phase: "load", cursor: 0 });
          break;
        case "load":
          await load(db, source, run);
          break;
        case "finish":
          must(await db.rpc("import_finish", { p_run: run.id }), "avslut");
          await setRun(db, run.id, { phase: "images", cursor: 0 });
          break;
        case "images":
          await downloadImages(db, source, run);
          break;
      }
    }
    const now = must(
      await db.from("import_runs").select("id, phase, cursor, status").eq("id", run.id).single(),
      "läs körningen",
    ) as Run;
    return json({ run_id: now.id, phase: now.phase, cursor: now.cursor, done: now.phase === "done" });
  } catch (e) {
    const message = e instanceof Error ? e.message : "okänt fel";
    console.error("import-feed:", message);
    if (body.run_id) await db.from("import_runs").update({ status: "failed" }).eq("id", body.run_id);
    return json({ error: message }, 500);
  }
}
