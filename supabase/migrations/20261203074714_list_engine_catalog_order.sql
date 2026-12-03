-- Brief 95: katalogens ordning helt bestämd (samma namn och tid finns i flera
-- varianter): sist slugen, och tiden på millisekunden som i appen
-- (byCatalogOrder i lib/db/map.ts). Vyn byggs om; funktionerna läser den
-- per namn och påverkas inte.

drop materialized view private.product_list;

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
  -- Katalogens ordning: utvalda, nyast (på millisekunden, som appen), namn, slug (byCatalogOrder).
  row_number() over (
    order by p.is_featured desc, date_trunc('milliseconds', p.first_seen_at) desc, p.name collate "sv-SE-x-icu", p.slug collate "C"
  ) as catalog_rank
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
create index product_list_search on private.product_list using gin (search_text extensions.gin_trgm_ops);

revoke all on private.product_list from public, anon, authenticated;
