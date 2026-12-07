-- Brief 109 del 2: Storlek och Mått som två filter i listmotorn. Vyn får
-- sizes (bara apparel, shoe, one_size) och dimensions (bara dimension och
-- diameter) som normaliserade nycklar ur variants.size_key (del 1). Filtret
-- `dimensions` i tillståndet, och product_facets räknar båda fasetterna och
-- ger deras värden i storleksordning (size_sort). Övrigt som förut.

-- Sorteringsvärdet för en nyckel i Storlek eller Mått (samma tolkning som
-- variants.size_sort): i Storlek är ett tal en skostorlek, i Mått en diameter
-- ("ø200") eller B×L.
create function private.size_key_sort(p_facet text, p_key text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select sort from private.parse_size(
    p_key,
    case when p_facet = 'sizes' then 'mode' else 'hem-inredning' end,
    case when p_facet = 'sizes' then 'skor' end
  );
$$;

revoke all on function private.size_key_sort(text, text) from public, anon, authenticated;

-- Vyn byggs om med dimensions; card_item beror på vyns radtyp och byggs om med den.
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
  -- Storlek (kläder, skor, One size) och Mått (B×L, diameter) var för sig, som
  -- normaliserade nycklar (brief 109).
  coalesce((select array_agg(distinct v.size_key) from public.variants v
    where v.product_id = p.id and v.size_kind in ('apparel', 'shoe', 'one_size')), '{}') as sizes,
  coalesce((select array_agg(distinct v.size_key) from public.variants v
    where v.product_id = p.id and v.size_kind in ('dimension', 'diameter')), '{}') as dimensions,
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
create index product_list_dimensions on private.product_list using gin (dimensions);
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

-- Listmotorn: filtret dimensions bredvid sizes.
drop function public.list_products(jsonb);
drop function public.product_facets(jsonb);
drop function private.lp_eval(jsonb, boolean);

create function private.lp_eval(p jsonb, facets boolean DEFAULT false)
 RETURNS TABLE(id uuid, ord bigint, d_index boolean, d_index3 boolean, d_index4 boolean, d_types boolean, d_cats boolean, d_sizes boolean, d_dims boolean, d_colors boolean, d_genders boolean, d_mat boolean, d_brands boolean, d_styles boolean, off_ok boolean, ok_new boolean, ok_used boolean, price_minor integer, price_used boolean, original_minor integer, e_any boolean, e_used boolean, e_sale boolean, e_stock boolean, sellers text[], ok_sellers text[], grades text[], has_new boolean, has_used boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  st jsonb := coalesce(p->'state', '{}');
  v_cond text := coalesce(st->>'condition', 'all');
  v_grades text[] := private.jtext(st, 'grades');
  v_ret text[] := private.jtext(st, 'retailers');
  v_stock boolean := coalesce((st->>'inStock')::boolean, false);
  v_sale boolean := coalesce((st->>'onSale')::boolean, false);
  v_min numeric := (st->>'priceMin')::numeric * 100;
  v_max numeric := (st->>'priceMax')::numeric * 100;
  v_idx numeric := (st->>'minIndex')::numeric;
  v_types text[] := private.jtext(st, 'types');
  v_cats text[] := private.jtext(st, 'categories');
  v_sizes text[] := private.jtext(st, 'sizes');
  v_dims text[] := private.jtext(st, 'dimensions');
  v_colors text[] := private.jtext(st, 'colors');
  v_genders text[] := private.jtext(st, 'genders');
  v_mats text[] := private.jtext(st, 'materials');
  v_brands text[] := private.jtext(st, 'brands');
  v_styles text[] := private.jtext(st, 'styles');
  v_seller text := p->>'seller';
  v_offer_filter boolean := private.has_offer_filter(st);
begin
  return query
  select pl.id, s.ord,
    v_idx is null or coalesce(pl.sustainability_score, 0) >= v_idx,
    coalesce(pl.sustainability_score, 0) >= 3,
    coalesce(pl.sustainability_score, 0) >= 4,
    cardinality(v_types) = 0 or pl.type_key = any (v_types),
    cardinality(v_cats) = 0 or pl.category_key = any (v_cats),
    cardinality(v_sizes) = 0 or pl.sizes && v_sizes,
    cardinality(v_dims) = 0 or pl.dimensions && v_dims,
    cardinality(v_colors) = 0 or pl.colors && v_colors,
    cardinality(v_genders) = 0 or pl.gender = any (v_genders),
    cardinality(v_mats) = 0 or pl.material_groups && v_mats,
    cardinality(v_brands) = 0 or pl.brand = any (v_brands),
    cardinality(v_styles) = 0 or pl.style = any (v_styles),
    o.st_price is not null and (v_min is null or o.st_price >= v_min) and (v_max is null or o.st_price <= v_max),
    o.new_price is not null and (v_min is null or o.new_price >= v_min) and (v_max is null or o.new_price <= v_max),
    o.used_price is not null and (v_min is null or o.used_price >= v_min) and (v_max is null or o.used_price <= v_max),
    case when v_offer_filter then o.st_price else pl.base_price end,
    case when v_offer_filter then o.st_cond = 'used' else false end,
    case when v_offer_filter then o.st_orig end,
    o.e_any, o.e_used, o.e_sale, o.e_stock,
    o.sellers,
    case when facets then array(
      -- Butiken räknas när dess billigaste erbjudande som klarar övriga
      -- villkor (utom butiksvalet) ligger inom prisintervallet.
      select y.seller_slug from private.list_offers y
      where y.product_id = pl.id
        and (v_seller is null or y.seller_slug = v_seller)
        and coalesce(y.condition_grade::text, '') <> 'F'
        and (v_cond = 'all' or y.condition_type::text = v_cond)
        and (cardinality(v_grades) = 0 or y.condition_type = 'new' or y.condition_grade::text = any (v_grades))
        and (not v_stock or y.stock_rank < 2)
        and (not v_sale or y.original_price_minor is not null)
      group by y.seller_slug
      having (v_min is null or min(y.price_minor) >= v_min) and (v_max is null or min(y.price_minor) <= v_max)
    ) end,
    o.grades, o.has_new, o.has_used
  from private.lp_select(p) s
  join private.product_list pl on pl.id = s.id
  cross join lateral (
    select
      min(x.price_minor) filter (where x.m and x.c) as st_price,
      (array_agg(x.condition_type::text order by x.price_minor) filter (where x.m and x.c))[1] as st_cond,
      (array_agg(x.original_price_minor order by x.price_minor) filter (where x.m and x.c))[1] as st_orig,
      min(x.price_minor) filter (where x.m and x.condition_type = 'new') as new_price,
      min(x.price_minor) filter (where x.m and x.condition_type = 'used') as used_price,
      coalesce(bool_or(x.nf), false) as e_any,
      coalesce(bool_or(x.nf and x.condition_type = 'used'), false) as e_used,
      coalesce(bool_or(x.nf and x.original_price_minor is not null), false) as e_sale,
      coalesce(bool_or(x.nf and x.stock_rank < 2), false) as e_stock,
      case when facets then array_agg(distinct x.seller_slug) end as sellers,
      case when facets then array_remove(array_agg(distinct x.condition_grade::text) filter (where x.condition_grade::text in ('A', 'B', 'C', 'D', 'E')), null) end as grades,
      coalesce(bool_or(x.condition_type = 'new'), false) as has_new,
      coalesce(bool_or(x.condition_type = 'used'), false) as has_used
    from (
      select lo.*,
        coalesce(lo.condition_grade::text, '') <> 'F' as nf,
        coalesce(lo.condition_grade::text, '') <> 'F'
          and (cardinality(v_grades) = 0 or lo.condition_type = 'new' or lo.condition_grade::text = any (v_grades))
          and (cardinality(v_ret) = 0 or lo.seller_slug = any (v_ret))
          and (not v_stock or lo.stock_rank < 2)
          and (not v_sale or lo.original_price_minor is not null) as m,
        v_cond = 'all' or lo.condition_type::text = v_cond as c
      from private.list_offers lo
      where lo.product_id = pl.id and (v_seller is null or lo.seller_slug = v_seller)
    ) x
  ) o;
end;
$function$;

create function public.list_products(params jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with e as materialized (
    select * from private.lp_eval(params) e
    where e.d_index and e.d_types and e.d_cats and e.d_sizes and e.d_dims and e.d_colors and e.d_genders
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
      )) || case when coalesce((params->>'detail')::boolean, false) then jsonb_strip_nulls(jsonb_build_object(
        -- Dialogens sökning (brief 98): det AI:n behöver för att välja och förklara.
        'category', c.name,
        'style', pl.style,
        'colors', to_jsonb(pl.colors),
        'material', p.material,
        'condition', case when pl.has_new and pl.has_used then 'ny och begagnad' when pl.has_used then 'begagnad' else 'ny' end
      )) else '{}'::jsonb end order by g.n)
      from page g join private.product_list pl on pl.id = g.id
      left join public.products p on p.id = pl.id
      left join public.categories c on c.id = p.category_id
    ), '[]'::jsonb)
  );
