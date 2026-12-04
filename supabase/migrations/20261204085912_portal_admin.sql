-- Brief 102: portalen (Källor och inläsningar, Kategorimappning).
-- Portalen läser och skriver bara via funktionerna här. De kontrollerar
-- Kroona-admin (private.require_match_admin: admin, service role eller en
-- direkt anslutning) och returnerar bara säkra kolumner. sources.url_secret
-- lämnar aldrig databasen. authenticated får inga tabellrättigheter.

-- --- Körningens händelser -----------------------------------------------------
alter table public.import_runs
  add column changed_values integer not null default 0,
  add column updated_at timestamptz not null default now();
comment on column public.import_runs.changed_values is
  'Antal synliga produktvärden som ändrades i körningen (brief 102). Händelserna i import_run_events har en gräns, räknaren inte.';
comment on column public.import_runs.updated_at is
  'Senaste ändringen av körningen (fas, markör, räknare). Används för att se om en körning är avbruten (brief 102).';

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger import_runs_touch before update on public.import_runs
for each row execute function private.touch_updated_at();

create table public.import_run_events (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.import_runs (id) on delete cascade,
  kind text not null check (kind in ('new_product', 'changed', 'expired')),
  product_id uuid references public.products (id) on delete set null,
  offer_id uuid references public.offers (id) on delete set null,
  source_id uuid references public.sources (id) on delete set null,
  field text,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);
comment on table public.import_run_events is
  'Vad en körning gjorde (brief 102): nya produkter, ändrade synliga värden och utgångna erbjudanden. Högst 500 per sort och körning; räknarna på import_runs går hela vägen. Bara framåt.';
create index import_run_events_run_kind_idx on public.import_run_events (run_id, kind, id);
create index import_run_events_product_idx on public.import_run_events (product_id);
create index import_run_events_offer_idx on public.import_run_events (offer_id);
create index import_run_events_source_idx on public.import_run_events (source_id);
alter table public.import_run_events enable row level security;
revoke all on public.import_run_events from anon, authenticated;

-- --- Kategorimappningen: vem och när ------------------------------------------
alter table public.category_mappings
  add column updated_by uuid references auth.users (id) on delete set null,
  add column updated_at timestamptz not null default now();
create index category_mappings_updated_by_idx on public.category_mappings (updated_by);

-- --- Hjälpare -------------------------------------------------------------------
create or replace function private.source_by_slug(p_slug text)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v uuid;
begin
  select id into v from public.sources where slug = p_slug;
  if v is null then
    raise exception 'Okänd källa: %', p_slug using errcode = 'P0002';
  end if;
  return v;
end;
$$;

-- Kategoriträdet med stig ("Hem & inredning › Möbler › Fåtöljer") och om noden är ett blad.
create or replace function private.category_paths()
returns table (id uuid, slug text, name text, path text, is_leaf boolean, depth integer)
language sql
stable
set search_path = ''
as $$
  with recursive t as (
    select c.id, c.slug, c.name, c.name::text as path, 0 as depth, array[c.position, 0] as sort
    from public.categories c where c.parent_id is null
    union all
    select c.id, c.slug, c.name, t.path || ' › ' || c.name, t.depth + 1, t.sort || array[c.position, 0]
    from public.categories c join t on c.parent_id = t.id
  )
  select t.id, t.slug, t.name, t.path,
    not exists (select 1 from public.categories x where x.parent_id = t.id), t.depth
  from t order by t.path;
$$;

-- Butikens kategorier utan mappning i källans senaste körning (efter scan).
create or replace function private.unmapped(p_source uuid)
returns table (path text, rows bigint, examples text[], mapped boolean)
language sql
stable
set search_path = ''
as $$
  with r as (
    select id from public.import_runs
    where source_id = p_source and phase <> 'scan'
    order by started_at desc limit 1
  ), g as (
    select e.raw->>'merchant_category' as path, count(*) as rows,
      (array_agg(distinct e.raw->>'product_name'))[1:3] as examples
    from public.import_errors e
    where e.run_id = (select id from r) and e.reason = 'okänd kategori'
    group by 1
  )
  select g.path, g.rows, g.examples,
    exists (
      select 1 from public.category_mappings m
      where m.source_id = p_source and (g.path = m.prefix or g.path like m.prefix || '>%')
    )
  from g order by g.rows desc, g.path;
$$;

-- --- Läsfunktioner ---------------------------------------------------------------
create or replace function public.admin_whoami()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('is_admin', private.is_kroona_admin());
$$;

