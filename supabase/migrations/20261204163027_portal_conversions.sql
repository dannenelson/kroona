-- Brief 106 (steg E4): läsfunktioner för portalens Köp och provision.
--
-- Allt kräver Kroona-admin (eller service role eller en direkt anslutning) via
-- private.require_kroona_admin(), annars 42501. Funktionerna returnerar bara de
-- kolumner portalen visar: aldrig user_id, nyckelns hash eller key_prefix.
-- Inloggad eller gäst räknas fram ur auth.users.is_anonymous.
--
-- Sammanställningen (beslut Daniel 2026-12-04):
-- - Period: klick efter clicks.created_at, köp efter köpdatum
--   (conversions.created_at för direkt, Awins transaction_date för nätverk).
-- - Klick = alla klick i perioden (organisation och kanal filtrerar).
-- - Köp = alla köp i perioden, även Cancelled. Utan Kroona-klick = click_id är null.
-- - Konvertering = köp med Kroona-klick / klick i perioden (null utan klick).
-- - Ordervärde = summa (value_minor − returned_minor) för köp som inte är Cancelled.
-- - Provision per status = antal och summa commission_minor.
-- - Belopp per valuta.

-- ---------------------------------------------------------------------------
-- Hjälpare: köpen i en period med filter, med köpdatum. Bara för funktionerna nedan.
-- ---------------------------------------------------------------------------
create or replace function private.conversions_in_period(p_days integer, p_organization uuid, p_channel text)
returns table (
  id uuid,
  purchased_at timestamptz,
  seller_organization_id uuid,
  order_id text,
  channel public.conversion_channel,
  click_id text,
  match_status text,
  value_minor bigint,
  returned_minor bigint,
  commission_minor bigint,
  currency text,
  status public.conversion_status
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_channel is not null and p_channel not in ('direct', 'network') then
    raise exception 'Okänd kanal: %', p_channel using errcode = '22023';
  end if;
  return query
  select c.id,
         case when c.channel = 'network' then coalesce(nt.transaction_date, c.created_at) else c.created_at end,
         c.seller_organization_id, c.order_id, c.channel, c.click_id, c.match_status,
         c.value_minor, c.returned_minor, c.commission_minor, c.currency, c.status
  from public.conversions c
  left join public.network_transactions nt on nt.id = c.network_transaction_id
  where (p_organization is null or c.seller_organization_id = p_organization)
    and (p_channel is null or c.channel::text = p_channel)
    and case when c.channel = 'network' then coalesce(nt.transaction_date, c.created_at) else c.created_at end
        >= now() - make_interval(days => private.period_days(p_days));
end;
$$;

-- Perioden i dagar: 1–366, standard 30.
create or replace function private.period_days(p_days integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select greatest(1, least(coalesce(p_days, 30), 366));
$$;

-- ---------------------------------------------------------------------------
-- Sammanställningen
-- ---------------------------------------------------------------------------
create or replace function public.admin_conversion_summary(
  p_days integer default 30, p_organization uuid default null, p_channel text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_clicks bigint;
  v_with bigint;
  v_without bigint;
begin
  perform private.require_kroona_admin();

  select count(*) into v_clicks
  from public.clicks k
  where k.created_at >= now() - make_interval(days => private.period_days(p_days))
    and (p_organization is null or k.seller_organization_id = p_organization)
    and (p_channel is null or k.channel::text = p_channel);

  select count(*) filter (where x.click_id is not null), count(*) filter (where x.click_id is null)
  into v_with, v_without
  from private.conversions_in_period(p_days, p_organization, p_channel) x;

  return jsonb_build_object(
    'days', private.period_days(p_days),
    'clicks', v_clicks,
    'with_click', v_with,
    'without_click', v_without,
    'conversion_rate', case when v_clicks > 0 then round(v_with::numeric / v_clicks, 4) end,
    'value', coalesce((
      select jsonb_agg(jsonb_build_object('currency', v.currency, 'minor', v.minor) order by v.currency)
      from (
        select x.currency, sum(x.value_minor - x.returned_minor) as minor
        from private.conversions_in_period(p_days, p_organization, p_channel) x
        where x.status <> 'cancelled'
        group by x.currency
      ) v
    ), '[]'::jsonb),
    'commission', coalesce((
      select jsonb_agg(jsonb_build_object('status', s.status, 'currency', s.currency, 'count', s.n, 'minor', s.minor)
                       order by s.status, s.currency)
      from (
        select x.status, x.currency, count(*) as n, sum(x.commission_minor) as minor
        from private.conversions_in_period(p_days, p_organization, p_channel) x
        group by x.status, x.currency
      ) s
    ), '[]'::jsonb),
    'currencies', coalesce((
      select jsonb_agg(distinct x.currency) from private.conversions_in_period(p_days, p_organization, p_channel) x
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Köpen med filter och sidvisning. admin_conversions(integer) finns kvar.
-- p_click: 'with' (Kroona-klick), 'without' eller null.
-- Sidvisning med offset: köpen är få (en period på högst 366 dagar), och
-- sorteringen är på det framräknade köpdatumet.
-- ---------------------------------------------------------------------------
create or replace function public.admin_conversions_list(
  p_days integer default 30, p_organization uuid default null, p_channel text default null,
  p_status text default null, p_click text default null, p_limit integer default 50, p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status public.conversion_status;
begin
  perform private.require_kroona_admin();
  if p_click is not null and p_click not in ('with', 'without') then
    raise exception 'p_click är with, without eller null' using errcode = '22023';
  end if;
  v_status := p_status::public.conversion_status;

  return (
    with f as (
      select x.* from private.conversions_in_period(p_days, p_organization, p_channel) x
      where (v_status is null or x.status = v_status)
        and (p_click is null or (p_click = 'with') = (x.click_id is not null))
    )
    select jsonb_build_object(
      'total', (select count(*) from f),
      'rows', coalesce((
        select jsonb_agg(row_to_json(r)::jsonb order by r.purchased_at desc, r.id)
        from (
          select f.id, f.purchased_at, f.order_id, o.name as seller_name, f.seller_organization_id, f.channel,
                 f.click_id is not null as has_click, f.match_status, f.value_minor, f.returned_minor,
                 f.commission_minor, f.currency, f.status
          from f join public.organizations o on o.id = f.seller_organization_id
          order by f.purchased_at desc, f.id
          limit greatest(1, least(coalesce(p_limit, 50), 200))
          offset greatest(0, coalesce(p_offset, 0))
        ) r
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Ett köp. Ersätter brief 104:s version: user_id försvinner (inloggad eller gäst
-- i stället), och klickets produkt och adress, testflaggan och Awins
-- transaktion läggs till. history, returns och click.click_id är oförändrade.
-- ---------------------------------------------------------------------------
create or replace function public.admin_conversion(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return (
    select jsonb_build_object(
      'id', c.id, 'order_id', c.order_id, 'click_id', c.click_id,
      'seller_organization_id', c.seller_organization_id, 'seller_name', o.name,
      'is_test', coalesce(a.is_test, false),
      'value_minor', c.value_minor, 'shipping_minor', c.shipping_minor, 'returned_minor', c.returned_minor,
      'currency', c.currency, 'commission_rate', c.commission_rate, 'commission_minor', c.commission_minor,
      'status', c.status, 'return_period_ends_at', c.return_period_ends_at, 'channel', c.channel,
      'match_status', c.match_status,
      'purchased_at', case when c.channel = 'network' then coalesce(nt.transaction_date, c.created_at) else c.created_at end,
      'created_at', c.created_at, 'updated_at', c.updated_at,
      'logged_in', coalesce(not cu.is_anonymous, false),
      'history', coalesce((
        select jsonb_agg(jsonb_build_object('from', h.from_status, 'to', h.to_status, 'reason', h.reason,
                                            'actor', h.actor, 'at', h.created_at) order by h.created_at, h.id)
        from public.conversion_status_history h where h.conversion_id = c.id), '[]'::jsonb),
      'returns', coalesce((
        select jsonb_agg(jsonb_build_object('return_id', r.return_id, 'amount_minor', r.amount_minor,
                                            'at', r.created_at) order by r.created_at)
        from public.conversion_returns r where r.conversion_id = c.id), '[]'::jsonb),
      'click', (
        select jsonb_build_object(
          'click_id', k.click_id, 'origin', k.origin, 'channel', k.channel, 'target_url', k.target_url,
          'created_at', k.created_at, 'valid_until', k.valid_until,
          'product_name', p.name, 'product_slug', p.slug,
          'logged_in', coalesce(not ku.is_anonymous, false))
        from public.clicks k
        left join public.products p on p.id = k.product_id
        left join auth.users ku on ku.id = k.user_id
        where k.click_id = c.click_id),
      'network', case when nt.id is not null then jsonb_build_object(
        'network', nt.network, 'transaction_id', nt.transaction_id, 'advertiser_id', nt.advertiser_id,
        'click_ref', nt.click_ref, 'status', nt.network_status, 'paid_to_publisher', nt.paid_to_publisher,
        'transaction_date', nt.transaction_date, 'validation_date', nt.validation_date,
        'amended', nt.amended, 'format_error', nt.format_error, 'last_synced_at', nt.last_synced_at,
        'raw', nt.raw) end
    )
    from public.conversions c
    join public.organizations o on o.id = c.seller_organization_id
    left join public.organization_agreements a on a.organization_id = c.seller_organization_id
    left join public.network_transactions nt on nt.id = c.network_transaction_id
    left join auth.users cu on cu.id = c.user_id
    where c.id = p_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Avvisade rapporter. Kroppen sparas utan nyckel (brief 104); över 2 kB visas
-- bara början.
-- ---------------------------------------------------------------------------
create or replace function public.admin_rejections(p_limit integer default 100, p_organization uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc, x.id)
    from (
      select r.id, r.created_at, r.organization_id, o.name as organization_name, r.endpoint, r.reason,
             case when octet_length(r.payload::text) > 2048
                  then jsonb_build_object('truncated', true, 'preview', left(r.payload::text, 2000))
                  else r.payload end as payload
      from public.conversion_rejections r
      left join public.organizations o on o.id = r.organization_id
      where p_organization is null or r.organization_id = p_organization
      order by r.created_at desc, r.id
      limit greatest(1, least(coalesce(p_limit, 100), 500))
    ) x
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Klicken, nyaste först. converted = ett köp har klicket som Kroona-klick.
-- ---------------------------------------------------------------------------
create or replace function public.admin_clicks(
  p_days integer default 30, p_organization uuid default null, p_channel text default null, p_limit integer default 200
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  if p_channel is not null and p_channel not in ('direct', 'network') then
    raise exception 'Okänd kanal: %', p_channel using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc, x.click_id)
    from (
      select k.click_id, k.created_at, k.seller_organization_id, o.name as seller_name,
             p.name as product_name, p.slug as product_slug, k.channel, k.origin,
             coalesce(not u.is_anonymous, false) as logged_in,
             exists (select 1 from public.conversions c where c.click_id = k.click_id) as converted
      from public.clicks k
      join public.organizations o on o.id = k.seller_organization_id
      left join public.products p on p.id = k.product_id
      left join auth.users u on u.id = k.user_id
      where k.created_at >= now() - make_interval(days => private.period_days(p_days))
        and (p_organization is null or k.seller_organization_id = p_organization)
        and (p_channel is null or k.channel::text = p_channel)
      order by k.created_at desc, k.click_id
      limit greatest(1, least(coalesce(p_limit, 200), 200))
    ) x
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Transaktionerna från nätverket, med problem:
--   format             Awins svar hade okänt format (format_error)
--   unknown_advertiser annonsören saknar källa hos Kroona
--   invalid_amount     negativt belopp eller provision (inget köp)
--   paid_conflict      köpet är Paid men nätverket säger något annat
-- ---------------------------------------------------------------------------
create or replace function public.admin_network_transactions(p_limit integer default 100, p_problems_only boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.last_synced_at desc, x.id)
    from (
      select * from (
        select nt.id, nt.network, nt.transaction_id, nt.advertiser_id, o.name as seller_name,
               nt.network_status, nt.paid_to_publisher, nt.sale_amount_minor, nt.commission_minor, nt.currency,
               nt.click_ref, nt.transaction_date, nt.last_synced_at, nt.format_error,
               c.id as conversion_id, c.order_id as conversion_order_id, c.status as conversion_status,
               case
                 when nt.format_error is not null then 'format'
                 when nt.seller_organization_id is null then 'unknown_advertiser'
                 when nt.sale_amount_minor < 0 or nt.commission_minor < 0 then 'invalid_amount'
                 when c.status = 'paid'
                      and private.network_kroona_status(nt.network_status, nt.paid_to_publisher) <> 'paid'
                   then 'paid_conflict'
               end as problem,
               nt.raw
        from public.network_transactions nt
        left join public.organizations o on o.id = nt.seller_organization_id
        left join public.conversions c on c.id = nt.conversion_id
      ) t
      where not coalesce(p_problems_only, false) or t.problem is not null
      order by t.last_synced_at desc, t.id
      limit greatest(1, least(coalesce(p_limit, 100), 500))
    ) x
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Organisationerna i filtret: avtal, nätverkskälla, eller klick och köp.
-- ---------------------------------------------------------------------------
create or replace function public.admin_conversion_organizations()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name,
                                        'channel', o.commercial_mode, 'is_test', coalesce(a.is_test, false))
                     order by o.name)
    from public.organizations o
    left join public.organization_agreements a on a.organization_id = o.id
    where a.organization_id is not null
       or exists (select 1 from public.sources s where s.organization_id = o.id and s.network is not null)
       or exists (select 1 from public.clicks k where k.seller_organization_id = o.id)
       or exists (select 1 from public.conversions c where c.seller_organization_id = o.id)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Rättigheter
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_conversion_summary(integer, uuid, text)',
    'admin_conversions_list(integer, uuid, text, text, text, integer, integer)',
    'admin_conversion(uuid)',
    'admin_rejections(integer, uuid)',
    'admin_clicks(integer, uuid, text, integer)',
    'admin_network_transactions(integer, boolean)',
    'admin_conversion_organizations()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end;
$$;

revoke all on function private.conversions_in_period(integer, uuid, text), private.period_days(integer)
  from public, anon, authenticated;
