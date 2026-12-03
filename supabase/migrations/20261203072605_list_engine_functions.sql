-- Brief 95: listmotorns funktioner. Samma regler som appen hade i
-- lib/productFilters.ts (filter, sortering, fasetter, snabbval) och
-- lib/search.ts (sökning). Security definer: läser bara de förberäknade
-- tabellerna i private, som bara innehåller synliga produkter och erbjudanden.
--
-- Parametrar (params jsonb):
--   urval:  category (slug, alla nivåer under), used (Begagnat), area (slug),
--           brand (namn), seller (organisationens slug; bara dess erbjudanden
--           räknas), collection (slug), q (sökord), similar_to (slug),
--           exclude_product (slug)
--   state:  ProductFilterState (condition, grades, priceMin, priceMax i kronor,
--           inStock, onSale, sizes, colors, materials, brands, retailers,
--           styles, genders, types, categories, minIndex)
--   sort:   recommended | relevance | priceAsc | priceDesc | newest
--   limit, offset

-- ---------------------------------------------------------------------------
-- Sökningen (som lib/search.ts)
-- ---------------------------------------------------------------------------

-- Ordets varianter: ordet, enkla grundformer (böjningsändelser bort, minst tre
-- tecken kvar) och synonymerna till dem.
create function private.search_variants(word text)
returns text[]
language sql
stable
set search_path = ''
as $$
  with forms as (
    select word as v
    union
    select left(word, length(word) - length(s))
    from unnest(array['arna', 'erna', 'orna', 'ar', 'er', 'or', 'na', 'a', 's']) s
    where word like '%' || s and length(word) - length(s) >= 3
  )
  select array(
    select v from forms
    union
    select alt from public.search_synonyms where search_synonyms.word in (select v from forms)
  );
$$;

-- Sökorden: gemener, delade på allt utom a–z, 0–9 och åäöéü, utan stoppord.
create function private.search_words(q text)
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(w), '{}') from regexp_split_to_table(lower(coalesce(q, '')), '[^a-z0-9åäöéü]+') w
  where w <> '' and not exists (select 1 from public.search_stopwords s where s.word = w);
$$;

-- Regex som matchar någon av varianterna (för trigram-indexet).
create function private.variants_regex(variants text[])
returns text
language sql
immutable
set search_path = ''
as $$
  select '(' || string_agg(regexp_replace(v, '([.\\+*?\[^\]$(){}=!<>|:\-#])', '\\\1', 'g'), '|') || ')'
  from unnest(variants) v;
$$;

-- ---------------------------------------------------------------------------
-- Hjälpare för parametrarna
-- ---------------------------------------------------------------------------

create function private.jtext(j jsonb, key text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array(select jsonb_array_elements_text(j -> key)), '{}');
$$;