create or replace function public.admin_sources()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  return (
    select coalesce(jsonb_agg(x order by x->>'name'), '[]'::jsonb) from (
      select jsonb_build_object(
        'id', s.id,
        'slug', s.slug,
        'name', o.name,
        'hidden', o.status <> 'active',
        'type', s.type,
        'format', s.format,
        'is_active', s.is_active,
        -- Bara var filen kommer ifrån, aldrig hemligheten eller dess namn.
        'reads_from', case when s.url_secret is not null then 'network' else 'storage' end,
        'products', (
          select count(distinct f.product_id) from public.offers f
          where f.source_id = s.id and f.status = 'active'
        ),
        'unmapped', (select count(*) from private.unmapped(s.id) u where not u.mapped),
        'last_run', (
          select jsonb_build_object(
            'id', r.id, 'started_at', r.started_at, 'finished_at', r.finished_at, 'updated_at', r.updated_at,
            'status', r.status, 'phase', r.phase, 'cursor', r.cursor, 'errors', r.errors
          )
          from public.import_runs r where r.source_id = s.id
          order by r.started_at desc limit 1
        )
      ) as x
      from public.sources s join public.organizations o on o.id = s.organization_id
    ) q
  );
end;
$$;

create or replace function private.run_json(r public.import_runs)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'source', s.slug, 'source_name', o.name,
    'format', s.format, 'hidden', o.status <> 'active',
    'started_at', r.started_at, 'finished_at', r.finished_at, 'updated_at', r.updated_at,
    'status', r.status, 'phase', r.phase, 'cursor', r.cursor,
    'rows_total', r.rows_total, 'new_products', r.new_products, 'new_offers', r.new_offers,
    'updated_offers', r.updated_offers, 'expired_offers', r.expired_offers,
    'changed_values', r.changed_values, 'skipped', r.skipped, 'errors', r.errors,
    'would_queue', r.would_queue, 'images_downloaded', r.images_downloaded
  )
  from public.sources s join public.organizations o on o.id = s.organization_id
  where s.id = r.source_id;
$$;

create or replace function public.admin_runs(p_source text default null, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  return (
    select coalesce(jsonb_agg(private.run_json(r) order by r.started_at desc), '[]'::jsonb)
    from (
      select * from public.import_runs r
      where p_source is null or r.source_id = private.source_by_slug(p_source)
      order by r.started_at desc
      limit least(greatest(coalesce(p_limit, 50), 1), 200)
    ) r
  );
end;
$$;

create or replace function public.admin_run(p_run uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.import_runs;
begin
  perform private.require_match_admin();
  select * into r from public.import_runs where id = p_run;
  if not found then
    return null;
  end if;
  return private.run_json(r) || jsonb_build_object(
    'has_events', exists (select 1 from public.import_run_events e where e.run_id = p_run),
    'events', (
      select jsonb_build_object(
        'new_product', count(*) filter (where kind = 'new_product'),
        'changed', count(*) filter (where kind = 'changed'),
        'expired', count(*) filter (where kind = 'expired')
      )
      from public.import_run_events e where e.run_id = p_run
    )
  );
end;
$$;

create or replace function public.admin_run_events(p_run uuid, p_kind text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  if p_kind = 'new_product' then
    return (
      select coalesce(jsonb_agg(jsonb_build_object(
        'product_id', p.id, 'slug', p.slug, 'name', p.name, 'brand', b.name,
        'category', c.name, 'status', p.status,
        'price_minor', (select min(f.price_minor) from public.offers f where f.product_id = p.id and f.status = 'active'),
        'thumb_url', (
          select coalesce(i.thumb_url, i.url) from public.product_images i
          where i.product_id = p.id order by i.position limit 1
        )
      ) order by e.id), '[]'::jsonb)
      from public.import_run_events e
      join public.products p on p.id = e.product_id
      join public.brands b on b.id = p.brand_id
      left join public.categories c on c.id = p.category_id
      where e.run_id = p_run and e.kind = 'new_product'
    );
  elsif p_kind = 'changed' then
    return (
      select coalesce(jsonb_agg(jsonb_build_object(
        'product_id', p.id, 'slug', p.slug, 'name', p.name, 'field', e.field,
        'old_value', case when e.field = 'category_id' then to_jsonb((select x.name from public.categories x where x.id = (e.old_value #>> '{}')::uuid)) else e.old_value end,
        'new_value', case when e.field = 'category_id' then to_jsonb((select x.name from public.categories x where x.id = (e.new_value #>> '{}')::uuid)) else e.new_value end,
        'source', s.slug
      ) order by e.id), '[]'::jsonb)
      from public.import_run_events e
      join public.products p on p.id = e.product_id
      left join public.sources s on s.id = e.source_id
      where e.run_id = p_run and e.kind = 'changed'
    );
  elsif p_kind = 'expired' then
    return (
      select coalesce(jsonb_agg(jsonb_build_object(
        'product_id', p.id, 'slug', p.slug, 'name', p.name, 'seller_item_id', f.seller_item_id,
        'saved_by', (select count(*) from public.saved_products sp where sp.product_id = p.id)
      ) order by e.id), '[]'::jsonb)
      from public.import_run_events e
      join public.offers f on f.id = e.offer_id
      join public.products p on p.id = f.product_id
      where e.run_id = p_run and e.kind = 'expired'
    );
  end if;
  raise exception 'Okänd händelsetyp: %', p_kind using errcode = '22023';
end;
$$;

create or replace function public.admin_run_errors(p_run uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'reason', g.reason, 'field', g.field, 'count', g.n, 'rows', g.rows
    ) order by g.n desc, g.reason), '[]'::jsonb)
    from (
      select e.reason, min(e.field) as field, count(*) as n,
        (
          select coalesce(jsonb_agg(jsonb_build_object(
            'seller_item_id', x.seller_item_id, 'field', x.field,
            'value', x.raw->>x.field, 'name', x.raw->>'product_name'
          ) order by x.created_at, x.id), '[]'::jsonb)
          from (
            select * from public.import_errors x
            where x.run_id = p_run and x.reason = e.reason
            order by x.created_at, x.id limit 50
          ) x
        ) as rows
      from public.import_errors e where e.run_id = p_run
      group by e.reason
    ) g
  );
end;
$$;

create or replace function public.admin_unmapped(p_source text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'path', u.path, 'rows', u.rows, 'examples', to_jsonb(u.examples), 'mapped', u.mapped
    ) order by u.mapped, u.rows desc, u.path), '[]'::jsonb)
    from private.unmapped(private.source_by_slug(p_source)) u
  );
end;
$$;

create or replace function public.admin_mappings(p_source text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_source uuid;
begin
  perform private.require_match_admin();
  v_source := private.source_by_slug(p_source);
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'prefix', m.prefix,
      'category', case when m.category_id is null then null
        else jsonb_build_object('slug', c.slug, 'name', c.name, 'path', c.path) end,
      -- Produkter från källan i kategorin (aktiva erbjudanden). Överhoppade: 0.
      'products', case when m.category_id is null then 0 else (
        select count(distinct f.product_id) from public.offers f
        join public.products p on p.id = f.product_id
        where f.source_id = v_source and f.status = 'active' and p.category_id = m.category_id
      ) end,
      'updated_at', m.updated_at,
      'updated_by', (select u.email from auth.users u where u.id = m.updated_by)
    ) order by m.prefix), '[]'::jsonb)
    from public.category_mappings m
    left join private.category_paths() c on c.id = m.category_id
    where m.source_id = v_source
  );
