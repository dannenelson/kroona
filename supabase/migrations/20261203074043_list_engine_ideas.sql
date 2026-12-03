-- Brief 95: listmotorn kan också ta idékortens urval (data/ideas.ts:
-- rotkategori, typer, stilar och bara nyheter), och snabbvalen jämförs med
-- hela listans antal (som quickPicks: products.length).

create or replace function private.lp_select(p jsonb)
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
  v_root text := p->>'root';
  v_types text[] := private.jtext(p, 'types');
  v_styles text[] := private.jtext(p, 'styles');
  v_new_only boolean := coalesce((p->>'new_only')::boolean, false);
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
    and (v_exclude is null or pl.slug <> v_exclude)
    -- Idékortens urval (getProductsForFilter): rotkategori, typer, stilar, nyheter.
    and (v_root is null or pl.category_key = v_root)
    and (cardinality(v_types) = 0 or pl.type_key = any (v_types))
    and (cardinality(v_styles) = 0 or pl.style = any (v_styles))
    and (not v_new_only or (not pl.initial_load and pl.first_seen_at > now() - interval '30 days'));
end;
$$;

create or replace function public.product_facets(params jsonb)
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
$$;

revoke all on function private.lp_select(jsonb) from public, anon, authenticated;