-- Om tillståndet har ett filter som rör erbjudandet (hasOfferFilter).
create function private.has_offer_filter(st jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(st->>'condition', 'all') <> 'all'
    or jsonb_array_length(coalesce(st->'grades', '[]')) > 0
    or jsonb_array_length(coalesce(st->'retailers', '[]')) > 0
    or coalesce((st->>'inStock')::boolean, false)
    or coalesce((st->>'onSale')::boolean, false)
    or st ? 'priceMin' or st ? 'priceMax';
$$;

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
  v_words text[] := private.search_words(p->>'q');
  v_regexes text[];
  v_base private.product_list%rowtype;
  v_cat uuid;
  v_area_cats uuid[];
  v_area_styles text[];
  v_coll public.collections%rowtype;
  v_rule_brand text;
  v_rule_style text;
begin
  if p ? 'q' then
    if cardinality(v_words) = 0 then
      return; -- inga sökord: inga träffar (som searchProducts)
    end if;
    select array_agg(private.variants_regex(private.search_variants(w))) into v_regexes from unnest(v_words) w;
  end if;
  if p ? 'category' then
    select c.id into v_cat from public.categories c where c.slug = p->>'category';
    if v_cat is null then return; end if;
  end if;
  if p ? 'area' then
    select coalesce(array_agg(ac.category_id), '{}') into v_area_cats
    from public.areas a join public.area_categories ac on ac.area_id = a.id where a.slug = p->>'area';
    select coalesce(array_agg(s.name), '{}') into v_area_styles
    from public.areas a join public.area_styles ast on ast.area_id = a.id join public.styles s on s.id = ast.style_id
    where a.slug = p->>'area';
    if not exists (select 1 from public.areas a where a.slug = p->>'area') then return; end if;
  end if;
  if p ? 'collection' then
    select * into v_coll from public.collections c
    where c.slug = p->>'collection' and c.visibility = 'public' and c.owner_user_id is null;
    if v_coll.id is null then return; end if;
    select b.name into v_rule_brand from public.brands b where b.id = v_coll.rule_brand_id;
    select s.name into v_rule_style from public.styles s where s.id = v_coll.rule_style_id;
  end if;
  if p ? 'similar_to' then
    select * into v_base from private.product_list pl where pl.slug = p->>'similar_to';
    if v_base.id is null then return; end if;
  end if;

  return query
  select pl.id,
    case
      -- Sökning: fler ord som träffar i namnet först, sedan katalogens ordning.
      when p ? 'q' then
        (cardinality(v_words) - (select count(*) from unnest(v_regexes) rx where lower(pl.name) ~ rx)) * 1000000 + pl.catalog_rank
      -- Liknande: stil (2) och typ (1), sedan katalogens ordning.
      when p ? 'similar_to' then
        (3 - ((case when coalesce(pl.style, '') = coalesce(v_base.style, '') then 2 else 0 end)
             + (case when v_base.type_key is not null and pl.type_key = v_base.type_key then 1 else 0 end))) * 1000000 + pl.catalog_rank
      else pl.catalog_rank
    end
  from private.product_list pl
  where (not p ? 'category' or pl.category_path @> array[v_cat])
    and (not coalesce((p->>'used')::boolean, false) or pl.has_used)
    and (not p ? 'area' or (
      (cardinality(v_area_cats) = 0 or pl.category_path && v_area_cats)
      and (cardinality(v_area_styles) = 0 or pl.style = any (v_area_styles))
    ))
    and (not p ? 'brand' or pl.brand = p->>'brand')
    and (not p ? 'seller' or exists (select 1 from private.list_offers o where o.product_id = pl.id and o.seller_slug = p->>'seller'))
    and (not p ? 'collection' or (
      case v_coll.selection_mode
        when 'handpicked' then exists (select 1 from public.collection_items ci where ci.collection_id = v_coll.id and ci.product_id = pl.id)
        else (v_rule_brand is null or pl.brand = v_rule_brand) and (v_rule_style is null or pl.style = v_rule_style)
      end
    ))
    and (not p ? 'q' or not exists (select 1 from unnest(v_regexes) rx where pl.search_text !~ rx))
    and (not p ? 'similar_to' or (
      pl.id <> v_base.id and pl.category_key = v_base.category_key
      and ((coalesce(pl.style, '') = coalesce(v_base.style, '')) or (v_base.type_key is not null and pl.type_key = v_base.type_key))
    ))
    and (not p ? 'exclude_product' or pl.slug <> p->>'exclude_product');
end;
$$;

-- ---------------------------------------------------------------------------
-- Filtren: urvalet + tillståndet. skip = en listfasett som inte filtreras
-- (för fasetternas antal). Pris: kortets pris (cardPriceFor).
-- ---------------------------------------------------------------------------

create function private.lp_filtered(p jsonb, st jsonb, skip text default null)
returns table (id uuid, ord bigint, price_minor integer, price_used boolean, original_minor integer)
language sql
stable
set search_path = ''
as $$
  with sel as (select * from private.lp_select(p)),
  base as (
    select pl.*, sel.ord from private.product_list pl join sel on sel.id = pl.id
    where (not st ? 'minIndex' or coalesce(pl.sustainability_score, 0) >= (st->>'minIndex')::numeric)
      and (jsonb_array_length(coalesce(st->'types', '[]')) = 0 or pl.type_key = any (private.jtext(st, 'types')))
      and (jsonb_array_length(coalesce(st->'categories', '[]')) = 0 or pl.category_key = any (private.jtext(st, 'categories')))
      and (skip = 'sizes' or jsonb_array_length(coalesce(st->'sizes', '[]')) = 0 or pl.sizes && private.jtext(st, 'sizes'))
      and (skip = 'colors' or jsonb_array_length(coalesce(st->'colors', '[]')) = 0 or pl.colors && private.jtext(st, 'colors'))
      and (skip = 'genders' or jsonb_array_length(coalesce(st->'genders', '[]')) = 0 or pl.gender = any (private.jtext(st, 'genders')))
      and (skip = 'materials' or jsonb_array_length(coalesce(st->'materials', '[]')) = 0 or pl.material_groups && private.jtext(st, 'materials'))
      and (skip = 'brands' or jsonb_array_length(coalesce(st->'brands', '[]')) = 0 or pl.brand = any (private.jtext(st, 'brands')))
      and (skip = 'styles' or jsonb_array_length(coalesce(st->'styles', '[]')) = 0 or pl.style = any (private.jtext(st, 'styles')))
  ),
  -- Erbjudandena som klarar villkoren på erbjudandenivå (matchingOffers).
  matching as (
    select o.product_id, o.price_minor, o.condition_type, o.original_price_minor
    from private.list_offers o
    join base b on b.id = o.product_id
    where coalesce(o.condition_grade::text, '') <> 'F'
      and (not p ? 'seller' or o.seller_slug = p->>'seller')
      and (coalesce(st->>'condition', 'all') = 'all' or o.condition_type::text = st->>'condition')
      and (jsonb_array_length(coalesce(st->'grades', '[]')) = 0 or o.condition_type = 'new' or o.condition_grade::text = any (private.jtext(st, 'grades')))
      and (skip = 'retailers' or jsonb_array_length(coalesce(st->'retailers', '[]')) = 0 or o.seller_slug = any (private.jtext(st, 'retailers')))
      and (not coalesce((st->>'inStock')::boolean, false) or o.stock_rank < 2)
      and (not coalesce((st->>'onSale')::boolean, false) or o.original_price_minor is not null)
  ),
  best as (
    select distinct on (m.product_id) m.product_id, m.price_minor, m.condition_type, m.original_price_minor
    from matching m order by m.product_id, m.price_minor
  )
  select b.id, b.ord,
    case when private.has_offer_filter(st) then bo.price_minor else b.base_price end,
    case when private.has_offer_filter(st) then bo.condition_type = 'used' else false end,
    case when private.has_offer_filter(st) then bo.original_price_minor end
  from base b
  join best bo on bo.product_id = b.id
  where (not st ? 'priceMin' or bo.price_minor >= (st->>'priceMin')::numeric * 100)
    and (not st ? 'priceMax' or bo.price_minor <= (st->>'priceMax')::numeric * 100);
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
  with f as (select * from private.lp_filtered(params, coalesce(params->'state', '{}'))),
  rows as (
    select pl.slug, pl.name, pl.brand, pl.image_url, pl.aspect_ratio, pl.is_featured,
      pl.sustainability_score, pl.rating, pl.review_count,
      pl.has_used and not pl.has_new as is_used,
      (not pl.initial_load and pl.first_seen_at > now() - interval '30 days') as is_new,
      f.price_minor, f.price_used, f.original_minor, f.ord
    from f join private.product_list pl on pl.id = f.id
  ),
  ordered as (
    select r.*, row_number() over (
      order by
        case when params->>'sort' = 'priceAsc' then r.price_minor end asc,
        case when params->>'sort' = 'priceDesc' then r.price_minor end desc,
        case when params->>'sort' = 'newest' then r.is_new end desc,
        r.ord
    ) as n
    from rows r
  )
  select jsonb_build_object(
    'total', (select count(*) from ordered),
    'items', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', o.slug,
        'name', o.name,
        'brand', o.brand,
        'imageUrl', coalesce(o.image_url, ''),
        'aspectRatio', o.aspect_ratio,
        'featured', case when o.is_featured then true end,
        'sustainabilityScore', o.sustainability_score,
        'rating', o.rating,
        'reviewCount', o.review_count,
        'isUsed', case when o.is_used then true end,
        'isNew', case when o.is_new then true end,
        'price', o.price_minor / 100.0,
        'priceIsUsed', case when o.price_used then true end,
        'originalPrice', o.original_minor / 100.0
      )) order by o.n)
      from ordered o
      where o.n > coalesce((params->>'offset')::integer, 0)
        and o.n <= coalesce((params->>'offset')::integer, 0) + least(coalesce((params->>'limit')::integer, 24), 100)
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- product_facets: allt Filter-sheeten och filterraden räknar
-- ---------------------------------------------------------------------------