end;
$$;

create or replace function public.admin_category_tree()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'slug', c.slug, 'name', c.name, 'path', c.path, 'is_leaf', c.is_leaf, 'depth', c.depth
    ) order by c.path), '[]'::jsonb)
    from private.category_paths() c
  );
end;
$$;

-- --- Skrivfunktioner för mappningen -------------------------------------------
-- p_category: en bladkategoris slug, eller null för "hoppa över".
create or replace function public.admin_mapping_set(p_source text, p_prefix text, p_category text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source uuid;
  v_prefix text := btrim(coalesce(p_prefix, ''));
  v_category uuid;
  v_id uuid;
begin
  perform private.require_match_admin();
  v_source := private.source_by_slug(p_source);
  if v_prefix = '' then
    raise exception 'Prefixet får inte vara tomt' using errcode = '22023';
  end if;
  if p_category is not null then
    select c.id into v_category from private.category_paths() c where c.slug = p_category and c.is_leaf;
    if v_category is null then
      raise exception 'Bara bladkategorier kan väljas (fick %)', p_category using errcode = '22023';
    end if;
  end if;
  insert into public.category_mappings (source_id, prefix, category_id, updated_by, updated_at)
  values (v_source, v_prefix, v_category, auth.uid(), now())
  on conflict (source_id, prefix) do update
    set category_id = excluded.category_id, updated_by = excluded.updated_by, updated_at = excluded.updated_at
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_mapping_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_match_admin();
  delete from public.category_mappings where id = p_id;
end;
$$;

-- --- Rättigheter ---------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_sources()', 'admin_runs(text, integer)', 'admin_run(uuid)', 'admin_run_events(uuid, text)',
    'admin_run_errors(uuid)', 'admin_unmapped(text)', 'admin_mappings(text)', 'admin_category_tree()',
    'admin_mapping_set(text, text, text)', 'admin_mapping_delete(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end;
$$;
revoke all on function public.admin_whoami() from public, anon;
grant execute on function public.admin_whoami() to authenticated, service_role;
revoke all on function private.unmapped(uuid), private.category_paths(), private.source_by_slug(text),
  private.run_json(public.import_runs), private.touch_updated_at() from public, anon, authenticated;
