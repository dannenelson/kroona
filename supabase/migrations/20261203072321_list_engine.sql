-- Brief 95: listmotorn. Produktlistorna hämtar en sida i taget, och filter,
-- sortering, sökning och antal räknas i databasen i stället för i telefonen.
-- Samma regler som lib/productFilters.ts och lib/search.ts (se rapporten).
--
-- Synlighet: funktionerna är security definer och läser bara förberäknade
-- tabeller som byggs av synliga rader: aktiv produkt, aktivt varumärke och
-- minst ett aktivt erbjudande från en aktiv organisation. Dolda produkter,
-- varumärken och organisationer (t.ex. Testbutiken) kan aldrig läsas här.

-- ---------------------------------------------------------------------------
-- Nya fält och tabeller
-- ---------------------------------------------------------------------------

-- Nyhet (fas05-datamodell 1a beslut 2, ändrat 2026-12-03): en produkt som kom
-- med i sin källas första inläsning är aldrig Nyhet.
alter table public.products add column initial_load boolean not null default false;
update public.products p set initial_load = true
where exists (select 1 from public.product_sources ps where ps.product_id = p.id);

-- Appens typnyckel per kategori (stol, textil …), från data/categoryTypes.ts (seed).
alter table public.categories add column app_type text;

-- Synonymer och stoppord för sökningen (data/searchSynonyms.ts, seed). I
-- databasen så att dialogen (97) och andra klienter använder samma.
create table public.search_synonyms (
  word text not null,
  alt text not null,
  primary key (word, alt)
);
create table public.search_stopwords (word text primary key);
alter table public.search_synonyms enable row level security;
alter table public.search_stopwords enable row level security;
create policy "Synonymer är publika" on public.search_synonyms for select to anon, authenticated using (true);
create policy "Stoppord är publika" on public.search_stopwords for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.search_synonyms, public.search_stopwords from anon, authenticated;

-- Gamla slugs som leder vidare (dummyprodukterna fick läsbara slugs i brief 95).
create table public.product_slug_redirects (
  old_slug text primary key,
  product_id uuid not null references public.products (id) on delete cascade
);
create index product_slug_redirects_product_id_idx on public.product_slug_redirects (product_id);
alter table public.product_slug_redirects enable row level security;
create policy "Omdirigeringar är publika" on public.product_slug_redirects for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.product_slug_redirects from anon, authenticated;

-- Samma bild får finnas på flera produkter (unik per produkt, inte i hela tabellen).
alter table public.product_images drop constraint product_images_source_url_key;
alter table public.product_images add constraint product_images_product_source_url_key unique (product_id, source_url);
create index product_images_source_url_idx on public.product_images (source_url);

-- Erbjudanden syns bara från aktiva organisationer (dolda, t.ex. Testbutiken, syns inte).
drop policy "Aktiva och utgångna erbjudanden är publika" on public.offers;
create policy "Aktiva och utgångna erbjudanden från aktiva säljare är publika" on public.offers
  for select to anon, authenticated
  using (
    status in ('active', 'expired')
    and exists (select 1 from public.organizations o where o.id = seller_organization_id and o.status = 'active')
  );

-- ---------------------------------------------------------------------------
-- Förberäkning: erbjudandena som appen visar dem, och en rad per synlig produkt
-- ---------------------------------------------------------------------------

-- Erbjudanden som appen grupperar dem (lib/db/map.ts toOffers): inlästa per
-- säljare och skick, seedens per id före ':'. Det billigaste i gruppen står
-- för gruppen (pris, ordinarie pris, skickgrad); lagret är det bästa.
create materialized view private.list_offers as
with visible as (
  select o.*, org.slug as seller_slug
  from public.offers o
  join public.organizations org on org.id = o.seller_organization_id and org.status = 'active'
  join public.products p on p.id = o.product_id and p.status = 'active'
  join public.brands b on b.id = p.brand_id and b.status = 'active'
  where o.status = 'active'
),
grouped as (
  select v.*,
    case when v.source_id is not null then v.seller_slug || ':' || v.condition_type else split_part(v.seller_item_id, ':', 1) end as group_key
  from visible v
)
select distinct on (g.product_id, g.group_key)
  g.product_id,
  g.group_key,
  g.seller_organization_id,
  g.seller_slug,
  g.condition_type,
  g.condition_grade,
  g.price_minor,
  g.original_price_minor,
  (select min(case x.stock when 'in_stock' then 0 when 'low' then 1 else 2 end)
     from grouped x where x.product_id = g.product_id and x.group_key = g.group_key) as stock_rank
