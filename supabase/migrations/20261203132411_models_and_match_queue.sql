-- Brief 99: modeller (färger) och matchningskön.
--
-- Modell: produkter som är samma modell i olika färger. Varje färg är en egen
-- produkt med eget kort; modellen kopplar ihop dem ("Finns även i", senare).
-- Inom en källa kopplas de automatiskt (regel 4b i import_apply); mellan
-- källor föreslås kopplingen i matchningskön.
--
-- Matchningskön: när en ny produkt liknar en produkt från en annan källa
-- (regel 6) skapas produkten (syns direkt) och ett förslag. Kroona-admin
-- beslutar med match_merge, match_link_model, match_reject eller match_split
-- (Studio tills portalen finns, fas05-datamodell 1b). Ett par föreslås aldrig
-- två gånger: beslutet är regeln.

-- ---------------------------------------------------------------------------
-- Modeller
-- ---------------------------------------------------------------------------

create table public.product_models (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  -- Namnet utan färg (samma som produkternas rensade namn).
  name text not null,
  -- auto = samma källa (regel 4b), admin = beslut i kön.
  link text not null default 'auto' check (link in ('auto', 'admin')),
  created_at timestamptz not null default now()
);
create index product_models_brand_idx on public.product_models (brand_id);
alter table public.product_models enable row level security;
create policy "Modeller är publika" on public.product_models for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.product_models from anon, authenticated;

alter table public.products add column model_id uuid references public.product_models (id) on delete set null;
create index products_model_idx on public.products (model_id);

-- Bakåtifyllnad: samma källa, samma varumärke och samma namn med minst två
-- färger blir en modell (de 60 HomeRoom-modellerna, rapport 99).
with colored as (
  select p.id, p.brand_id, p.name, ps.source_id,
    (select string_agg(distinct coalesce(v.color, '-'), '/' order by coalesce(v.color, '-'))
       from public.variants v where v.product_id = p.id) as colors
  from public.products p
  join public.product_sources ps on ps.product_id = p.id
  where p.status = 'active'
),
groups as (
  select source_id, brand_id, lower(name) as key, min(name) as name, array_agg(distinct id) as ids
  from colored group by source_id, brand_id, lower(name)
  having count(*) > 1 and count(distinct colors) > 1
),
models as (
  insert into public.product_models (brand_id, name, link)
  select brand_id, name, 'auto' from groups
  returning id, brand_id, name
)
update public.products p set model_id = m.id
from groups g join models m on m.brand_id = g.brand_id and m.name = g.name
where p.id = any (g.ids);

-- ---------------------------------------------------------------------------
-- Likhet
-- ---------------------------------------------------------------------------

