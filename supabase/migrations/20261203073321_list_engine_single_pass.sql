-- Brief 95: listmotorn i ett svep. Första versionen körde om urvalet för varje
-- antal i Filter-sheeten (ett fyrtiotal gånger, ~1 s). Nu räknas varje
-- produkt en gång: lp_eval ger en rad per produkt i urvalet med ett ja/nej per
-- filter och erbjudandenas priser; listan och alla antal är sedan summor över
-- de raderna. Samma regler som förut (lib/productFilters.ts, lib/search.ts).

drop function public.list_products(jsonb);
drop function public.product_facets(jsonb);
drop function public.search_suggestions(text[]);
drop function private.lp_count(jsonb, jsonb);
drop function private.lp_filtered(jsonb, jsonb, text);
drop function private.lp_select(jsonb);

-- ---------------------------------------------------------------------------
-- Urvalet: listans produkter och deras egen ordning (ord)
-- ---------------------------------------------------------------------------

create function private.lp_select(p jsonb)
returns table (id uuid, ord bigint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_q boolean := p ? 'q';
  v_words text[] := private.search_words(p->>'q');
  v_regexes text[];
  v_cat uuid;
  v_used boolean := coalesce((p->>'used')::boolean, false);
  v_area boolean := p ? 'area';
  v_area_cats uuid[] := '{}';
  v_area_styles text[] := '{}';
  v_brand text := p->>'brand';
  v_seller text := p->>'seller';
  v_coll boolean := p ? 'collection';
  v_coll_ids uuid[];
  v_rule_brand text;
  v_rule_style text;
  v_similar boolean := p ? 'similar_to';
  v_base private.product_list%rowtype;
  v_exclude text := p->>'exclude_product';
  v_mode public.selection_mode;
  v_coll_id uuid;
begin
  if v_q then
    if cardinality(v_words) = 0 then
      return; -- inga sökord: inga träffar (som searchProducts)
    end if;
    select array_agg(private.variants_regex(private.search_variants(w))) into v_regexes from unnest(v_words) w;
  end if;
  if p ? 'category' then
    select c.id into v_cat from public.categories c where c.slug = p->>'category';
    if v_cat is null then return; end if;
  end if;
  if v_area then
    if not exists (select 1 from public.areas a where a.slug = p->>'area') then return; end if;
    select coalesce(array_agg(ac.category_id), '{}') into v_area_cats
    from public.areas a join public.area_categories ac on ac.area_id = a.id where a.slug = p->>'area';
    select coalesce(array_agg(s.name), '{}') into v_area_styles
    from public.areas a join public.area_styles ast on ast.area_id = a.id join public.styles s on s.id = ast.style_id
    where a.slug = p->>'area';
  end if;
  if v_coll then
    select c.id, c.selection_mode, b.name, s.name into v_coll_id, v_mode, v_rule_brand, v_rule_style
    from public.collections c
    left join public.brands b on b.id = c.rule_brand_id
    left join public.styles s on s.id = c.rule_style_id
    where c.slug = p->>'collection' and c.visibility = 'public' and c.owner_user_id is null;
    if v_coll_id is null then return; end if;
    if v_mode = 'handpicked' then
      select coalesce(array_agg(ci.product_id), '{}') into v_coll_ids from public.collection_items ci where ci.collection_id = v_coll_id;
    end if;
  end if;
  if v_similar then
    select * into v_base from private.product_list pl where pl.slug = p->>'similar_to';
    if v_base.id is null then return; end if;
  end if;

  return query
  select pl.id,
    case
      -- Sökning: fler ord som träffar i namnet först, sedan katalogens ordning.
      when v_q then
        (cardinality(v_words) - (select count(*) from unnest(v_regexes) rx where lower(pl.name) ~ rx)) * 1000000 + pl.catalog_rank
      -- Liknande: stil (2) och typ (1), sedan katalogens ordning.
      when v_similar then
        (3 - ((case when coalesce(pl.style, '') = coalesce(v_base.style, '') then 2 else 0 end)
             + (case when v_base.type_key is not null and pl.type_key = v_base.type_key then 1 else 0 end))) * 1000000 + pl.catalog_rank
      else pl.catalog_rank
    end
  from private.product_list pl
  where (v_cat is null or pl.category_path @> array[v_cat])
    and (not v_used or pl.has_used)
    and (not v_area or (
      (cardinality(v_area_cats) = 0 or pl.category_path && v_area_cats)
      and (cardinality(v_area_styles) = 0 or pl.style = any (v_area_styles))
    ))
    and (v_brand is null or pl.brand = v_brand)
    and (v_seller is null or exists (select 1 from private.list_offers o where o.product_id = pl.id and o.seller_slug = v_seller))
    and (not v_coll or (
      case when v_mode = 'handpicked' then pl.id = any (v_coll_ids)
      else (v_rule_brand is null or pl.brand = v_rule_brand) and (v_rule_style is null or pl.style = v_rule_style) end
    ))
    and (not v_q or not exists (select 1 from unnest(v_regexes) rx where pl.search_text !~ rx))
    and (not v_similar or (
      pl.id <> v_base.id and pl.category_key = v_base.category_key
      and ((coalesce(pl.style, '') = coalesce(v_base.style, '')) or (v_base.type_key is not null and pl.type_key = v_base.type_key))
    ))
    and (v_exclude is null or pl.slug <> v_exclude);
end;
$$;

-- ---------------------------------------------------------------------------
-- En rad per produkt i urvalet: ja/nej per filter och erbjudandenas priser.
--
-- d_*      produktnivåns filter, var för sig (för fasetternas antal)
-- off_ok   minst ett erbjudande klarar villkoren och ligger inom prisintervallet
-- ok_new / ok_used   samma, med skicket satt till ny / begagnat
-- price_*  kortets pris (cardPriceFor)
-- e_*      från ett tomt filter (snabbvalen): något erbjudande, begagnat,
--          nedsatt, i lager
-- sellers / ok_sellers / grades / has_new / has_used   bara för fasetterna
-- ---------------------------------------------------------------------------

create function private.lp_eval(p jsonb, facets boolean default false)
returns table (
  id uuid,
  ord bigint,
  d_index boolean,
  d_index3 boolean,
  d_index4 boolean,
  d_types boolean,
  d_cats boolean,
  d_sizes boolean,
  d_colors boolean,
  d_genders boolean,
  d_mat boolean,
  d_brands boolean,
  d_styles boolean,
  off_ok boolean,
  ok_new boolean,
  ok_used boolean,
  price_minor integer,
  price_used boolean,
  original_minor integer,
  e_any boolean,
  e_used boolean,
  e_sale boolean,
  e_stock boolean,
  sellers text[],
  ok_sellers text[],
  grades text[],
  has_new boolean,
  has_used boolean
)
language plpgsql
stable
set search_path = ''
as $$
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
$$;

-- ---------------------------------------------------------------------------
-- list_products: en sida kortrader + total
-- ---------------------------------------------------------------------------

create function public.list_products(params jsonb)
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
        'imageUrl', coalesce(pl.image_url, ''),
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

-- ---------------------------------------------------------------------------
-- product_facets: allt Filter-sheeten och filterraden räknar, i ett svep
-- ---------------------------------------------------------------------------

create function public.product_facets(params jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with e as materialized (
    select e.*, pl.sizes, pl.colors, pl.gender, pl.material_groups, pl.brand, pl.style,
      pl.type_key, pl.category_key, pl.base_price, pl.sustainability_score
    from private.lp_eval(params, true) e join private.product_list pl on pl.id = e.id
  ),
  -- Produktnivåns filter utom ett (fasetten som räknas).
  f as (
    select e.*,
      e.d_index and e.d_types and e.d_cats as core,
      e.d_sizes and e.d_colors and e.d_genders and e.d_mat and e.d_brands and e.d_styles as lists
    from e
  ),
  facet_rows as (
    select 'sizes' as facet, v, f.core and f.d_colors and f.d_genders and f.d_mat and f.d_brands and f.d_styles and f.off_ok as ok
    from f, unnest(f.sizes) v
    union all
    select 'colors', v, f.core and f.d_sizes and f.d_genders and f.d_mat and f.d_brands and f.d_styles and f.off_ok
    from f, unnest(f.colors) v
    union all
    select 'genders', f.gender, f.core and f.d_sizes and f.d_colors and f.d_mat and f.d_brands and f.d_styles and f.off_ok
    from f where f.gender is not null
    union all
    select 'materials', v, f.core and f.d_sizes and f.d_colors and f.d_genders and f.d_brands and f.d_styles and f.off_ok
    from f, unnest(f.material_groups) v
    union all
    select 'brands', f.brand, f.core and f.d_sizes and f.d_colors and f.d_genders and f.d_mat and f.d_styles and f.off_ok
    from f
    union all
    select 'styles', f.style, f.core and f.d_sizes and f.d_colors and f.d_genders and f.d_mat and f.d_brands and f.off_ok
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
        select facet, jsonb_agg(jsonb_build_object('value', v, 'total', total, 'count', n)) as vals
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
      'baseTotal', count(*) filter (where e_any),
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
$$;

-- ---------------------------------------------------------------------------
-- Sökförslagen: de kandidater som ger träffar
-- ---------------------------------------------------------------------------

create function public.search_suggestions(terms text[])
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(t order by ordinality), '{}')
  from unnest(terms) with ordinality t
  where exists (select 1 from private.lp_select(jsonb_build_object('q', t)) limit 1);
$$;

revoke all on function private.lp_select(jsonb), private.lp_eval(jsonb, boolean) from public, anon, authenticated;
revoke all on function public.list_products(jsonb), public.product_facets(jsonb), public.search_suggestions(text[]) from public;
grant execute on function public.list_products(jsonb), public.product_facets(jsonb), public.search_suggestions(text[])
to anon, authenticated, service_role;
