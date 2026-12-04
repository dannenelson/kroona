-- Brief 102: körningens händelser. import_apply skriver nya produkter,
-- recompute_fields ändrade synliga värden (med vinnande källa) och
-- import_finish utgångna erbjudanden. Högst 500 per sort och körning;
-- import_runs.changed_values räknar alla ändrade värden.

create or replace function private.log_change(p_run uuid, p_product uuid, p_field text, p_old jsonb, p_new jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_n integer;
  v_source uuid;
begin
  update public.import_runs set changed_values = changed_values + 1 where id = p_run
  returning changed_values into v_n;
  if v_n > 500 then
    return;
  end if;
  -- Källan som vinner fältet nu (lås och seed har ingen källa).
  select x.source_id into v_source from public.product_field_sources x
  where x.product_id = p_product and x.field = p_field
    and x.value <> 'null'::jsonb and (p_field <> 'images' or jsonb_array_length(x.value) > 0)
  order by x.rank, x.first_seen_at, x.id limit 1;
  insert into public.import_run_events (run_id, kind, product_id, source_id, field, old_value, new_value)
  values (p_run, 'changed', p_product, v_source, p_field, p_old, p_new);
end;
$$;
revoke all on function private.log_change(uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;

drop function private.recompute_fields(uuid, uuid, boolean);
create function private.recompute_fields(
  p_product uuid, p_queue_source uuid default null, p_images boolean default true, p_run uuid default null
)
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
  v_before jsonb;
  v_after jsonb;
  v_log boolean := false;
begin
  -- Händelser (brief 102): bara i en körning, och inte för en produkt som
  -- körningen själv skapade (den syns som ny produkt).
  if p_run is not null and not exists (
    select 1 from public.import_run_events e
    where e.run_id = p_run and e.kind = 'new_product' and e.product_id = p_product
  ) then
    v_log := true;
    select to_jsonb(p) into v_before from public.products p where p.id = p_product;
  end if;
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

  if v_log then
    select to_jsonb(p) into v_after from public.products p where p.id = p_product;
    foreach f in array array['name', 'description', 'material', 'country_of_origin', 'category_id', 'style_id', 'gender', 'sustainability_score'] loop
      if (v_before->f) is distinct from (v_after->f) then
        perform private.log_change(p_run, p_product, f, v_before->f, v_after->f);
      end if;
    end loop;
  end if;

  -- Bilderna (bara källor med bildadresser; seedens lokala filer har ingen rad).
  -- p_images = false vid sammanslagning och delning: bilderna flyttas där för sig.
  if not p_images then return; end if;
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
      if v_log and v_current <> '[]'::jsonb then
        perform private.log_change(p_run, p_product, 'images',
          to_jsonb(jsonb_array_length(v_current)), to_jsonb(jsonb_array_length(v)));
      end if;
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
revoke all on function private.recompute_fields(uuid, uuid, boolean, uuid) from public, anon, authenticated;

create or replace function public.import_apply(p_run uuid, p_rows jsonb)
returns void
language plpgsql
security definer
set search_path = ''
set statement_timeout = '120s'
as $$
declare
  v_source uuid;
  v_org uuid;
  v_images integer;
  r jsonb;
  v_brand uuid;
  v_product uuid;
  v_variant uuid;
  v_offer uuid;
  v_new_products integer := 0;
  v_new_offers integer := 0;
  v_updated integer := 0;
  v_queue integer := 0;
  v_size text;
  v_color text;
  v_gtin text;
  v_mpn text;
  v_price integer;
  v_original integer;
  v_img text;
  v_pos integer;
  v_initial boolean;
  v_sibling uuid;
  v_model uuid;
  v_candidate uuid;
  v_score numeric;
  v_kind text;
  v_basis jsonb;
  v_started timestamptz;
  v_owner boolean;
  v_fkind text;
  v_frank smallint;
  v_imgs jsonb;
begin
  select r2.source_id, s.organization_id, coalesce((s.selection->>'images_per_product')::integer, 2)
  into v_source, v_org, v_images
  from public.import_runs r2 join public.sources s on s.id = r2.source_id
  where r2.id = p_run;
  select started_at into v_started from public.import_runs where id = p_run;
  -- Första inläsningen från källan (brief 95): produkterna blir inte Nyhet.
  v_initial := not exists (
    select 1 from public.import_runs x where x.source_id = v_source and x.status = 'succeeded' and x.id <> p_run
  );

  for r in select * from jsonb_array_elements(p_rows) loop
    v_size := nullif(r->>'size', '');
    v_color := nullif(r->>'color', '');
    v_gtin := nullif(r->>'gtin', '');
    v_mpn := nullif(r->>'mpn', '');
    v_price := (r->>'price_minor')::integer;
    v_original := nullif(r->>'original_price_minor', '')::integer;
    if v_original is not null and v_original <= v_price then
      v_original := null;
    end if;
    v_product := null;
    v_variant := null;
    v_offer := null;
    v_sibling := null;
    v_model := null;
    v_candidate := null;

    -- Varumärke: namn eller alias (gemener, utan mellanslag), annars ett oägt.
    select b.id into v_brand from public.brands b
    where private.brand_key(b.name) = private.brand_key(r->>'brand')
       or private.brand_key(r->>'brand') = any (select private.brand_key(a) from unnest(b.aliases) a)
    limit 1;
    if v_brand is null then
      insert into public.brands (slug, name)
      values (private.free_slug(nullif(r->>'brand_slug', ''), 'brands'), r->>'brand')
      returning id into v_brand;
    end if;

    -- Regel 1.
    select o.id, o.product_id, o.variant_id into v_offer, v_product, v_variant
    from public.offers o where o.source_id = v_source and o.seller_item_id = r->>'seller_item_id';

    -- Regel 2.
    if v_product is null and v_gtin is not null then
      select v.product_id, v.id into v_product, v_variant from public.variants v where v.ean = v_gtin;
    end if;

    -- Regel 3.
    if v_product is null and v_mpn is not null then
      select v.product_id, v.id into v_product, v_variant
      from public.variants v join public.products p on p.id = v.product_id
      where v.mpn = v_mpn and p.brand_id = v_brand
      limit 1;
    end if;

    -- Regel 4.
    if v_product is null then
      select ps.product_id into v_product
      from public.product_sources ps where ps.source_id = v_source and ps.source_group_id = r->>'group_id';
    end if;

    -- Regel 4b (brief 99): samma källa, samma varumärke och samma namn, men den
    -- nya färgen finns inte på produkten → ny produkt i samma modell. Ingen kö.
    if v_product is null and v_color is not null then
      select p.id, p.model_id into v_sibling, v_model
      from public.products p
      join public.product_sources ps on ps.product_id = p.id and ps.source_id = v_source
      where p.status = 'active' and p.brand_id = v_brand and lower(p.name) = lower(r->>'name')
        and not exists (select 1 from public.variants v where v.product_id = p.id and v.color = v_color)
      order by p.created_at
      limit 1;
      if v_sibling is not null and v_model is null then
        insert into public.product_models (brand_id, name, link) values (v_brand, r->>'name', 'auto')
        returning id into v_model;
        update public.products set model_id = v_model where id = v_sibling;
      end if;
    end if;

    -- Regel 5 (ny produkt) och regel 6 (förslag i kön, se nedan).
    if v_product is null then
      insert into public.products (slug, name, brand_id, category_id, description, material, first_seen_at, initial_load, model_id)
      values (
        private.free_slug(r->>'slug_base', 'products'),
        r->>'name',
        v_brand,
        (r->>'category_id')::uuid,
        nullif(r->>'description', ''),
        nullif(r->>'material', ''),
        now(),
        v_initial,
        v_model
      )
      returning id into v_product;
      v_new_products := v_new_products + 1;
      -- Händelse (brief 102), högst 500 per körning.
      if (select count(*) from public.import_run_events e where e.run_id = p_run and e.kind = 'new_product') < 500 then
        insert into public.import_run_events (run_id, kind, product_id, source_id)
        values (p_run, 'new_product', v_product, v_source);
      end if;

      -- Regel 6 (brief 99): ingen träff ovan, och samma varumärke finns från en
      -- annan källa med ett liknande namn → produkten syns direkt, plus ett
      -- förslag för den bästa kandidaten. Ett par som redan föreslagits eller
      -- beslutats föreslås inte igen (unikt par).
      if v_sibling is null then
        select c.id, s.score, s.kind, s.basis into v_candidate, v_score, v_kind, v_basis
        from public.products c
        cross join lateral private.match_score(c.id, r->>'name', (r->>'category_id')::uuid, v_price, v_color) s
        where c.brand_id = v_brand and c.status = 'active' and c.id <> v_product
          and not exists (select 1 from public.product_sources ps where ps.product_id = c.id and ps.source_id = v_source)
          -- Bara kandidater som säljs av en synlig organisation (fynd i brief 99).
          and exists (
            select 1 from public.offers o join public.organizations org on org.id = o.seller_organization_id
            where o.product_id = c.id and o.status = 'active' and org.status = 'active'
          )
          -- Beslutet är regeln: ingen kandidat som redan föreslagits för samma rad i källan.
          and not exists (
            select 1 from public.match_suggestions m
            where m.candidate_id = c.id and m.source_id = v_source and m.source_group_id = r->>'group_id'
          )
          and extensions.similarity(private.match_name(c.name), private.match_name(r->>'name')) >= 0.5
        order by s.score desc, c.created_at
        limit 1;
        if v_candidate is not null then
          insert into public.match_suggestions (product_id, candidate_id, kind, score, basis, run_id, source_id, source_group_id)
          values (v_product, v_candidate, v_kind, v_score, v_basis, p_run, v_source, r->>'group_id')
          on conflict do nothing;
          if found then
            v_queue := v_queue + 1;
          end if;
        end if;
      end if;
      -- Bilderna köas av fältkällorna nedan (brief 101).
    end if;

    -- Gruppen från den här källan pekar på produkten (även vid regel 1–3).
    insert into public.product_sources (source_id, source_group_id, product_id)
    values (v_source, r->>'group_id', v_product)
    on conflict do nothing;

    -- Varianten: befintlig (regel 1–3), samma storlek och färg, eller ny.
    if v_variant is null then
      select v.id into v_variant from public.variants v
      where v.product_id = v_product and v.size is not distinct from v_size and v.color is not distinct from v_color;
    end if;
    if v_variant is null then
      insert into public.variants (product_id, size, color, ean, mpn)
      values (
        v_product, v_size, v_color,
        case when exists (select 1 from public.variants x where x.ean = v_gtin) then null else v_gtin end,
        v_mpn
      )
      returning id into v_variant;
    end if;

    -- Erbjudandet.
    if v_offer is not null then
      update public.offers set
        product_id = v_product,
        variant_id = v_variant,
        price_minor = v_price,
        original_price_minor = v_original,
        currency = coalesce(nullif(r->>'currency', ''), 'SEK'),
        stock = 'in_stock',
        shipping = nullif(r->>'shipping', ''),
        url = r->>'url',
        merchant_url = nullif(r->>'merchant_url', ''),
        last_seen_at = now(),
        status = 'active'
      where id = v_offer;
      v_updated := v_updated + 1;
    else
      insert into public.offers (
        product_id, variant_id, seller_organization_id, seller_item_id, source_id, condition_type,
        price_minor, original_price_minor, currency, stock, shipping, url, merchant_url, last_seen_at, status
      ) values (
        v_product, v_variant, v_org, r->>'seller_item_id', v_source, 'new',
        v_price, v_original, coalesce(nullif(r->>'currency', ''), 'SEK'), 'in_stock',
        nullif(r->>'shipping', ''), r->>'url', nullif(r->>'merchant_url', ''), now(), 'active'
      );
      v_new_offers := v_new_offers + 1;
    end if;

    -- Fältkällor (brief 101): radens produktvärden är källans bidrag. Ägaren
    -- (källans organisation äger varumärket) har rang 2, övriga rang 4.
    -- Hållbarhetsindex bara från ägaren. Därefter räknas produkten om.
    select b.owner_organization_id = v_org into v_owner
    from public.products p join public.brands b on b.id = p.brand_id where p.id = v_product;
    v_owner := coalesce(v_owner, false);
    v_fkind := case when v_owner then 'owner' else 'retailer' end;
    v_frank := case when v_owner then 2 else 4 end;
    perform private.contribute(v_product, v_source, v_fkind, v_frank, 'name', to_jsonb(nullif(r->>'name', '')));
    perform private.contribute(v_product, v_source, v_fkind, v_frank, 'description', to_jsonb(nullif(r->>'description', '')));
    perform private.contribute(v_product, v_source, v_fkind, v_frank, 'material', to_jsonb(nullif(r->>'material', '')));
    perform private.contribute(v_product, v_source, v_fkind, v_frank, 'category_id', to_jsonb(nullif(r->>'category_id', '')));
    if v_owner then
      perform private.contribute(v_product, v_source, v_fkind, v_frank, 'sustainability_score',
        case when nullif(r->>'sustainability_score', '') is not null then to_jsonb((r->>'sustainability_score')::numeric) end);
    end if;
    -- Bilderna från källans första rad för produkten i körningen (flera
    -- storlekar har en rad var), de första images_per_product.
    if not exists (
      select 1 from public.product_field_sources x
      where x.product_id = v_product and x.field = 'images' and x.source_id = v_source and x.updated_at >= v_started
    ) then
      select coalesce(jsonb_agg(u order by n), '[]') into v_imgs
      from jsonb_array_elements_text(coalesce(r->'images', '[]')) with ordinality as e(u, n) where n <= v_images;
      perform private.contribute(v_product, v_source, v_fkind, v_frank, 'images', v_imgs);
      update public.product_field_sources set updated_at = now()
      where product_id = v_product and field = 'images' and source_id = v_source;
    end if;
    perform private.recompute_fields(v_product, v_source, true, p_run);
  end loop;

  update public.import_runs set
    new_products = new_products + v_new_products,
    new_offers = new_offers + v_new_offers,
    updated_offers = updated_offers + v_updated,
    would_queue = would_queue + v_queue
  where id = p_run;
end;
$$;

create or replace function public.import_finish(p_run uuid)
returns integer
language plpgsql
security definer
set search_path = ''
set statement_timeout = '120s'
as $$
declare
  v_source uuid;
  v_started timestamptz;
  v_expired integer;
  v_product uuid;
begin
  select source_id, started_at into v_source, v_started from public.import_runs where id = p_run;
  with gone as (
    update public.offers set status = 'expired'
    where source_id = v_source and status = 'active' and last_seen_at < v_started
    returning id, product_id
  ), logged as (
    -- Händelser (brief 102), högst 500 per körning.
    insert into public.import_run_events (run_id, kind, product_id, offer_id, source_id)
    select p_run, 'expired', g.product_id, g.id, v_source from (select * from gone order by id limit 500) g
    returning 1
  )
  select count(*) into v_expired from gone;
  update public.import_runs set expired_offers = v_expired where id = p_run;
  -- Fältkällor (brief 101): produkter som källan inte längre levererar (inga
  -- aktiva erbjudanden från den) tappar källans bidrag och faller tillbaka
  -- till nästa källa.
  for v_product in
    select o.product_id from public.offers o where o.source_id = v_source
    group by o.product_id having bool_and(o.status <> 'active')
  loop
    if exists (select 1 from public.product_field_sources f where f.product_id = v_product and f.source_id = v_source) then
      delete from public.product_field_sources where product_id = v_product and source_id = v_source;
      delete from public.field_lock_deviations where product_id = v_product and source_id = v_source;
      perform private.recompute_fields(v_product, v_source, true, p_run);
    end if;
  end loop;
  update public.sources set last_run_at = now() where id = v_source;
  delete from public.import_staging where run_id = p_run;
  -- Listmotorns förberäkning (brief 95).
  perform public.refresh_product_list();
  return v_expired;
end;
$$;

revoke all on function public.import_apply(uuid, jsonb), public.import_finish(uuid) from public, anon, authenticated;
grant execute on function public.import_apply(uuid, jsonb), public.import_finish(uuid) to service_role;
