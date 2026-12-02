-- Brief 94: inläsning av produktfiler (fas05-datamodell 1a Källa, 1b Inläsning
-- av en fil och Matchning). Tabeller för källor, körningar, fel, mellanlagring,
-- kategorimappning och Google-id. Bara service role skriver; klienten läser
-- ingenting här (RLS på, inga policies).

create type public.source_type as enum ('direct', 'network', 'manual');
-- Google-formaten finns som värden men har ingen parser än (94).
create type public.feed_format as enum ('awin_csv', 'google_xml', 'google_csv');
create type public.import_status as enum ('running', 'succeeded', 'failed');

-- En källa = en fil från en säljare. url_secret är NAMNET på hemligheten med
-- adressen (Edge Function secrets), aldrig själva adressen.
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  type public.source_type not null,
  format public.feed_format not null,
  url_secret text,
  -- Testkällor: filen i bucketen feeds.
  storage_path text,
  network text,
  program_id text,
  -- Urval, t.ex. {"per_category": 25, "images_per_product": 2}. null = allt.
  selection jsonb,
  is_active boolean not null default true,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  constraint sources_location_check check (num_nonnulls(url_secret, storage_path) = 1)
);
create index sources_organization_id_idx on public.sources (organization_id);

create table public.import_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status public.import_status not null default 'running',
  -- Fasen som körs (start, scan, select, load, finish, images) och var den är.
  phase text not null default 'start',
  cursor integer not null default 0,
  rows_total integer not null default 0,
  new_products integer not null default 0,
  new_offers integer not null default 0,
  updated_offers integer not null default 0,
  expired_offers integer not null default 0,
  -- Utanför urvalet eller mappat till '-'.
  skipped integer not null default 0,
  errors integer not null default 0,
  -- Regel 6 (96): hur många som hade gått till matchningskön. Bara räknas i 94.
  would_queue integer not null default 0,
  images_downloaded integer not null default 0
);
create index import_runs_source_id_idx on public.import_runs (source_id, started_at desc);

create table public.import_errors (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.import_runs (id) on delete cascade,
  seller_item_id text,
  field text,
  reason text not null,
  raw jsonb,
  created_at timestamptz not null default now()
);
create index import_errors_run_id_idx on public.import_errors (run_id);

-- Mellanlagring under en körning (fasen scan): bara det urvalet behöver.
-- Töms när körningen är klar.
create table public.import_staging (
  run_id uuid not null references public.import_runs (id) on delete cascade,
  line integer not null,
  seller_item_id text not null,
  group_id text not null,
  category_id uuid not null references public.categories (id) on delete cascade,
  merchant_path text not null,
  selected boolean not null default false,
  primary key (run_id, line)
);
create index import_staging_group_idx on public.import_staging (run_id, group_id);

-- Butikens kategoristig (prefix) → Kroona-kategori. null = hoppa över ('-').
create table public.category_mappings (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete cascade,
  prefix text not null,
  category_id uuid references public.categories (id) on delete cascade,
  unique (source_id, prefix)
);
create index category_mappings_category_id_idx on public.category_mappings (category_id);

-- Google-produktkategorins id per Kroona-kategori (för Google-format senare).
create table public.category_google_ids (
  category_id uuid not null references public.categories (id) on delete cascade,
  google_id integer not null,
  primary key (category_id, google_id)
);
create index category_google_ids_google_id_idx on public.category_google_ids (google_id);

-- Grupp-id per källa → produkt (regel 4). Egen tabell i stället för en kolumn
-- på produkten: en produkt kan få erbjudanden från flera källor (regel 2), och
-- varje källa har sitt eget grupp-id.
create table public.product_sources (
  source_id uuid not null references public.sources (id) on delete cascade,
  source_group_id text not null,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (source_id, source_group_id)
);
create index product_sources_product_id_idx on public.product_sources (product_id);
alter table public.products drop column source_group_id;

alter table public.offers
  add column source_id uuid references public.sources (id) on delete set null,
  add column merchant_url text,
  add constraint offers_source_item_key unique (source_id, seller_item_id);
create index offers_source_id_idx on public.offers (source_id);

alter table public.product_images
  add column source_url text,
  add constraint product_images_source_url_key unique (source_url);

-- Regel 3 (varumärke + MPN) när ett format har MPN. HomeRoom har inget.
alter table public.variants add column mpn text;

-- product_cards används inte av appen sedan brief 87.
drop view public.product_cards;

alter table public.sources enable row level security;
alter table public.import_runs enable row level security;
alter table public.import_errors enable row level security;
alter table public.import_staging enable row level security;
alter table public.category_mappings enable row level security;
alter table public.category_google_ids enable row level security;
alter table public.product_sources enable row level security;

revoke all on public.sources, public.import_runs, public.import_errors, public.import_staging,
  public.category_mappings, public.category_google_ids, public.product_sources
from anon, authenticated;

-- Privat bucket för produktfiler: en kopia av senaste filen per källa och
-- testfilerna. Inga policies: bara service role läser och skriver.
insert into storage.buckets (id, name, public)
values ('feeds', 'feeds', false)
on conflict (id) do nothing;
