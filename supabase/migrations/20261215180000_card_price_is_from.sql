-- Brief 131: "Från" före priset på produktkorten, bara när erbjudandena har olika
-- priser. Nytt fält priceIsFrom i kortraden (list_products, follow_feed och
-- signal_summaries). Övriga fält är oförändrade och ingen vy byggs om.

-- Sant när något aktivt erbjudande är dyrare än priset kortet visar och inget är
-- billigare (annars vore "Från" fel: kortet visar lägsta nya pris även när ett
-- begagnat är billigare). Räknar varianternas priser i public.offers, inte bara
-- det billigaste per säljare. Med ett filter som rör erbjudandet räknas bara de
-- erbjudanden som matchar, som priset. Samma regel som isFromPrice i appen.
create function private.price_is_from(p_product uuid, p_price integer, p jsonb default '{}')
returns boolean
language sql
stable
set search_path = ''
as $$
  with f as (
    select private.has_offer_filter(coalesce(p->'state', '{}')) as on_,
      coalesce(p->'state'->>'condition', 'all') as cond,
      private.jtext(coalesce(p->'state', '{}'), 'grades') as grades,
      private.jtext(coalesce(p->'state', '{}'), 'retailers') as retailers,
      coalesce((p->'state'->>'inStock')::boolean, false) as in_stock,
      coalesce((p->'state'->>'onSale')::boolean, false) as on_sale
  )
  select coalesce(bool_or(o.price_minor > p_price) and not bool_or(o.price_minor < p_price), false)
  from f
  join private.list_offers lo on lo.product_id = p_product
  join public.offers o on o.product_id = lo.product_id
    and o.seller_organization_id = lo.seller_organization_id
    and o.status = 'active'
    and coalesce(o.condition_grade::text, '') <> 'F'
    -- Samma gruppnyckel som private.list_offers.
    and case when o.source_id is not null then lo.seller_slug || ':' || o.condition_type
             else split_part(o.seller_item_id, ':', 1) end = lo.group_key
  where not f.on_ or (
    coalesce(lo.condition_grade::text, '') <> 'F'
    and (p->>'seller' is null or lo.seller_slug = p->>'seller')
    and (f.cond = 'all' or lo.condition_type::text = f.cond)
    and (cardinality(f.grades) = 0 or lo.condition_type = 'new' or lo.condition_grade::text = any (f.grades))
    and (cardinality(f.retailers) = 0 or lo.seller_slug = any (f.retailers))
    and (not f.in_stock or lo.stock_rank < 2)
    and (not f.on_sale or lo.original_price_minor is not null)
  );
$$;

revoke all on function private.price_is_from(uuid, integer, jsonb) from public, anon, authenticated;

create or replace function private.card_item(pl private.product_list)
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
    'price', pl.base_price / 100.0,
    'priceIsFrom', case when private.price_is_from(pl.id, pl.base_price) then true end
  ));
$$;

create or replace function public.list_products(params jsonb)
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
        'priceIsFrom', case when private.price_is_from(pl.id, g.price_minor, params) then true end,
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