create function private.lp_count(p jsonb, st jsonb)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer from private.lp_filtered(p, st);
$$;

create function public.product_facets(params jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  st jsonb := coalesce(params->'state', '{}');
  empty jsonb := '{}';
  v_lists jsonb := '{}';
  facet text;
  v_values jsonb;
begin
  -- Listfasetterna: värden i listans bas (antal utan filter, för sorteringen)
  -- och antal med övriga val (fasetten satt till just värdet).
  foreach facet in array array['sizes', 'colors', 'genders', 'materials', 'brands', 'retailers', 'styles'] loop
    with base as (
      select pl.* from private.lp_select(params) s join private.product_list pl on pl.id = s.id
    ),
    base_values as (
      select v, count(*)::integer as total from (
        select unnest(case facet
          when 'sizes' then b.sizes
          when 'colors' then b.colors
          when 'genders' then array_remove(array[b.gender], null)
          when 'materials' then b.material_groups
          when 'brands' then array[b.brand]
          when 'styles' then array_remove(array[b.style], null)
          when 'retailers' then array(select distinct o.seller_slug from private.list_offers o where o.product_id = b.id
                                      and (not params ? 'seller' or o.seller_slug = params->>'seller'))
        end) as v
        from base b
      ) x where v is not null and v <> '' group by v
    ),
    filtered as (
      select pl.*, f.id as fid from private.lp_filtered(params, st, facet) f join private.product_list pl on pl.id = f.id
    ),
    counts as (
      select v, count(*)::integer as n from (
        select unnest(case facet
          when 'sizes' then f.sizes
          when 'colors' then f.colors
          when 'genders' then array_remove(array[f.gender], null)
          when 'materials' then f.material_groups
          when 'brands' then array[f.brand]
          when 'styles' then array_remove(array[f.style], null)
          when 'retailers' then array(
            -- Butiken räknas när den har ett erbjudande som klarar övriga villkor
            -- och vars lägsta pris ligger inom prisintervallet.
            select o.seller_slug from private.list_offers o
            where o.product_id = f.id
              and coalesce(o.condition_grade::text, '') <> 'F'
              and (not params ? 'seller' or o.seller_slug = params->>'seller')
              and (coalesce(st->>'condition', 'all') = 'all' or o.condition_type::text = st->>'condition')
              and (jsonb_array_length(coalesce(st->'grades', '[]')) = 0 or o.condition_type = 'new' or o.condition_grade::text = any (private.jtext(st, 'grades')))
              and (not coalesce((st->>'inStock')::boolean, false) or o.stock_rank < 2)
              and (not coalesce((st->>'onSale')::boolean, false) or o.original_price_minor is not null)
            group by o.seller_slug
            having (not st ? 'priceMin' or min(o.price_minor) >= (st->>'priceMin')::numeric * 100)
               and (not st ? 'priceMax' or min(o.price_minor) <= (st->>'priceMax')::numeric * 100))
        end) as v
        from filtered f
      ) x where v is not null and v <> '' group by v
    )
    select coalesce(jsonb_agg(jsonb_build_object('value', bv.v, 'total', bv.total, 'count', coalesce(c.n, 0))), '[]')
    into v_values
    from base_values bv left join counts c on c.v = bv.v;
    v_lists := v_lists || jsonb_build_object(facet, v_values);
  end loop;

  return (
    with base as (
      select pl.* from private.lp_select(params) s join private.product_list pl on pl.id = s.id
    ),
    own as (
      select o.* from private.list_offers o join base b on b.id = o.product_id
      where (not params ? 'seller' or o.seller_slug = params->>'seller')
    ),
    brand_counts as (
      select b.brand, count(*)::integer as n from base b group by b.brand
    )
    select jsonb_build_object(
      'total', private.lp_count(params, st),
      'counts', jsonb_build_object(
        'conditionNew', private.lp_count(params, st || '{"condition": "new"}'),
        'conditionUsed', private.lp_count(params, st || '{"condition": "used"}'),
        'index3', private.lp_count(params, st || '{"minIndex": 3}'),
        'index4', private.lp_count(params, st || '{"minIndex": 4}')
      ),
      'lists', v_lists,
      'available', jsonb_build_object(
        'condition', exists (select 1 from own where condition_type = 'new') and exists (select 1 from own where condition_type = 'used'),
        'grades', (select count(distinct condition_grade) from own where condition_grade::text in ('A', 'B', 'C', 'D', 'E')) >= 2,
        'price', (select count(distinct base_price) from base) >= 2,
        'sustainability', (select count(distinct case when sustainability_score is null then 0 when sustainability_score >= 4 then 4 when sustainability_score >= 3 then 3 else 1 end) from base) >= 2,
        'fashion', (select count(*) filter (where category_key = 'kläder') * 2 >= count(*) from base),
        'priceMin', coalesce((select floor(min(base_price) / 100.0 / 100) * 100 from base), 0),
        'priceMax', coalesce((select ceil(max(base_price) / 100.0 / 100) * 100 from base), 0)
      ),
      'picks', jsonb_build_object(
        'baseTotal', private.lp_count(params, empty),
        'genders', (select coalesce(jsonb_object_agg(g, private.lp_count(params, jsonb_build_object('genders', jsonb_build_array(g)))), '{}')
                    from unnest(array['dam', 'herr', 'unisex']) g),
        'types', (select coalesce(jsonb_object_agg(t, private.lp_count(params, jsonb_build_object('types', jsonb_build_array(t)))), '{}')
                  from unnest(array['stol', 'soffa', 'bord', 'förvaring', 'belysning', 'matta', 'textil', 'dekor', 'teknik']) t),
        'categories', (select coalesce(jsonb_object_agg(c, private.lp_count(params, jsonb_build_object('categories', jsonb_build_array(c)))), '{}')
                       from unnest(array['kläder', 'möbler', 'elektronik']) c),
        'used', private.lp_count(params, '{"condition": "used"}'),
        'onSale', private.lp_count(params, '{"onSale": true}'),
        'inStock', private.lp_count(params, '{"inStock": true}'),
        'brands', (select coalesce(jsonb_agg(jsonb_build_object('brand', x.brand, 'count', private.lp_count(params, jsonb_build_object('brands', jsonb_build_array(x.brand)))) order by x.n desc, x.brand collate "sv-SE-x-icu"), '[]')
                   from (select * from brand_counts order by n desc, brand collate "sv-SE-x-icu" limit 4) x)
      )
    )
  );
end;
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

-- Privata hjälpare: bara funktionerna ovan (security definer) använder dem.
revoke all on function private.search_variants(text), private.search_words(text), private.variants_regex(text[]),
  private.jtext(jsonb, text), private.has_offer_filter(jsonb), private.lp_select(jsonb),
  private.lp_filtered(jsonb, jsonb, text), private.lp_count(jsonb, jsonb), private.material_groups(text)
from public, anon, authenticated;
revoke all on function public.list_products(jsonb), public.product_facets(jsonb), public.search_suggestions(text[]) from public;
grant execute on function public.list_products(jsonb), public.product_facets(jsonb), public.search_suggestions(text[])
to anon, authenticated, service_role;
