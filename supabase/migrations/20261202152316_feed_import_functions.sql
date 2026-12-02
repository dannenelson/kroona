-- Brief 94: inläsningens steg i databasen (fas05-datamodell 1b). Anropas bara
-- av Edge Function import-feed med service role: urval, matchning och
-- skrivning, avslut. Bilderna köas och hämtas i en egen fas.

-- Bilder som ska hämtas från butikens server och sparas i Storage. Raden tas
-- bort när bilden finns i product_images (source_url).
create table public.import_image_queue (
  product_id uuid not null references public.products (id) on delete cascade,
  position integer not null,
  source_url text not null,
  source_id uuid not null references public.sources (id) on delete cascade,
  primary key (product_id, position)
);
create index import_image_queue_source_id_idx on public.import_image_queue (source_id);
alter table public.import_image_queue enable row level security;
revoke all on public.import_image_queue from anon, authenticated;

-- Normaliserad nyckel för varumärken: gemener utan mellanslag.
create function private.brand_key(name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(coalesce(name, ''), '\s+', '', 'g'));
$$;

-- Ledig slug i en tabell: basen, annars basen-2, -3 …
create function private.free_slug(base text, tbl text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  candidate text := base;
  n integer := 1;
  taken boolean;
begin
  loop
    execute format('select exists (select 1 from public.%I where slug = $1)', tbl) into taken using candidate;
    exit when not taken;
    n := n + 1;
    candidate := base || '-' || n::text;
  end loop;
  return candidate;
end;
$$;

-- ---------------------------------------------------------------------------
-- Urval (steg 4): högst per_category grupper per Kroona-kategori.
-- Produkter som redan finns från källan och finns kvar i filen behåller sin
-- plats först. Resten fylls turvis över butikens kategoristigar och, inom en
-- stig, i ordning på grupp-id. Ingen slump. Alla varianter följer med.
-- ---------------------------------------------------------------------------
create function public.import_select(p_run uuid)
returns integer
language plpgsql
security definer
set search_path = ''
set statement_timeout = '120s'
as $$
declare
  v_source uuid;
  v_per integer;
  v_selected integer;
begin
  select r.source_id, (s.selection->>'per_category')::integer into v_source, v_per
  from public.import_runs r join public.sources s on s.id = r.source_id
  where r.id = p_run;

  if v_per is null then
    update public.import_staging set selected = true where run_id = p_run;
  else
    with groups as (
      -- En rad per grupp: kategori och stig från gruppens första rad.
      select distinct on (st.group_id) st.group_id, st.category_id, st.merchant_path,
        exists (
          select 1 from public.product_sources ps where ps.source_id = v_source and ps.source_group_id = st.group_id
        ) as existing
      from public.import_staging st
      where st.run_id = p_run
      order by st.group_id, st.line
    ),
    ranked as (
      select g.*,
        row_number() over (partition by g.category_id, g.merchant_path order by g.group_id) as rank_in_path
      from groups g
    ),
    ordered as (
      select r.group_id,
        row_number() over (
          partition by r.category_id
          order by (not r.existing), r.rank_in_path, r.merchant_path, r.group_id
        ) as place
      from ranked r
    )
    update public.import_staging st
    set selected = true
    from ordered o
    where st.run_id = p_run and st.group_id = o.group_id and o.place <= v_per;
  end if;

  select count(distinct group_id) into v_selected from public.import_staging where run_id = p_run and selected;
  -- Rader utanför urvalet räknas som överhoppade.
  update public.import_runs
  set skipped = skipped + (select count(*) from public.import_staging where run_id = p_run and not selected)
  where id = p_run;
  return v_selected;
end;
$$;

-- ---------------------------------------------------------------------------
-- Matchning och skrivning (steg 5–6) för en omgång normaliserade rader.
-- Regel 1: samma källa + säljar-id → uppdatera erbjudandet.
-- Regel 2: samma EAN på en variant → samma produkt.
-- Regel 3: varumärke + MPN (när MPN finns) → samma produkt.
-- Regel 4: grupp-id från samma källa → samma produkt.
-- Regel 5: ny produkt. Regel 6 (96) räknas bara: samma varumärke har redan en
-- produkt med samma namn.
-- ---------------------------------------------------------------------------
create function public.import_apply(p_run uuid, p_rows jsonb)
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
begin
  select r2.source_id, s.organization_id, coalesce((s.selection->>'images_per_product')::integer, 2)
  into v_source, v_org, v_images
  from public.import_runs r2 join public.sources s on s.id = r2.source_id
  where r2.id = p_run;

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

    -- Regel 5 (och räkningen för regel 6).
    if v_product is null then
      if exists (
        select 1 from public.products p where p.brand_id = v_brand and lower(p.name) = lower(r->>'name')
      ) then
        v_queue := v_queue + 1;
      end if;
      insert into public.products (slug, name, brand_id, category_id, description, material, first_seen_at)
      values (
        private.free_slug(r->>'slug_base', 'products'),
        r->>'name',
        v_brand,
        (r->>'category_id')::uuid,
        nullif(r->>'description', ''),
        nullif(r->>'material', ''),
        now()
      )
      returning id into v_product;
      v_new_products := v_new_products + 1;
      -- Bilderna köas (de första images_per_product i filens ordning).
      v_pos := 0;
      for v_img in select jsonb_array_elements_text(r->'images') loop
        exit when v_pos >= v_images;
        if not exists (select 1 from public.product_images i where i.source_url = v_img) then
          insert into public.import_image_queue (product_id, position, source_url, source_id)
          values (v_product, v_pos, v_img, v_source)
          on conflict do nothing;
        end if;
        v_pos := v_pos + 1;
      end loop;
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
  end loop;

  update public.import_runs set
    new_products = new_products + v_new_products,
    new_offers = new_offers + v_new_offers,
    updated_offers = updated_offers + v_updated,
    would_queue = would_queue + v_queue
  where id = p_run;
end;
$$;

-- ---------------------------------------------------------------------------
-- Avslut (steg 7–8): erbjudanden från källan som inte fanns i körningen blir
-- utgångna (inget raderas). Mellanlagringen töms.
-- ---------------------------------------------------------------------------
create function public.import_finish(p_run uuid)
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
begin
  select source_id, started_at into v_source, v_started from public.import_runs where id = p_run;
  with gone as (
    update public.offers set status = 'expired'
    where source_id = v_source and status = 'active' and last_seen_at < v_started
    returning 1
  )
  select count(*) into v_expired from gone;
  update public.import_runs set expired_offers = v_expired where id = p_run;
  update public.sources set last_run_at = now() where id = v_source;
  delete from public.import_staging where run_id = p_run;
  return v_expired;
end;
$$;

revoke all on function public.import_select(uuid), public.import_apply(uuid, jsonb), public.import_finish(uuid)
from public, anon, authenticated;
grant execute on function public.import_select(uuid), public.import_apply(uuid, jsonb), public.import_finish(uuid)
to service_role;
revoke all on function private.brand_key(text), private.free_slug(text, text) from public, anon, authenticated;