from grouped g
order by g.product_id, g.group_key, g.price_minor;
create unique index list_offers_key on private.list_offers (product_id, group_key);
create index list_offers_seller_idx on private.list_offers (seller_slug);

-- Materialgrupper som i appen (MATERIAL_GROUPS i lib/productFilters.ts).
create function private.material_groups(material text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array_remove(array[
    case when material ~* 'läder|mocka' then 'Läder' end,
    case when material ~* 'ull|alpacka' then 'Ull' end,
    case when material ~* '\mek\M|ask|trä' then 'Trä' end,
    case when material ~* 'rotting' then 'Rotting' end,
    case when material ~* 'mässing|aluminium|stål' then 'Metall' end,
    case when material ~* 'bouclé|tyg|mesh|polyester|bomull|lin' then 'Textil' end,
    case when material ~* 'plast|acetat|gummi' then 'Plast' end
  ], null);
$$;

-- En rad per synlig produkt med det listor filtrerar, sorterar och visar.
create materialized view private.product_list as
with recursive tree as (
  select id, slug, parent_id, app_type, array[id] as path, slug as root_slug
  from public.categories where parent_id is null
  union all
  select c.id, c.slug, c.parent_id, c.app_type, t.path || c.id, t.root_slug
  from public.categories c join tree t on c.parent_id = t.id
),
prices as (
  select product_id,
    min(price_minor) filter (where condition_type = 'new') as new_price,
    min(price_minor) filter (where condition_type = 'used') as used_price
  from private.list_offers group by product_id
)
select
  p.id,
  p.slug,
  p.name,
  b.id as brand_id,
  b.name as brand,
  t.path as category_path,
  case t.root_slug when 'mode' then 'kläder' when 'hem-inredning' then 'möbler' when 'elektronik' then 'elektronik' end as category_key,
  t.app_type as type_key,
  s.name as style,
  p.gender::text as gender,
  p.sustainability_score,
  p.rating,
  p.review_count,
  p.is_featured,
  p.first_seen_at,
  p.initial_load,
  img.url as image_url,
  img.aspect_ratio,
  coalesce((select array_agg(distinct v.color) from public.variants v where v.product_id = p.id and v.color is not null), '{}') as colors,
  coalesce((select array_agg(distinct v.size) from public.variants v where v.product_id = p.id and v.size is not null), '{}') as sizes,
  private.material_groups(coalesce(p.material, '')) as material_groups,
  -- Sökningens text: samma fält som lib/search.ts (namn, varumärke, typ, kategori, stil, material).
  lower(concat_ws(' ', p.name, b.name, t.app_type,
    case t.root_slug when 'mode' then 'kläder' when 'hem-inredning' then 'möbler' when 'elektronik' then 'elektronik' end,
    s.name, p.material)) as search_text,
  -- Kortets pris: lägsta nya, annars lägsta begagnade (lib/cardProduct.ts).
  coalesce(pr.new_price, pr.used_price) as base_price,
  pr.new_price is not null as has_new,
  pr.used_price is not null as has_used,
  -- Katalogens ordning: utvalda, nyast, namn (byCatalogOrder).
  row_number() over (order by p.is_featured desc, p.first_seen_at desc, p.name collate "sv-SE-x-icu") as catalog_rank
from public.products p
join public.brands b on b.id = p.brand_id and b.status = 'active'
join tree t on t.id = p.category_id
join prices pr on pr.product_id = p.id
left join public.styles s on s.id = p.style_id
left join lateral (
  select i.url, i.aspect_ratio from public.product_images i where i.product_id = p.id order by i.position limit 1
) img on true
where p.status = 'active';
create unique index product_list_id on private.product_list (id);
create unique index product_list_slug on private.product_list (slug);
create index product_list_rank on private.product_list (catalog_rank);
create index product_list_brand on private.product_list (brand_id);
create index product_list_category_path on private.product_list using gin (category_path);
create index product_list_colors on private.product_list using gin (colors);
create index product_list_sizes on private.product_list using gin (sizes);
create index product_list_materials on private.product_list using gin (material_groups);
create extension if not exists pg_trgm with schema extensions;
create index product_list_search on private.product_list using gin (search_text extensions.gin_trgm_ops);

revoke all on private.list_offers, private.product_list from public, anon, authenticated;

-- Uppdateras efter inläsning (import_finish) och seed.
create function public.refresh_product_list()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  refresh materialized view concurrently private.list_offers;
  refresh materialized view concurrently private.product_list;
end;
$$;
revoke all on function public.refresh_product_list() from public, anon, authenticated;
grant execute on function public.refresh_product_list() to service_role;
