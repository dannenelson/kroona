-- Brief 101: fältkällor, rangordning mellan källor och låsta fält
-- (fas05-datamodell Del 1b: "Vem får ändra vad", "Rangordning mellan källor",
-- "Spårbarhet och överstyrning").
--
-- Varje källas senaste värde sparas per produkt och fält. Produktens synliga
-- värde (kolumnerna i products) räknas fram av private.recompute_fields:
-- lägst rang vinner, vid lika rang den som levererade först. Rang:
--   1 lock      Kroonas låsta rättelse
--   2 owner     varumärkesägarens egen fil (källans organisation äger varumärket)
--   3 (DPP, Fas 1+, finns inte än)
--   4 retailer  återförsäljares filer: fyller bara tomma fält, först levererad vinner
--   5 seed      manuell inmatning / seed
-- Slutar en källa leverera ett fält tas dess rad bort, och fältet faller
-- tillbaka till nästa källa. Hållbarhetsindex sparas bara från ägaren.

-- ---------------------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------------------

create table public.product_field_sources (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  field text not null check (field in (
    'name', 'description', 'material', 'country_of_origin', 'category_id', 'style_id', 'gender',
    'sustainability_score', 'images'
  )),
  kind text not null check (kind in ('lock', 'owner', 'retailer', 'seed')),
  rank smallint not null check (rank between 1 and 5),
  -- Källan (null för seed och lås).
  source_id uuid references public.sources (id) on delete cascade,
  -- Källans senaste värde (text, uuid som text, tal, eller en lista med bildadresser).
  value jsonb not null,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Lås: vem, varför.
  locked_by uuid references auth.users (id) on delete set null,
  reason text
);
create unique index product_field_sources_key on public.product_field_sources
  (product_id, field, kind, coalesce(source_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index product_field_sources_source on public.product_field_sources (source_id);
alter table public.product_field_sources enable row level security;
create policy "Kroona-admin läser fältkällor" on public.product_field_sources
  for select to authenticated using ((select private.is_kroona_admin()));
revoke insert, update, delete, truncate on public.product_field_sources from anon, authenticated;

-- När en källa säger något annat än ett lås (så att admin ser om låset behövs).
create table public.field_lock_deviations (
  product_id uuid not null references public.products (id) on delete cascade,
  field text not null,
  source_id uuid not null references public.sources (id) on delete cascade,
  source_value jsonb not null,
  lock_value jsonb not null,
  seen_at timestamptz not null default now(),
  primary key (product_id, field, source_id)
);
alter table public.field_lock_deviations enable row level security;
create policy "Kroona-admin läser låsavvikelser" on public.field_lock_deviations
  for select to authenticated using ((select private.is_kroona_admin()));
revoke insert, update, delete, truncate on public.field_lock_deviations from anon, authenticated;

-- Studio: låsen med vem och varför, och avvikelserna från källorna.
create view public.field_lock_report with (security_invoker = true) as
select p.slug, l.field, l.value as lock_value, l.reason, l.locked_by, l.updated_at as locked_at,
  s.slug as source, d.source_value, d.seen_at
from public.product_field_sources l
join public.products p on p.id = l.product_id
left join public.field_lock_deviations d on d.product_id = l.product_id and d.field = l.field
left join public.sources s on s.id = d.source_id
where l.kind = 'lock';
revoke all on public.field_lock_report from anon;

-- ---------------------------------------------------------------------------
-- Omräkning
-- ---------------------------------------------------------------------------

-- Produktens synliga värden ur fältkällorna. Fält utan källa behåller sitt
-- värde. Bilder: vinnarens lista; skiljer den sig från produktens bilder tas
-- de bort och den nya listan köas (bildfasen återanvänder filer i Storage).
-- p_queue_source = källan vars bildfas ska hämta (den inläsning som pågår).
create function private.recompute_fields(p_product uuid, p_queue_source uuid default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  f text;
  v jsonb;
  t text;
  v_src uuid;
  v_current jsonb;
begin
  foreach f in array array['name', 'description', 'material', 'country_of_origin', 'category_id', 'style_id', 'gender', 'sustainability_score'] loop
    select x.value into v from public.product_field_sources x
    where x.product_id = p_product and x.field = f and x.value <> 'null'::jsonb
    order by x.rank, x.first_seen_at, x.id
    limit 1;
    if not found then continue; end if;
    t := v #>> '{}';
    case f
      when 'name' then update public.products set name = t where id = p_product and name is distinct from t;
      when 'description' then update public.products set description = t where id = p_product and description is distinct from t;
      when 'material' then update public.products set material = t where id = p_product and material is distinct from t;
      when 'country_of_origin' then update public.products set country_of_origin = t where id = p_product and country_of_origin is distinct from t;
      when 'category_id' then update public.products set category_id = t::uuid where id = p_product and category_id is distinct from t::uuid;
      when 'style_id' then update public.products set style_id = t::uuid where id = p_product and style_id is distinct from t::uuid;
      when 'gender' then update public.products set gender = t::public.gender where id = p_product and gender is distinct from t::public.gender;
      when 'sustainability_score' then
        update public.products set sustainability_score = t::numeric, sustainability_source = 'self_reported'
        where id = p_product and sustainability_score is distinct from t::numeric;
    end case;
  end loop;

  -- Bilderna (bara källor med bildadresser; seedens lokala filer har ingen rad).
  select x.value, x.source_id into v, v_src from public.product_field_sources x
  where x.product_id = p_product and x.field = 'images' and jsonb_array_length(x.value) > 0
  order by x.rank, x.first_seen_at, x.id
  limit 1;
  if found then
    -- Jämförs som mängder: samma bilder i annan ordning räknas inte som ett byte.
    select coalesce(jsonb_agg(i.source_url order by i.source_url), '[]') into v_current
    from public.product_images i where i.product_id = p_product;
    if v_current is distinct from (select jsonb_agg(u order by u) from jsonb_array_elements_text(v) u)
       and coalesce(p_queue_source, v_src) is not null then
      delete from public.product_images where product_id = p_product;
      delete from public.import_image_queue where product_id = p_product;
      insert into public.import_image_queue (product_id, position, source_url, source_id)
      select p_product, (n - 1)::integer, u, coalesce(p_queue_source, v_src)
      from jsonb_array_elements_text(v) with ordinality as e(u, n)
      on conflict do nothing;
    end if;
  end if;
end;
$$;

-- Ett bidrag från en källa: sparas (eller tas bort om värdet saknas), och om
-- fältet är låst och källan säger något annat loggas avvikelsen.
create function private.contribute(
  p_product uuid, p_source uuid, p_kind text, p_rank smallint, p_field text, p_value jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_lock jsonb;
begin
  -- En källa har bara en sorts bidrag (ägare eller återförsäljare).
  delete from public.product_field_sources
  where product_id = p_product and field = p_field and source_id = p_source and kind <> p_kind;
  if p_value is null or p_value = 'null'::jsonb or p_value = '""'::jsonb or p_value = '[]'::jsonb then
    delete from public.product_field_sources
    where product_id = p_product and field = p_field and source_id = p_source and kind = p_kind;
    delete from public.field_lock_deviations where product_id = p_product and field = p_field and source_id = p_source;
    return;
  end if;
  insert into public.product_field_sources (product_id, field, kind, rank, source_id, value)
  values (p_product, p_field, p_kind, p_rank, p_source, p_value)
  on conflict (product_id, field, kind, coalesce(source_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set value = excluded.value, rank = excluded.rank, updated_at = now()
  where public.product_field_sources.value is distinct from excluded.value;

  select x.value into v_lock from public.product_field_sources x
  where x.product_id = p_product and x.field = p_field and x.kind = 'lock';
  if v_lock is not null and v_lock is distinct from p_value then
    insert into public.field_lock_deviations (product_id, field, source_id, source_value, lock_value)
    values (p_product, p_field, p_source, p_value, v_lock)
    on conflict (product_id, field, source_id) do update
      set source_value = excluded.source_value, lock_value = excluded.lock_value, seen_at = now();
  else
    delete from public.field_lock_deviations where product_id = p_product and field = p_field and source_id = p_source;
  end if;
end;
$$;

-- Seed (rang 5): produkternas nuvarande värden blir seedens bidrag, och låsen
-- och högre källor gäller igen efter omräkningen. Bara service role.
create function public.recompute_product_fields(p_products uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p uuid;
begin
  foreach p in array p_products loop
    delete from public.product_field_sources where product_id = p and kind = 'seed';
    insert into public.product_field_sources (product_id, field, kind, rank, value, first_seen_at)
    select p, f.field, 'seed', 5, f.value, coalesce(pr.first_seen_at, now())
    from public.products pr
    cross join lateral (values
      ('name', to_jsonb(pr.name)),
      ('description', to_jsonb(pr.description)),
      ('material', to_jsonb(pr.material)),
      ('country_of_origin', to_jsonb(pr.country_of_origin)),
      ('category_id', to_jsonb(pr.category_id::text)),
      ('style_id', to_jsonb(pr.style_id::text)),
      ('gender', to_jsonb(pr.gender::text)),
      ('sustainability_score', to_jsonb(pr.sustainability_score))
    ) as f(field, value)
    where pr.id = p and f.value is not null and f.value <> 'null'::jsonb;
    perform private.recompute_fields(p);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lås (Studio och Kroona-admin)
-- ---------------------------------------------------------------------------

-- Sätter värdet och låser fältet. Kategori kan anges med slug och stil med
-- namn; de sparas som id. Bilder låses inte här.
create function public.field_lock(p_product uuid, p_field text, p_value jsonb, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := p_value;
  t text := p_value #>> '{}';
begin
  perform private.require_match_admin();
  if p_field not in ('name', 'description', 'material', 'country_of_origin', 'category_id', 'style_id', 'gender', 'sustainability_score') then
    raise exception 'Fältet % kan inte låsas', p_field;
  end if;
  if p_field = 'category_id' and t !~ '^[0-9a-f-]{36}$' then
    select to_jsonb(c.id::text) into v from public.categories c where c.slug = t;
    if v is null then raise exception 'Kategorin % finns inte', t; end if;
  end if;
  if p_field = 'style_id' and t !~ '^[0-9a-f-]{36}$' then
    select to_jsonb(s.id::text) into v from public.styles s where s.name = t or s.slug = t;
    if v is null then raise exception 'Stilen % finns inte', t; end if;
  end if;
  insert into public.product_field_sources (product_id, field, kind, rank, value, locked_by, reason)
  values (p_product, p_field, 'lock', 1, v, auth.uid(), p_reason)
  on conflict (product_id, field, kind, coalesce(source_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set value = excluded.value, locked_by = excluded.locked_by, reason = excluded.reason, updated_at = now();
  delete from public.field_lock_deviations where product_id = p_product and field = p_field;
  perform private.recompute_fields(p_product);
  perform public.refresh_product_list();
end;
$$;

-- Tar bort låset; rangordningens värde gäller igen.
create function public.field_unlock(p_product uuid, p_field text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  delete from public.product_field_sources where product_id = p_product and field = p_field and kind = 'lock';
  if not found then raise exception 'Fältet % är inte låst', p_field; end if;
  delete from public.field_lock_deviations where product_id = p_product and field = p_field;
  perform private.recompute_fields(p_product);
  perform public.refresh_product_list();
end;
$$;

-- ---------------------------------------------------------------------------
-- Modeller: ta bort en produkt ur sin modell (fynd i brief 99)
-- ---------------------------------------------------------------------------

create function public.model_unlink(p_product uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_model uuid;
begin
  perform private.require_match_admin();
  select model_id into v_model from public.products where id = p_product;
  if v_model is null then raise exception 'Produkten ingår inte i någon modell'; end if;
  update public.products set model_id = null where id = p_product;
  -- Blir bara en produkt kvar finns ingen modell längre.
  if (select count(*) from public.products where model_id = v_model) <= 1 then
    update public.products set model_id = null where model_id = v_model;
    delete from public.product_models where id = v_model;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Bakåtifyllnad (inga synliga värden ändras)
-- ---------------------------------------------------------------------------

-- Seedens produkter (utan källa): rang 5 med nuvarande värden.
select public.recompute_product_fields(array(
  select p.id from public.products p where not exists (select 1 from public.product_sources ps where ps.product_id = p.id)
));

-- Inlästa produkter: den källa som levererade först (äldsta erbjudandet), som
-- ägare om källans organisation äger varumärket, annars återförsäljare.
with first_source as (
  select distinct on (o.product_id) o.product_id, o.source_id, s.organization_id
  from public.offers o join public.sources s on s.id = o.source_id
  where o.source_id is not null
  order by o.product_id, o.created_at
),
rows as (
  select fs.product_id, fs.source_id, p.first_seen_at,
    case when b.owner_organization_id = fs.organization_id then 'owner' else 'retailer' end as kind,
    p.name, p.description, p.material, p.category_id, p.sustainability_score,
    (select jsonb_agg(i.source_url order by i.position) from public.product_images i
      where i.product_id = p.id and i.source_url is not null) as images
  from first_source fs
  join public.products p on p.id = fs.product_id
  join public.brands b on b.id = p.brand_id
)
insert into public.product_field_sources (product_id, field, kind, rank, source_id, value, first_seen_at)
select r.product_id, f.field, r.kind, case r.kind when 'owner' then 2 else 4 end, r.source_id, f.value, r.first_seen_at
from rows r
cross join lateral (values
  ('name', to_jsonb(r.name)),
  ('description', to_jsonb(r.description)),
  ('material', to_jsonb(r.material)),
  ('category_id', to_jsonb(r.category_id::text)),
  ('images', r.images),
  -- Hållbarhetsindex bara från ägaren.
  ('sustainability_score', case when r.kind = 'owner' then to_jsonb(r.sustainability_score) end)
) as f(field, value)
where f.value is not null and f.value <> 'null'::jsonb and f.value <> '""'::jsonb;

revoke all on function private.recompute_fields(uuid, uuid), private.contribute(uuid, uuid, text, smallint, text, jsonb)
from public, anon, authenticated;
revoke all on function public.recompute_product_fields(uuid[]) from public, anon, authenticated;
grant execute on function public.recompute_product_fields(uuid[]) to service_role;
revoke all on function public.field_lock(uuid, text, jsonb, text), public.field_unlock(uuid, text), public.model_unlink(uuid)
from public, anon;
grant execute on function public.field_lock(uuid, text, jsonb, text), public.field_unlock(uuid, text), public.model_unlink(uuid)
to authenticated, service_role;