$function$;

create function public.product_facets(params jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with e as materialized (
    select e.*, pl.sizes, pl.dimensions, pl.colors, pl.gender, pl.material_groups, pl.brand, pl.style,
      pl.type_key, pl.category_key, pl.base_price, pl.sustainability_score
    from private.lp_eval(params, true) e join private.product_list pl on pl.id = e.id
  ),
  -- Produktnivåns filter utom ett (fasetten som räknas).
  f as (
    select e.*,
      e.d_index and e.d_types and e.d_cats as core,
      e.d_sizes and e.d_dims and e.d_colors and e.d_genders and e.d_mat and e.d_brands and e.d_styles as lists
    from e
  ),
  facet_rows as (
    select 'sizes' as facet, v, f.core and f.d_dims and f.d_colors and f.d_genders and f.d_mat and f.d_brands and f.d_styles and f.off_ok as ok
    from f, unnest(f.sizes) v
    union all
    select 'dimensions', v, f.core and f.d_sizes and f.d_colors and f.d_genders and f.d_mat and f.d_brands and f.d_styles and f.off_ok
    from f, unnest(f.dimensions) v
    union all
    select 'colors', v, f.core and f.d_sizes and f.d_dims and f.d_genders and f.d_mat and f.d_brands and f.d_styles and f.off_ok
    from f, unnest(f.colors) v
    union all
    select 'genders', f.gender, f.core and f.d_sizes and f.d_dims and f.d_colors and f.d_mat and f.d_brands and f.d_styles and f.off_ok
    from f where f.gender is not null
    union all
    select 'materials', v, f.core and f.d_sizes and f.d_dims and f.d_colors and f.d_genders and f.d_brands and f.d_styles and f.off_ok
    from f, unnest(f.material_groups) v
    union all
    select 'brands', f.brand, f.core and f.d_sizes and f.d_dims and f.d_colors and f.d_genders and f.d_mat and f.d_styles and f.off_ok
    from f
    union all
    select 'styles', f.style, f.core and f.d_sizes and f.d_dims and f.d_colors and f.d_genders and f.d_mat and f.d_brands and f.off_ok
    from f where f.style is not null
    union all
    select 'retailers', v, f.core and f.lists and v = any (f.ok_sellers)
    from f, unnest(f.sellers) v
  ),
  facet_counts as (
    select facet, v, count(*)::integer as total, (count(*) filter (where ok))::integer as n
    from facet_rows where v is not null and v <> '' group by facet, v
  ),
  brand_top as (
    select f.brand, count(*) filter (where f.e_any) as n from f group by f.brand
    order by n desc, f.brand collate "sv-SE-x-icu" limit 4
  )
  select jsonb_build_object(
    'total', (select count(*) filter (where core and lists and off_ok) from f),
    'counts', (select jsonb_build_object(
      'conditionNew', count(*) filter (where core and lists and ok_new),
      'conditionUsed', count(*) filter (where core and lists and ok_used),
      'index3', count(*) filter (where d_types and d_cats and lists and off_ok and d_index3),
      'index4', count(*) filter (where d_types and d_cats and lists and off_ok and d_index4)
    ) from f),
    'lists', (
      select coalesce(jsonb_object_agg(x.facet, x.vals), '{}') from (
        -- Storlek och Mått i storleksordning (size_sort), övriga som förut.
        select facet, jsonb_agg(jsonb_build_object('value', v, 'total', total, 'count', n)
          order by case when facet in ('sizes', 'dimensions') then private.size_key_sort(facet, v) end, v) as vals
        from facet_counts group by facet
      ) x
    ),
    'available', (select jsonb_build_object(
      'condition', bool_or(has_new) and bool_or(has_used),
      'grades', (select count(distinct g) from f, unnest(f.grades) g) >= 2,
      'price', count(distinct base_price) >= 2,
      'sustainability', count(distinct case when sustainability_score is null then 0 when sustainability_score >= 4 then 4
                                             when sustainability_score >= 3 then 3 else 1 end) >= 2,
      'fashion', count(*) > 0 and count(*) filter (where category_key = 'kläder') * 2 >= count(*),
      'priceMin', coalesce(floor(min(base_price) / 100.0 / 100) * 100, 0),
      'priceMax', coalesce(ceil(max(base_price) / 100.0 / 100) * 100, 0)
    ) from f),
    'picks', (select jsonb_build_object(
      'baseTotal', count(*),
      'genders', jsonb_build_object(
        'dam', count(*) filter (where e_any and gender = 'dam'),
        'herr', count(*) filter (where e_any and gender = 'herr'),
        'unisex', count(*) filter (where e_any and gender = 'unisex')),
      'types', (select coalesce(jsonb_object_agg(t, (select count(*) from f f2 where f2.e_any and f2.type_key = t)), '{}')
                from unnest(array['stol', 'soffa', 'bord', 'förvaring', 'belysning', 'matta', 'textil', 'dekor', 'teknik']) t),
      'categories', jsonb_build_object(
        'kläder', count(*) filter (where e_any and category_key = 'kläder'),
        'möbler', count(*) filter (where e_any and category_key = 'möbler'),
        'elektronik', count(*) filter (where e_any and category_key = 'elektronik')),
      'used', count(*) filter (where e_used),
      'onSale', count(*) filter (where e_sale),
      'inStock', count(*) filter (where e_stock),
      'brands', (select coalesce(jsonb_agg(jsonb_build_object('brand', b.brand, 'count', b.n) order by b.n desc, b.brand collate "sv-SE-x-icu"), '[]') from brand_top b)
    ) from f)
  );
$function$;

revoke all on function private.lp_eval(jsonb, boolean) from public, anon, authenticated;
revoke all on function public.list_products(jsonb), public.product_facets(jsonb) from public;
grant execute on function public.list_products(jsonb), public.product_facets(jsonb) to anon, authenticated, service_role;
