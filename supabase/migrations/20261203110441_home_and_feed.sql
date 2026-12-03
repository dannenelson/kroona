-- Brief 96: Hem, Följer och samlingskorten utan hela katalogen. Bygger på
-- listmotorn från brief 95 och läser bara private.product_list och
-- private.lp_select (synliga produkter). Samma regler som appen hade:
-- getCollectionProducts, getProductsForArea, buildMixFromSignal (MixRow),
-- Veckans mix och buildFollowFeed (lib/followFeed.ts).

-- ---------------------------------------------------------------------------
-- Kortraden (samma fält som list_products, priset utan filter)
-- ---------------------------------------------------------------------------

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
    'imageUrl', coalesce(pl.image_url, ''),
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

-- ---------------------------------------------------------------------------
-- Samlingar och områden: antal och omslag
-- ---------------------------------------------------------------------------

-- Per publik samling (alla, eller de angivna): antal synliga produkter, de
-- fyra första bilderna i katalogordning och antal nyheter (CollectionRow).
create function public.collection_summaries(slugs text[] default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.slug, 'count', s.n, 'newCount', s.new_n, 'images', to_jsonb(s.images))
                            order by c.position), '[]'::jsonb)
  from public.collections c
  cross join lateral (
    select count(*)::int as n,
      (count(*) filter (where not pl.initial_load and pl.first_seen_at > now() - interval '30 days'))::int as new_n,
      coalesce((array_agg(coalesce(pl.image_url, '') order by x.ord))[1:4], '{}') as images
    from private.lp_select(jsonb_build_object('collection', c.slug)) x
    join private.product_list pl on pl.id = x.id
  ) s
  where c.visibility = 'public' and (slugs is null or c.slug = any (slugs));
$$;

-- Per område: antal och de fyra första bilderna (AreaGrid, AreasRow, Sparat).
create function public.area_summaries()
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
      coalesce((array_agg(coalesce(pl.image_url, '') order by x.ord))[1:4], '{}') as images
    from private.lp_select(jsonb_build_object('area', a.slug)) x
    join private.product_list pl on pl.id = x.id
  ) s;
$$;

-- ---------------------------------------------------------------------------
-- Signaler (varumärke eller stil): mixarna och "Kanske intressant för dig"
-- ---------------------------------------------------------------------------

-- Per signal {type: 'brand'|'style', value}: antal och de `items` första
-- korten i katalogordning, i signalernas ordning.
create function public.signal_summaries(signals jsonb, items integer default 4)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'type', sig->>'type', 'value', sig->>'value', 'count', c.n, 'items', s.cards) order by i), '[]'::jsonb)
  from jsonb_array_elements(coalesce(signals, '[]')) with ordinality as t(sig, i)
  cross join lateral (
    select count(*)::int as n from private.product_list pl
    where case sig->>'type' when 'brand' then pl.brand = sig->>'value' else pl.style = sig->>'value' end
  ) c
  cross join lateral (
    select coalesce(jsonb_agg(private.card_item(x.pl) order by x.rank), '[]'::jsonb) as cards
    from (
      select pl, pl.catalog_rank as rank from private.product_list pl
      where case sig->>'type' when 'brand' then pl.brand = sig->>'value' else pl.style = sig->>'value' end
      order by pl.catalog_rank
      limit least(greatest(items, 0), 24)
    ) x
  ) s;
$$;