-- Namnet för jämförelse: gemener, utan färgord och mått.
create function private.match_name(name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(regexp_replace(regexp_replace(regexp_replace(
    lower(coalesce(name, '')),
    '\m(svart|svarta|vit|vita|grå|gra|beige|brun|bruna|blå|bla|grön|gron|gul|gula|röd|röda|rosa|lila|orange|natur|silver|guld|mässing|flerfärgad|transparent|klar|ljus|mörk|ljusgrå|mörkgrå|ljusblå|mörkblå|offwhite|off-white|antracit|svartbrun|terrakotta|sand|cognac|ecru|creme|kräm)\M', ' ', 'g'),
    '(ø\s*)?\d+([.,]\d+)?\s*(x\s*\d+([.,]\d+)?\s*)?(cm|mm|m|ml|cl|l|st|pack)?\M', ' ', 'g'),
    '[^a-z0-9åäöéü]+', ' ', 'g'));
$$;

-- Rotkategorin (nivå 1) för en kategori.
create function private.root_category(p_category uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  with recursive up as (
    select id, parent_id from public.categories where id = p_category
    union all
    select c.id, c.parent_id from public.categories c join up on c.id = up.parent_id
  )
  select id from up where parent_id is null limit 1;
$$;

-- Likhetspoäng 0–1 mellan en kandidat och en ny rad: namn 0,6, kategori 0,15
-- (samma rot 0,05), pris inom ±25 % 0,15, samma färg 0,10. Typ: same_model när
-- båda har färg och färgerna skiljer, annars same_product.
create function private.match_score(
  p_candidate uuid, p_name text, p_category uuid, p_price integer, p_color text
)
returns table (score numeric, kind text, basis jsonb)
language sql
stable
set search_path = ''
as $$
  with c as (
    select p.id, p.name, p.category_id,
      (select min(o.price_minor) from public.offers o where o.product_id = p.id and o.status = 'active') as price,
      coalesce((select array_agg(distinct v.color) from public.variants v where v.product_id = p.id and v.color is not null), '{}') as colors
    from public.products p where p.id = p_candidate
  ),
  parts as (
    select c.*,
      extensions.similarity(private.match_name(c.name), private.match_name(p_name))::numeric as name_sim,
      case when c.category_id = p_category then 0.15
           when private.root_category(c.category_id) = private.root_category(p_category) then 0.05
           else 0 end as cat,
      case when c.price is not null and p_price is not null
             and p_price between c.price * 0.75 and c.price * 1.25 then 0.15 else 0 end as price_pts,
      case when p_color is not null and p_color = any (c.colors) then 0.10 else 0 end as color_pts
    from c
  )
  select round(least(1, 0.6 * name_sim + cat + price_pts + color_pts), 3),
    case when p_color is not null and cardinality(colors) > 0 and not (p_color = any (colors)) then 'same_model' else 'same_product' end,
    jsonb_build_object(
      'name_similarity', round(name_sim, 3),
      'category', case when cat = 0.15 then 'samma' when cat > 0 then 'samma rot' else 'olika' end,
      'price', jsonb_build_object('candidate', price, 'new', p_price),
      'colors', jsonb_build_object('candidate', to_jsonb(colors), 'new', p_color)
    )
  from parts;
$$;

-- ---------------------------------------------------------------------------
-- Matchningskön
-- ---------------------------------------------------------------------------

create table public.match_suggestions (
  id uuid primary key default gen_random_uuid(),
  -- Den nya produkten och den befintliga kandidaten (från en annan källa).
  product_id uuid not null references public.products (id) on delete cascade,
  candidate_id uuid not null references public.products (id) on delete cascade,
  kind text not null check (kind in ('same_product', 'same_model')),
  score numeric not null,
  -- Vad poängen bygger på (namnlikhet, kategori, pris, färger).
  basis jsonb not null default '{}',
  status text not null default 'open' check (status in ('open', 'merged', 'linked', 'rejected', 'split')),
  run_id uuid references public.import_runs (id) on delete set null,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (product_id <> candidate_id)
);
-- Beslutet är regeln: ett par (åt vilket håll som helst) föreslås bara en gång.
create unique index match_suggestions_pair on public.match_suggestions
  (least(product_id, candidate_id), greatest(product_id, candidate_id));
create index match_suggestions_open on public.match_suggestions (status, score desc);
create index match_suggestions_candidate on public.match_suggestions (candidate_id);
alter table public.match_suggestions enable row level security;
create policy "Kroona-admin läser matchningskön" on public.match_suggestions
  for select to authenticated using ((select private.is_kroona_admin()));
revoke insert, update, delete, truncate on public.match_suggestions from anon, authenticated;

-- Det som behövs för att dela en sammanslagning (match_split).
create table public.match_merges (
  id uuid primary key default gen_random_uuid(),
  suggestion_id uuid references public.match_suggestions (id) on delete set null,
  kept_id uuid not null references public.products (id) on delete cascade,
  merged_id uuid not null references public.products (id) on delete cascade,
  -- id för det som flyttades, och raderna som togs bort som dubbletter.
  moved jsonb not null,
  removed jsonb not null,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index match_merges_products on public.match_merges (kept_id, merged_id);
alter table public.match_merges enable row level security;
create policy "Kroona-admin läser sammanslagningar" on public.match_merges
  for select to authenticated using ((select private.is_kroona_admin()));
revoke insert, update, delete, truncate on public.match_merges from anon, authenticated;

-- Erbjudandets variant flyttas tillsammans med varianten i samma transaktion.
alter table public.offers alter constraint offers_variant_product_fkey deferrable initially immediate;

-- ---------------------------------------------------------------------------
-- Besluten (Studio och Kroona-admin)
-- ---------------------------------------------------------------------------

-- Bara Kroona-admin, service role eller en direkt anslutning (Studio, skript).
create function private.require_match_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (auth.jwt() is null or auth.jwt()->>'role' = 'service_role' or private.is_kroona_admin()) then
    raise exception 'Bara Kroona-admin kan besluta i matchningskön' using errcode = '42501';
  end if;
end;
$$;

-- Slår ihop p_gone in i p_keep och returnerar sammanslagningens id.
create function private.merge_products(p_keep uuid, p_gone uuid, p_suggestion uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v record;
  v_target uuid;
  v_offers uuid[];
  v_moved_variants uuid[] := '{}';
  v_removed jsonb := '[]';
  v_plain_offers uuid[];
  v_images jsonb := '[]';
  v_max integer;
  v_sources jsonb;
  v_certs uuid[];
  v_saved uuid[];
  v_saved_dup uuid[];
  v_items uuid[];
  v_items_dup jsonb;
  v_redirects text[];
  v_gone_slug text;
  v_merge uuid;
begin
  if p_keep = p_gone then raise exception 'Samma produkt'; end if;
  if (select status from public.products where id = p_gone) <> 'active'
     or (select status from public.products where id = p_keep) <> 'active' then
    raise exception 'Båda produkterna måste vara aktiva';
  end if;
  set constraints public.offers_variant_product_fkey deferred;

  -- Varianter: samma EAN eller samma storlek och färg finns redan → erbjudandena
  -- flyttas dit och dubbletten tas bort (sparas för delning); annars flyttas varianten.
  for v in select * from public.variants where product_id = p_gone loop
    select x.id into v_target from public.variants x
    where x.product_id = p_keep
      and ((v.ean is not null and x.ean = v.ean) or (x.size is not distinct from v.size and x.color is not distinct from v.color))
    limit 1;
    v_offers := array(select o.id from public.offers o where o.variant_id = v.id);
    if v_target is not null then
      update public.offers set product_id = p_keep, variant_id = v_target where variant_id = v.id;
      v_removed := v_removed || jsonb_build_array(jsonb_build_object('variant', to_jsonb(v), 'offers', to_jsonb(v_offers)));
      delete from public.variants where id = v.id;
    else
      update public.variants set product_id = p_keep where id = v.id;
      update public.offers set product_id = p_keep where variant_id = v.id;
      v_moved_variants := v_moved_variants || v.id;
    end if;
  end loop;
  -- Erbjudanden utan variant (begagnat).
  v_plain_offers := array(select id from public.offers where product_id = p_gone);
  update public.offers set product_id = p_keep where product_id = p_gone;

  -- Bilder efter den kvarvarandes, utom samma källadress.
  select coalesce(max(position), -1) into v_max from public.product_images where product_id = p_keep;
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'position', i.position) order by i.position), '[]') into v_images
  from public.product_images i
  where i.product_id = p_gone
    and (i.source_url is null or not exists (
      select 1 from public.product_images k where k.product_id = p_keep and k.source_url = i.source_url));
  update public.product_images i set product_id = p_keep, position = v_max + 1 + x.n
  from (select (e->>'id')::uuid as id, n from jsonb_array_elements(v_images) with ordinality as t(e, n)) x
  where i.id = x.id;

  -- Källor, certifikat och bildkön.
  select coalesce(jsonb_agg(jsonb_build_object('source_id', source_id, 'group', source_group_id)), '[]') into v_sources
  from public.product_sources where product_id = p_gone;
  update public.product_sources set product_id = p_keep where product_id = p_gone;
  v_certs := array(
    select c.certification_id from public.product_certifications c where c.product_id = p_gone
      and not exists (select 1 from public.product_certifications k where k.product_id = p_keep and k.certification_id = c.certification_id));
  update public.product_certifications set product_id = p_keep where product_id = p_gone and certification_id = any (v_certs);
  delete from public.import_image_queue where product_id = p_gone;

  -- Användardata: sparat och samlingsrader pekar om; dubbletter tas bort (sparas).
  v_saved_dup := array(select s.user_id from public.saved_products s where s.product_id = p_gone
    and exists (select 1 from public.saved_products k where k.user_id = s.user_id and k.product_id = p_keep));
  delete from public.saved_products where product_id = p_gone and user_id = any (v_saved_dup);
  v_saved := array(select user_id from public.saved_products where product_id = p_gone);
  update public.saved_products set product_id = p_keep where product_id = p_gone;
  select coalesce(jsonb_agg(to_jsonb(ci)), '[]') into v_items_dup from public.collection_items ci where ci.product_id = p_gone
    and exists (select 1 from public.collection_items k where k.collection_id = ci.collection_id and k.product_id = p_keep);
  delete from public.collection_items ci where ci.product_id = p_gone
    and exists (select 1 from public.collection_items k where k.collection_id = ci.collection_id and k.product_id = p_keep);
  v_items := array(select collection_id from public.collection_items where product_id = p_gone);
  update public.collection_items set product_id = p_keep where product_id = p_gone;

  -- Slugs: den gamla leder vidare, och omdirigeringar till den pekas om.
  select slug into v_gone_slug from public.products where id = p_gone;
  v_redirects := array(select old_slug from public.product_slug_redirects where product_id = p_gone);
  update public.product_slug_redirects set product_id = p_keep where product_id = p_gone;
  insert into public.product_slug_redirects (old_slug, product_id) values (v_gone_slug, p_keep)
  on conflict (old_slug) do update set product_id = excluded.product_id;

  update public.products set status = 'merged', merged_into_id = p_keep where id = p_gone;

  insert into public.match_merges (suggestion_id, kept_id, merged_id, moved, removed)
  values (
    p_suggestion, p_keep, p_gone,
    jsonb_build_object(
      'variants', to_jsonb(v_moved_variants),
      'plain_offers', to_jsonb(v_plain_offers),
      'images', v_images,
      'sources', v_sources,
      'certifications', to_jsonb(v_certs),
      'saved', to_jsonb(v_saved),
      'collection_items', to_jsonb(v_items),
      'redirects', to_jsonb(v_redirects),
      'slug', v_gone_slug
    ),
    jsonb_build_object('variants', v_removed, 'saved', to_jsonb(v_saved_dup), 'collection_items', v_items_dup)
  )
  returning id into v_merge;
  return v_merge;
end;
$$;

-- "Samma produkt": den nya produkten slås in i den befintliga (kandidaten).
create function public.match_merge(p_suggestion uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.match_suggestions%rowtype;
  v_merge uuid;
begin
  perform private.require_match_admin();
  select * into s from public.match_suggestions where id = p_suggestion for update;
  if s.id is null or s.status <> 'open' then raise exception 'Förslaget finns inte eller är redan beslutat'; end if;
  v_merge := private.merge_products(s.candidate_id, s.product_id, s.id);
  update public.match_suggestions set status = 'merged', decided_by = auth.uid(), decided_at = now() where id = s.id;
  perform public.refresh_product_list();
  return v_merge;
end;
$$;

-- "Samma modell, annan färg": båda kopplas till samma modell.
create function public.match_link_model(p_suggestion uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.match_suggestions%rowtype;
  a public.products%rowtype;
  b public.products%rowtype;
  v_model uuid;
begin
  perform private.require_match_admin();
  select * into s from public.match_suggestions where id = p_suggestion for update;
  if s.id is null or s.status <> 'open' then raise exception 'Förslaget finns inte eller är redan beslutat'; end if;
  select * into a from public.products where id = s.candidate_id;
  select * into b from public.products where id = s.product_id;
  v_model := coalesce(a.model_id, b.model_id);
  if v_model is null then
    insert into public.product_models (brand_id, name, link) values (a.brand_id, a.name, 'admin') returning id into v_model;
  end if;
  -- Hade båda en modell blir de en (alla färger i den andra följer med).
  if a.model_id is not null and b.model_id is not null and a.model_id <> b.model_id then
    update public.products set model_id = v_model where model_id = b.model_id;
    delete from public.product_models where id = b.model_id;
  end if;
  update public.products set model_id = v_model where id in (a.id, b.id);
  update public.match_suggestions set status = 'linked', decided_by = auth.uid(), decided_at = now() where id = s.id;
  perform public.refresh_product_list();
  return v_model;
end;
$$;

-- "Olika produkter": förslaget stängs och paret föreslås aldrig igen.
create function public.match_reject(p_suggestion uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  update public.match_suggestions set status = 'rejected', decided_by = auth.uid(), decided_at = now()
  where id = p_suggestion and status = 'open';
  if not found then raise exception 'Förslaget finns inte eller är redan beslutat'; end if;
end;
$$;

-- "Dela": den senaste sammanslagningen där produkten ingår görs om.
create function public.match_split(p_product uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.match_merges%rowtype;
  v jsonb;
  img jsonb;
  src jsonb;
  item jsonb;
begin
  perform private.require_match_admin();
  select * into m from public.match_merges
  where (kept_id = p_product or merged_id = p_product) and undone_at is null
  order by created_at desc limit 1 for update;
  if m.id is null then raise exception 'Ingen sammanslagning att dela för produkten'; end if;
  set constraints public.offers_variant_product_fkey deferred;

  update public.products set status = 'active', merged_into_id = null where id = m.merged_id;

  -- Varianter och erbjudanden tillbaka.
  update public.variants set product_id = m.merged_id
  where id in (select (x)::uuid from jsonb_array_elements_text(m.moved->'variants') x);
  update public.offers set product_id = m.merged_id
  where variant_id in (select (x)::uuid from jsonb_array_elements_text(m.moved->'variants') x);
  update public.offers set product_id = m.merged_id
  where id in (select (x)::uuid from jsonb_array_elements_text(m.moved->'plain_offers') x);
  for v in select * from jsonb_array_elements(m.removed->'variants') loop
    -- EAN:et finns redan på den kvarvarandes variant (därför slogs de ihop): utan EAN här.
    insert into public.variants
    select (jsonb_populate_record(null::public.variants,
      case when exists (select 1 from public.variants x where x.ean = v->'variant'->>'ean')
        then jsonb_set(v->'variant', '{ean}', 'null') else v->'variant' end)).*;
    update public.offers set product_id = m.merged_id, variant_id = (v->'variant'->>'id')::uuid
    where id in (select (x)::uuid from jsonb_array_elements_text(v->'offers') x);
  end loop;

  -- Bilder, källor och certifikat.
  for img in select * from jsonb_array_elements(m.moved->'images') loop
    update public.product_images set product_id = m.merged_id, position = (img->>'position')::integer
    where id = (img->>'id')::uuid;
  end loop;
  for src in select * from jsonb_array_elements(m.moved->'sources') loop
    update public.product_sources set product_id = m.merged_id
    where source_id = (src->>'source_id')::uuid and source_group_id = src->>'group';
  end loop;
  update public.product_certifications set product_id = m.merged_id
  where product_id = m.kept_id and certification_id in (select (x)::uuid from jsonb_array_elements_text(m.moved->'certifications') x);

  -- Användardata tillbaka, och dubbletterna som togs bort.
  update public.saved_products set product_id = m.merged_id
  where product_id = m.kept_id and user_id in (select (x)::uuid from jsonb_array_elements_text(m.moved->'saved') x);
  insert into public.saved_products (user_id, product_id)
  select (x)::uuid, m.merged_id from jsonb_array_elements_text(m.removed->'saved') x
  on conflict do nothing;
  update public.collection_items set product_id = m.merged_id
  where product_id = m.kept_id and collection_id in (select (x)::uuid from jsonb_array_elements_text(m.moved->'collection_items') x);
  for item in select * from jsonb_array_elements(m.removed->'collection_items') loop
    insert into public.collection_items select (jsonb_populate_record(null::public.collection_items, item)).*
    on conflict do nothing;
  end loop;

  -- Slugs: vidareledningen tas bort, tidigare omdirigeringar pekar tillbaka.
  delete from public.product_slug_redirects where old_slug = m.moved->>'slug';
  update public.product_slug_redirects set product_id = m.merged_id
  where old_slug in (select x from jsonb_array_elements_text(m.moved->'redirects') x);

  update public.match_merges set undone_at = now() where id = m.id;
  update public.match_suggestions set status = 'split', decided_by = auth.uid(), decided_at = now()
  where id = m.suggestion_id;
  perform public.refresh_product_list();
  return m.merged_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- "Finns även i" (används inte i appen än)
-- ---------------------------------------------------------------------------

create function public.product_model_siblings(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', pl.slug,
      'colors', to_jsonb(pl.colors),
      'imageUrl', coalesce(pl.thumb_url, pl.image_url, ''),
      'price', pl.base_price / 100.0
    ) order by pl.catalog_rank), '[]'::jsonb)
  from public.products me
  join public.products p on p.model_id = me.model_id and p.id <> me.id
  join private.product_list pl on pl.id = p.id
  where me.slug = p_slug and me.model_id is not null;
$$;

revoke all on function private.match_name(text), private.root_category(uuid),
  private.match_score(uuid, text, uuid, integer, text), private.require_match_admin(),
  private.merge_products(uuid, uuid, uuid)
from public, anon, authenticated;
revoke all on function public.match_merge(uuid), public.match_link_model(uuid), public.match_reject(uuid),
  public.match_split(uuid) from public, anon;
grant execute on function public.match_merge(uuid), public.match_link_model(uuid), public.match_reject(uuid),
  public.match_split(uuid) to authenticated, service_role;
revoke all on function public.product_model_siblings(text) from public;
grant execute on function public.product_model_siblings(text) to anon, authenticated, service_role;
