-- Brief 97: tumnaglar för korten. product_images får thumb_url (första
-- bildens tumnagel, ~540 px bred JPEG). Listmotorn ger tumnageln som kortets
-- bild (originalet som reserv) och originalet i fullImageUrl (L-kort, hero,
-- förhämtning). Sammanfattningarnas bilder blir tumnaglar.

alter table public.product_images add column thumb_url text;

-- Vyn byggs om med thumb_url; card_item beror på vyns radtyp och byggs om med den.
drop function private.card_item(private.product_list);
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
  img.thumb_url,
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
  select i.url, i.thumb_url, i.aspect_ratio from public.product_images i where i.product_id = p.id order by i.position limit 1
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

create function private.card_item(pl private.product_list)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', pl.slug,
    'name', pl.name,
    'brand', pl.brand,
    'imageUrl', coalesce(pl.thumb_url, pl.image_url, ''),
    'fullImageUrl', pl.image_url,
    'aspectRatio', pl.aspect_ratio,
    'featured', case when pl.is_featured then true end,
    'sustainabilityScore', pl.sustainability_score,
    'rating', pl.rating,
    'reviewCount', pl.review_count,
    'isUsed', case when pl.has_used and not pl.has_new then true end,
    'isNew', case when not pl.initial_load and pl.first_seen_at > now() - interval '30 days' then true end,
    'price', pl.base_price / 100.0
  ));
$$;

revoke all on function private.card_item(private.product_list) from public, anon, authenticated;

create or replace function public.list_products(params jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with e as materialized (
    select * from private.lp_eval(params) e
    where e.d_index and e.d_types and e.d_cats and e.d_sizes and e.d_colors and e.d_genders
      and e.d_mat and e.d_brands and e.d_styles and e.off_ok
  ),
  ordered as (
    select e.*,
      (not pl.initial_load and pl.first_seen_at > now() - interval '30 days') as is_new,
      row_number() over (
        order by
          case when params->>'sort' = 'priceAsc' then e.price_minor end asc,
          case when params->>'sort' = 'priceDesc' then e.price_minor end desc,
          case when params->>'sort' = 'newest' then (not pl.initial_load and pl.first_seen_at > now() - interval '30 days') end desc,
          e.ord
      ) as n
    from e join private.product_list pl on pl.id = e.id
  ),
  page as (
    select * from ordered o
    where o.n > coalesce((params->>'offset')::integer, 0)
      and o.n <= coalesce((params->>'offset')::integer, 0) + least(coalesce((params->>'limit')::integer, 24), 100)
  )
  select jsonb_build_object(
    'total', (select count(*) from e),
    'items', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', pl.slug,
        'name', pl.name,
        'brand', pl.brand,
        'imageUrl', coalesce(pl.thumb_url, pl.image_url, ''),
        'fullImageUrl', pl.image_url,
        'aspectRatio', pl.aspect_ratio,
        'featured', case when pl.is_featured then true end,
        'sustainabilityScore', pl.sustainability_score,
        'rating', pl.rating,
        'reviewCount', pl.review_count,
        'isUsed', case when pl.has_used and not pl.has_new then true end,
        'isNew', case when g.is_new then true end,
        'price', g.price_minor / 100.0,
        'priceIsUsed', case when g.price_used then true end,
        'originalPrice', g.original_minor / 100.0
      )) order by g.n)
      from page g join private.product_list pl on pl.id = g.id
    ), '[]'::jsonb)
  );
$$;

create or replace function public.collection_summaries(slugs text[] default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cols as (
    select c.id, c.slug, c.position, c.selection_mode, c.rule_brand_id, st.name as rule_style
    from public.collections c
    left join public.styles st on st.id = c.rule_style_id
    where c.visibility = 'public' and (slugs is null or c.slug = any (slugs))
  ),
  members as (
    select cols.id as collection_id, pl.*
    from cols
    join public.collection_items ci on ci.collection_id = cols.id and cols.selection_mode = 'handpicked'
    join private.product_list pl on pl.id = ci.product_id
    union all
    select cols.id, pl.*
    from cols
    join private.product_list pl
      on cols.selection_mode = 'rule'
     and (cols.rule_brand_id is null or pl.brand_id = cols.rule_brand_id)
     and (cols.rule_style is null or pl.style = cols.rule_style)
  ),
  summary as (
    select m.collection_id, count(*)::int as n,
      (count(*) filter (where not m.initial_load and m.first_seen_at > now() - interval '30 days'))::int as new_n,
      (array_agg(coalesce(m.thumb_url, m.image_url, '') order by m.catalog_rank))[1:4] as images
    from members m group by m.collection_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', cols.slug, 'count', coalesce(s.n, 0), 'newCount', coalesce(s.new_n, 0), 'images', to_jsonb(coalesce(s.images, '{}')))
    order by cols.position), '[]'::jsonb)
  from cols left join summary s on s.collection_id = cols.id;
$$;

create or replace function public.area_summaries()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.slug, 'count', s.n, 'images', to_jsonb(s.images)) order by a.position), '[]'::jsonb)
  from public.areas a
  cross join lateral (
    select count(*)::int as n,
      coalesce((array_agg(coalesce(pl.thumb_url, pl.image_url, '') order by x.ord))[1:4], '{}') as images
    from private.lp_select(jsonb_build_object('area', a.slug)) x
    join private.product_list pl on pl.id = x.id
  ) s;
$$;

create or replace function public.top_signals(exclude jsonb default '[]', lim integer default 4, min_count integer default 3)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with sig as (
    select 'brand' as type, pl.brand as value, count(*) as n, min(pl.catalog_rank) as first,
      (array_agg(coalesce(pl.thumb_url, pl.image_url, '') order by pl.catalog_rank))[1:4] as images
    from private.product_list pl group by pl.brand
    union all
    select 'style', pl.style, count(*), min(pl.catalog_rank),
      (array_agg(coalesce(pl.thumb_url, pl.image_url, '') order by pl.catalog_rank))[1:4]
    from private.product_list pl where pl.style is not null group by pl.style
  ),
  kept as (
    select * from sig
    where n >= min_count
      and not exists (
        select 1 from jsonb_array_elements(coalesce(exclude, '[]')) e
        where e->>'type' = sig.type and e->>'value' = sig.value
      )
    order by n desc, (type = 'style'), first
    limit least(greatest(lim, 0), 24)
  )
  select coalesce(jsonb_agg(jsonb_build_object('type', type, 'value', value, 'count', n, 'images', to_jsonb(images))
                            order by n desc, (type = 'style'), first), '[]'::jsonb)
  from kept;
$$;