-- Varumärken och stilar med flest produkter, utom de givna (Veckans mix):
-- minst `min_count` produkter, flest först; vid lika varumärken före stilar
-- och sedan efter första förekomst i katalogordningen (som den stabila
-- sorteringen i MixRow).
create function public.top_signals(exclude jsonb default '[]', lim integer default 4, min_count integer default 3)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with sig as (
    select 'brand' as type, pl.brand as value, count(*) as n, min(pl.catalog_rank) as first,
      (array_agg(coalesce(pl.image_url, '') order by pl.catalog_rank))[1:4] as images
    from private.product_list pl group by pl.brand
    union all
    select 'style', pl.style, count(*), min(pl.catalog_rank),
      (array_agg(coalesce(pl.image_url, '') order by pl.catalog_rank))[1:4]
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

-- ---------------------------------------------------------------------------
-- Följer-flödet (buildFollowFeed)
-- ---------------------------------------------------------------------------

-- Produkterna bakom en följd nyckel, i katalogordning. Som getFollowedProducts:
-- först område, sedan samling (även varumärkens filtersamlingar), sist
-- återförsäljare (varumärke: dess produkter; butik: dess erbjudanden).
-- Samlingar räknas bara när ägaren (om någon) har en publik profil.
create function private.feed_source(key text)
returns table (id uuid, ord bigint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_org public.organizations%rowtype;
  v_brand text;
begin
  if exists (select 1 from public.areas a where a.slug = key) then
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('area', key)) s;
    return;
  end if;
  if exists (
    select 1 from public.collections c
    left join public.profiles p on p.id = c.owner_user_id
    where c.slug = key and c.visibility = 'public'
      and (c.owner_user_id is null or (p.is_public and p.slug is not null))
  ) then
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('collection', key)) s;
    return;
  end if;
  select * into v_org from public.organizations o where o.slug = key and o.status = 'active';
  if v_org.id is null then return; end if;
  if v_org.profile_type = 'brand' then
    select b.name into v_brand from public.brands b where b.owner_organization_id = v_org.id order by b.name limit 1;
    if v_brand is null then return; end if;
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('brand', v_brand)) s;
  else
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('seller', key)) s;
  end if;
end;
$$;

-- Multiplikation modulo 2^32 (JavaScripts Math.imul på osignerade 32-bitarstal),
-- i halvor så att bigint inte svämmar över.
create function private.imul32(x bigint, y bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select (((x & 65535) * y) + (((((x >> 16) * y) & 65535)) << 16)) & 4294967295;
$$;

-- Fisher–Yates bakifrån med mulberry32, exakt som lib/followFeed.ts. `state`
-- är generatorns tillstånd (a) och returneras uppdaterat, så att flera
-- blandningar delar samma följd av slumptal.
create function private.feed_shuffle(list uuid[], inout state bigint, out shuffled uuid[])
language plpgsql
immutable
set search_path = ''
as $$
declare
  i integer;
  j integer;
  t bigint;
  tmp uuid;
begin
  shuffled := list;
  if list is null then
    shuffled := '{}';
    return;
  end if;
  for i in reverse cardinality(list) - 1 .. 1 loop
    state := (state + 1831565813) & 4294967295; -- 0x6d2b79f5
    t := state;
    t := private.imul32(t # (t >> 15), t | 1);
    t := t # ((t + private.imul32(t # (t >> 7), t | 61)) & 4294967295);
    j := floor(((t # (t >> 14)) & 4294967295)::double precision / 4294967296 * (i + 1))::integer;
    -- Arrayerna är 1-indexerade: plats i ↔ i + 1.
    tmp := shuffled[i + 1];
    shuffled[i + 1] := shuffled[j + 1];
    shuffled[j + 1] := tmp;
  end loop;
end;
$$;

-- Ett slumptal (mulberry32) och nytt tillstånd.
create function private.feed_rand(inout state bigint, out value double precision)
language plpgsql
immutable
set search_path = ''
as $$
declare
  t bigint;
begin
  state := (state + 1831565813) & 4294967295;
  t := state;
  t := private.imul32(t # (t >> 15), t | 1);
  t := t # ((t + private.imul32(t # (t >> 7), t | 61)) & 4294967295);
  value := ((t # (t >> 14)) & 4294967295)::double precision / 4294967296;
end;
$$;

-- Följer-flödet sidvis.
-- params: keys (följda nycklar i följ-ordning), people (följda personers
-- slugs), seed (frö, heltal), filter ({kind: all|category|used|area,
-- category?, area?}), offset, limit (24).
-- Följt och inspiration blandas var för sig med fröet och turas sedan om
-- (slumpad start); en produkt förekommer högst en gång. Ingen gräns: hela
-- flödet kan hämtas sida för sida (brief 96).
create function public.follow_feed(params jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_keys text[] := coalesce(array(select jsonb_array_elements_text(params->'keys')), '{}');
  v_people text[] := coalesce(array(select jsonb_array_elements_text(params->'people')), '{}');
  v_state bigint := coalesce((params->>'seed')::bigint, 0) & 4294967295;
  v_filter jsonb := coalesce(params->'filter', '{"kind": "all"}');
  v_offset integer := greatest(coalesce((params->>'offset')::integer, 0), 0);
  v_limit integer := least(greatest(coalesce((params->>'limit')::integer, 24), 0), 100);
  v_followed uuid[];
  v_inspiration uuid[];
  v_a uuid[];
  v_b uuid[];
  v_feed uuid[] := '{}';
  v_take_a boolean;
  v_r double precision;
  ia integer := 1;
  ib integer := 1;
  v_area_ids uuid[];
begin
  -- (a) Det följda, i ordning efter första förekomst: nyckel för nyckel, sedan
  -- personerna (deras samlingar i samlingarnas ordning); katalogordning inom källan.
  with src as (
    select k.i as src, 0::bigint as sub, s.id, s.ord
    from unnest(v_keys) with ordinality as k(key, i)
    cross join lateral private.feed_source(k.key) s
    union all
    select cardinality(v_keys) + p.i, c.position, s.id, s.ord
    from unnest(v_people) with ordinality as p(person, i)
    join public.profiles pr on pr.slug = p.person and pr.is_public
    join public.collections c on c.owner_user_id = pr.id and c.visibility = 'public'
    cross join lateral private.lp_select(jsonb_build_object('collection', c.slug)) s
  ),
  firsts as (
    select distinct on (src.id) src.id, src.src, src.sub, src.ord from src order by src.id, src.src, src.sub, src.ord
  )
  select coalesce(array_agg(f.id order by f.src, f.sub, f.ord), '{}') into v_followed from firsts f;

  -- (b) Inspiration: inte följt, men samma rotkategori, stil eller typ som något
  -- följt (en följd produkt utan stil tar med alla utan stil), i katalogordning.
  with fol as (
    select pl.category_key, coalesce(pl.style, '') as style, pl.type_key
    from private.product_list pl where pl.id = any (v_followed)
  )
  select coalesce(array_agg(pl.id order by pl.catalog_rank), '{}') into v_inspiration
  from private.product_list pl
  where not (pl.id = any (v_followed))
    and (pl.category_key in (select category_key from fol)
      or coalesce(pl.style, '') in (select style from fol)
      or (pl.type_key is not null and pl.type_key in (select type_key from fol where type_key is not null)));

  -- Blanda (samma slumptalsföljd som i appen) och tura om.
  select s.state, s.shuffled into v_state, v_a from private.feed_shuffle(v_followed, v_state) s;
  select s.state, s.shuffled into v_state, v_b from private.feed_shuffle(v_inspiration, v_state) s;
  select r.state, r.value into v_state, v_r from private.feed_rand(v_state) r;
  v_take_a := v_r < 0.5;
  while ia <= cardinality(v_a) or ib <= cardinality(v_b) loop
    if (v_take_a and ia <= cardinality(v_a)) or ib > cardinality(v_b) then
      v_feed := v_feed || v_a[ia];
      ia := ia + 1;
    else
      v_feed := v_feed || v_b[ib];
      ib := ib + 1;
    end if;
    v_take_a := not v_take_a;
  end loop;

  -- Pillen (Alla, Mode, Hem & inredning, Begagnat eller ett område).
  if v_filter->>'kind' = 'area' then
    select coalesce(array_agg(s.id), '{}') into v_area_ids
    from private.lp_select(jsonb_build_object('area', v_filter->>'area')) s;
  end if;

  return (
    with feed as (
      select f.id, f.n from unnest(v_feed) with ordinality as f(id, n)
      join private.product_list pl on pl.id = f.id
      where case v_filter->>'kind'
        when 'category' then pl.category_key = v_filter->>'category'
        when 'used' then pl.has_used
        when 'area' then pl.id = any (v_area_ids)
        else true
      end
    ),
    numbered as (
      select feed.id, row_number() over (order by feed.n) as k from feed
    )
    select jsonb_build_object(
      'total', (select count(*) from numbered),
      'items', coalesce((
        select jsonb_agg(private.card_item(pl) order by nb.k)
        from numbered nb join private.product_list pl on pl.id = nb.id
        where nb.k > v_offset and nb.k <= v_offset + v_limit
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke all on function private.card_item(private.product_list), private.feed_source(text), private.imul32(bigint, bigint),
  private.feed_shuffle(uuid[], bigint), private.feed_rand(bigint)
from public, anon, authenticated;
revoke all on function public.collection_summaries(text[]), public.area_summaries(), public.signal_summaries(jsonb, integer),
  public.top_signals(jsonb, integer, integer), public.follow_feed(jsonb)
from public;
grant execute on function public.collection_summaries(text[]), public.area_summaries(), public.signal_summaries(jsonb, integer),
  public.top_signals(jsonb, integer, integer), public.follow_feed(jsonb)
to anon, authenticated, service_role;
