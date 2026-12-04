-- Brief 105 (steg E3): köpen från Awin.
--
-- Edge Function `awin-sync` hämtar Kroonas transaktioner från Awins Publisher API
-- var sjätte timme (pg_cron + pg_net) och skickar dem en och en till
-- public.network_transaction_upsert(). Funktionen sparar transaktionen i
-- network_transactions, matchar clickref mot klickloggen och skapar eller
-- uppdaterar köpet i conversions med channel = 'network'.
--
-- Beslut 1c punkt 6 och 9 (fas05-datamodell): Awin avgör attributionen och
-- Kroona avvisar inget köp från nätverket. Statusen och provisionen är Awins.
-- Köp utan Kroona-klick (ingen eller okänd clickref, eller klick hos en annan
-- säljare) sparas ändå, märkta i match_status.
--
-- Direktspåret (brief 104) är oförändrat: samma regler, samma statusbyten.

create extension if not exists pg_net;

-- ---------------------------------------------------------------------------
-- Transaktionerna som nätverket rapporterar, en rad per transaktion.
-- ---------------------------------------------------------------------------
create table public.network_transactions (
  id uuid primary key default gen_random_uuid(),
  network text not null check (network ~ '^[a-z][a-z0-9_-]{1,30}$'),
  transaction_id text not null check (length(transaction_id) between 1 and 100),
  advertiser_id text check (length(advertiser_id) between 1 and 100),
  -- Källan och säljaren avgörs av advertiser_id mot sources.program_id. Null = okänd annonsör.
  source_id uuid references public.sources (id) on delete set null,
  seller_organization_id uuid references public.organizations (id) on delete restrict,
  click_ref text check (length(click_ref) between 1 and 250),
  network_status text check (network_status in ('pending', 'approved', 'declined', 'deleted')),
  paid_to_publisher boolean,
  -- Awins belopp i ören. Kan vara negativa (justeringar); sådana blir inget köp.
  sale_amount_minor bigint,
  commission_minor bigint,
  currency text check (currency ~ '^[A-Z]{3}$'),
  transaction_date timestamptz,
  validation_date timestamptz,
  amended boolean,
  -- Satt när Awins svar saknade ett obligatoriskt fält ("okänt format: <fält>").
  -- Övriga fält står då kvar från förra lyckade hämtningen, eller är null.
  format_error text,
  raw jsonb not null,
  first_seen_at timestamptz not null default now(),
  last_synced_at timestamptz not null default now(),
  conversion_id uuid,
  unique (network, transaction_id),
  check (
    format_error is not null
    or (advertiser_id is not null and network_status is not null and paid_to_publisher is not null
        and sale_amount_minor is not null and commission_minor is not null and currency is not null
        and transaction_date is not null and amended is not null)
  )
);

comment on table public.network_transactions is
  'Transaktioner från nätverk (brief 105, Awin). Skrivs bara av network_transaction_upsert. raw = Awins svar för raden.';

create index network_transactions_source_id_idx on public.network_transactions (source_id);
create index network_transactions_seller_idx on public.network_transactions (seller_organization_id);
create index network_transactions_conversion_id_idx on public.network_transactions (conversion_id);
create index network_transactions_last_synced_idx on public.network_transactions (last_synced_at desc);

alter table public.network_transactions enable row level security;
revoke all on public.network_transactions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- En rad per körning av awin-sync. Läses av portalen i E4.
-- ---------------------------------------------------------------------------
create table public.network_sync_runs (
  id uuid primary key default gen_random_uuid(),
  network text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- [{ dateType, startDate, endDate, fetched }]
  windows jsonb not null default '[]'::jsonb,
  fetched_count integer not null default 0,
  new_count integer not null default 0,
  changed_count integer not null default 0,
  unchanged_count integer not null default 0,
  unknown_advertiser_count integer not null default 0,
  failed_count integer not null default 0,
  -- Fel som stoppade körningen (t.ex. "Awin-token ogiltig eller utgången").
  error text,
  -- Fel per transaktion: [{ transaction_id, error }]
  errors jsonb not null default '[]'::jsonb
);

comment on table public.network_sync_runs is
  'Körningar av awin-sync (brief 105). error = körningen stoppades; errors = enskilda transaktioner.';

create index network_sync_runs_started_at_idx on public.network_sync_runs (started_at desc);

alter table public.network_sync_runs enable row level security;
revoke all on public.network_sync_runs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- conversions tar emot köp via nätverk
-- ---------------------------------------------------------------------------
alter table public.conversions
  alter column click_id drop not null,
  alter column commission_rate drop not null,
  alter column return_period_ends_at drop not null,
  add column network_transaction_id uuid unique references public.network_transactions (id) on delete restrict,
  add column match_status text check (match_status in (
    'matched', 'no_clickref', 'unknown_clickref', 'wrong_organization', 'click_expired'
  ));

alter table public.network_transactions
  add constraint network_transactions_conversion_id_fkey
  foreign key (conversion_id) references public.conversions (id) on delete set null;

comment on column public.conversions.match_status is
  'Bara nätverk (brief 105): hur clickref matchade klickloggen. Bara matched och click_expired är Kroona-klick.';
comment on column public.conversions.commission_rate is
  'Direkt: satsen från avtalet vid köpet. Nätverk: null (provisionen är nätverkets belopp).';

alter table public.conversions drop constraint conversions_currency_check;
alter table public.conversions add constraint conversions_currency_check check (
  (channel = 'direct' and currency = 'SEK') or (channel = 'network' and currency ~ '^[A-Z]{3}$')
);

-- Direkt: klick, sats och returperiod krävs, inget nätverksfält.
-- Nätverk: ingen sats eller returperiod, transaktion och match_status krävs.
alter table public.conversions add constraint conversions_channel_fields_check check (
  (channel = 'direct' and click_id is not null and commission_rate is not null
   and return_period_ends_at is not null and match_status is null and network_transaction_id is null)
  or
  (channel = 'network' and commission_rate is null and return_period_ends_at is null
   and match_status is not null and network_transaction_id is not null)
);

-- Triggern: provisionen räknas bara för direkt (nätverkets belopp står kvar).
-- Statusbyten:
--   direkt:  pending → confirmed | cancelled, confirmed → paid (som brief 104)
--   nätverk: följer Awin. pending → confirmed | cancelled | paid,
--            confirmed → pending | cancelled | paid, cancelled → pending | confirmed.
--            paid är slutstatus.
create or replace function private.conversions_before()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.channel is distinct from old.channel then
      raise exception 'Köpets kanal kan inte ändras' using errcode = '23514';
    end if;
    if new.commission_rate is distinct from old.commission_rate then
      raise exception 'Köpets provisionssats kan inte ändras' using errcode = '23514';
    end if;
    if new.status is distinct from old.status and not (
      case new.channel
        when 'direct' then
          (old.status = 'pending' and new.status in ('confirmed', 'cancelled'))
          or (old.status = 'confirmed' and new.status = 'paid')
        else
          (old.status = 'pending' and new.status in ('confirmed', 'cancelled', 'paid'))
          or (old.status = 'confirmed' and new.status in ('pending', 'cancelled', 'paid'))
          or (old.status = 'cancelled' and new.status in ('pending', 'confirmed'))
      end
    ) then
      raise exception 'Statusbytet % → % är inte tillåtet (%)', old.status, new.status, new.channel
        using errcode = '23514';
    end if;
    new.updated_at := now();
  end if;
  if new.channel = 'direct' then
    new.commission_minor := round((new.value_minor - new.returned_minor) * new.commission_rate)::bigint;
  end if;
  return new;
end;
$$;

-- Direktspårets automatik och adminsteg rör bara direktköp. Nätverkets status kommer från nätverket.
create or replace function private.conversions_confirm_due(p_actor text default 'cron')
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.set_change(p_actor, 'Returperioden har gått ut');
  update public.conversions
  set status = 'confirmed'
  where status = 'pending' and channel = 'direct' and return_period_ends_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.admin_conversions_mark_paid(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.require_kroona_admin();
  perform private.set_change(private.admin_actor(), 'Markerad som betald');
  update public.conversions set status = 'paid'
  where id = any (p_ids) and status = 'confirmed' and channel = 'direct';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.admin_conversion_end_return_period(p_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_at timestamptz;
begin
  perform private.require_kroona_admin();
  update public.conversions set return_period_ends_at = now()
  where id = p_id and status = 'pending' and channel = 'direct'
  returning return_period_ends_at into v_at;
  if v_at is null then
    raise exception 'Hittar inget direktköp som är pending med id %', p_id using errcode = 'P0002';
  end if;
  insert into public.conversion_status_history (conversion_id, from_status, to_status, reason, actor)
  values (p_id, 'pending', 'pending', 'Returperiodens slut satt till nu', private.admin_actor());
  return v_at;
end;
$$;

create or replace function public.admin_conversions(p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
    from (
      select c.id, c.order_id, c.click_id, c.seller_organization_id, o.name as seller_name, c.user_id,
             c.value_minor, c.shipping_minor, c.currency, c.commission_rate, c.commission_minor,
             c.returned_minor, c.status, c.return_period_ends_at, c.channel, c.match_status,
             c.network_transaction_id, c.created_at, c.updated_at
      from public.conversions c
      join public.organizations o on o.id = c.seller_organization_id
      order by c.created_at desc
      limit greatest(1, least(coalesce(p_limit, 100), 500))
    ) x
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Hjälpfunktioner för kroppen från awin-sync (map.ts)
-- ---------------------------------------------------------------------------

-- Ett heltal i ören, även negativt (justeringar). Annars null.
create or replace function private.signed_minor(p_value jsonb)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(p_value) = 'number'
      and (p_value::text)::numeric = trunc((p_value::text)::numeric)
      and abs((p_value::text)::numeric) <= 100000000000
    then (p_value::text)::numeric::bigint
  end;
$$;

-- En tidpunkt (ISO 8601 med tidszon), annars null.
create or replace function private.payload_timestamptz(p_value jsonb)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  if jsonb_typeof(p_value) is distinct from 'string'
     or (p_value #>> '{}') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$' then
    return null;
  end if;
  return (p_value #>> '{}')::timestamptz;
exception when others then
  return null;
end;
$$;

-- Nätverkets status → Kroonas (beslut 1c punkt 6).
create or replace function private.network_kroona_status(p_status text, p_paid boolean)
returns public.conversion_status
language sql
immutable
set search_path = ''
as $$
  select case
    when p_status in ('declined', 'deleted') then 'cancelled'
    when p_status = 'approved' and p_paid then 'paid'
    when p_status = 'approved' then 'confirmed'
    else 'pending'
  end::public.conversion_status;
$$;

-- ---------------------------------------------------------------------------
-- En transaktion in. Bara service role (Edge Function awin-sync).
--
-- Kroppen (från map.ts):
--   { transaction_id, advertiser_id, click_ref, network_status, paid_to_publisher,
--     sale_amount_minor, commission_minor, currency, transaction_date,
--     validation_date, amended, raw }
-- eller, när Awins svar hade okänt format:
--   { transaction_id, advertiser_id?, format_error, raw }
--
-- Svar: { result, conversion_id, status, match_status } där result är
--   new | changed | unchanged | unknown_advertiser | invalid_amount | paid_conflict | format_error
-- Ogiltig kropp ger ett undantag (22023).
-- ---------------------------------------------------------------------------
create or replace function public.network_transaction_upsert(p_network text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx_id text;
  v_format_error text;
  v_raw jsonb;
  v_adv text;
  v_status text;
  v_paid boolean;
  v_sale bigint;
  v_comm bigint;
  v_currency text;
  v_tdate timestamptz;
  v_vdate timestamptz;
  v_amended boolean;
  v_click_ref text;
  v_missing text;
  v_existed boolean;
  v_nt public.network_transactions;
  v_source_id uuid;
  v_org uuid;
  v_click public.clicks;
  v_match text;
  v_click_id text;
  v_user uuid;
  v_kstatus public.conversion_status;
  v_conv public.conversions;
  v_reason text;
begin
  if p_network is null or p_network !~ '^[a-z][a-z0-9_-]{1,30}$' then
    raise exception 'Ogiltigt nätverk' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception 'Kroppen måste vara ett objekt' using errcode = '22023';
  end if;
  v_tx_id := private.payload_text(p_payload->'transaction_id');
  if v_tx_id is null or length(v_tx_id) > 100 then
    raise exception 'transaction_id saknas' using errcode = '22023';
  end if;
  v_raw := coalesce(p_payload->'raw', 'null'::jsonb);
  if octet_length(v_raw::text) > 50000 then
    v_raw := jsonb_build_object('truncated', true);
  end if;
  v_adv := private.payload_text(p_payload->'advertiser_id');

  -- Okänt format: bara raden (med felet), inget köp. Ett befintligt köp rörs inte.
  v_format_error := private.payload_text(p_payload->'format_error');
  if v_format_error is not null then
    insert into public.network_transactions (network, transaction_id, advertiser_id, format_error, raw)
    values (p_network, v_tx_id, v_adv, v_format_error, v_raw)
    on conflict (network, transaction_id) do update
      set format_error = excluded.format_error, raw = excluded.raw, last_synced_at = now()
    returning * into v_nt;
    return jsonb_build_object('result', 'format_error', 'error', v_format_error, 'conversion_id', v_nt.conversion_id);
  end if;

  v_status := p_payload->>'network_status';
  v_paid := case when jsonb_typeof(p_payload->'paid_to_publisher') = 'boolean' then (p_payload->'paid_to_publisher')::boolean end;
  v_sale := private.signed_minor(p_payload->'sale_amount_minor');
  v_comm := private.signed_minor(p_payload->'commission_minor');
  v_currency := p_payload->>'currency';
  v_tdate := private.payload_timestamptz(p_payload->'transaction_date');
  v_vdate := private.payload_timestamptz(p_payload->'validation_date');
  v_amended := case when jsonb_typeof(p_payload->'amended') = 'boolean' then (p_payload->'amended')::boolean end;
  v_click_ref := private.payload_text(p_payload->'click_ref');

  v_missing := case
    when v_adv is null then 'advertiser_id'
    when v_status is null or v_status not in ('pending', 'approved', 'declined', 'deleted') then 'network_status'
    when v_paid is null then 'paid_to_publisher'
    when v_sale is null then 'sale_amount_minor'
    when v_comm is null then 'commission_minor'
    when v_currency is null or v_currency !~ '^[A-Z]{3}$' then 'currency'
    when v_tdate is null then 'transaction_date'
    when (p_payload->'validation_date') is not null and jsonb_typeof(p_payload->'validation_date') <> 'null'
         and v_vdate is null then 'validation_date'
    when v_amended is null then 'amended'
  end;
  if v_missing is not null then
    raise exception 'Ogiltig transaktion: %', v_missing using errcode = '22023';
  end if;

  select s.id, s.organization_id into v_source_id, v_org
  from public.sources s
  where s.network = p_network and s.program_id = v_adv
  order by s.is_active desc, s.created_at
  limit 1;

  -- Raden sparas eller uppdateras och låses (en transaktion i taget).
  select exists (
    select 1 from public.network_transactions where network = p_network and transaction_id = v_tx_id
  ) into v_existed;
  insert into public.network_transactions (
    network, transaction_id, advertiser_id, source_id, seller_organization_id, click_ref, network_status,
    paid_to_publisher, sale_amount_minor, commission_minor, currency, transaction_date, validation_date,
    amended, format_error, raw
  ) values (
    p_network, v_tx_id, v_adv, v_source_id, v_org, v_click_ref, v_status,
    v_paid, v_sale, v_comm, v_currency, v_tdate, v_vdate,
    v_amended, null, v_raw
  )
  on conflict (network, transaction_id) do update set
    advertiser_id = excluded.advertiser_id, source_id = excluded.source_id,
    seller_organization_id = excluded.seller_organization_id, click_ref = excluded.click_ref,
    network_status = excluded.network_status, paid_to_publisher = excluded.paid_to_publisher,
    sale_amount_minor = excluded.sale_amount_minor, commission_minor = excluded.commission_minor,
    currency = excluded.currency, transaction_date = excluded.transaction_date,
    validation_date = excluded.validation_date, amended = excluded.amended,
    format_error = null, raw = excluded.raw, last_synced_at = now()
  returning * into v_nt;

  if v_org is null then
    return jsonb_build_object('result', 'unknown_advertiser', 'conversion_id', v_nt.conversion_id);
  end if;
  if v_sale < 0 or v_comm < 0 then
    return jsonb_build_object('result', 'invalid_amount', 'conversion_id', v_nt.conversion_id);
  end if;

  -- Klicket. Bara matched och click_expired är Kroona-klick (med click_id och user_id).
  if v_click_ref is null then
    v_match := 'no_clickref';
  else
    select * into v_click from public.clicks where click_id = v_click_ref;
    if not found then
      v_match := 'unknown_clickref';
    elsif v_click.seller_organization_id <> v_org then
      v_match := 'wrong_organization';
    elsif v_click.valid_until < v_tdate then
      v_match := 'click_expired';
    else
      v_match := 'matched';
    end if;
    if v_match in ('matched', 'click_expired') then
      v_click_id := v_click.click_id;
      v_user := v_click.user_id;
    end if;
  end if;

  v_kstatus := private.network_kroona_status(v_status, v_paid);
  v_reason := initcap(p_network) || ': ' || v_status || case when v_paid then ', utbetald' else '' end;

  select * into v_conv from public.conversions where network_transaction_id = v_nt.id for update;

  if not found then
    perform private.set_change(p_network, v_reason);
    insert into public.conversions (
      click_id, seller_organization_id, user_id, order_id, value_minor, shipping_minor, currency,
      commission_rate, commission_minor, status, return_period_ends_at, channel,
      network_transaction_id, match_status
    ) values (
      v_click_id, v_org, v_user, p_network || '-' || v_tx_id, v_sale, 0, v_currency,
      null, v_comm, v_kstatus, null, 'network',
      v_nt.id, v_match
    )
    returning * into v_conv;
    update public.network_transactions set conversion_id = v_conv.id where id = v_nt.id;
    return jsonb_build_object('result', 'new', 'conversion_id', v_conv.id, 'status', v_conv.status,
                              'match_status', v_conv.match_status, 'existed', v_existed);
  end if;

  -- Paid är slutstatus. Säger nätverket något annat behålls köpet som det är.
  if v_conv.status = 'paid' and v_kstatus <> 'paid' then
    return jsonb_build_object('result', 'paid_conflict', 'conversion_id', v_conv.id, 'status', v_conv.status,
                              'match_status', v_conv.match_status, 'network_status', v_status);
  end if;

  if v_conv.status = v_kstatus and v_conv.value_minor = v_sale and v_conv.commission_minor = v_comm
     and v_conv.currency = v_currency and v_conv.seller_organization_id = v_org
     and v_conv.click_id is not distinct from v_click_id and v_conv.match_status = v_match then
    return jsonb_build_object('result', 'unchanged', 'conversion_id', v_conv.id, 'status', v_conv.status,
                              'match_status', v_conv.match_status);
  end if;

  perform private.set_change(p_network, v_reason);
  update public.conversions set
    status = v_kstatus, value_minor = v_sale, commission_minor = v_comm, currency = v_currency,
    seller_organization_id = v_org, click_id = v_click_id,
    user_id = case when v_click_id is distinct from v_conv.click_id then v_user else user_id end,
    match_status = v_match
  where id = v_conv.id
  returning * into v_conv;
  return jsonb_build_object('result', 'changed', 'conversion_id', v_conv.id, 'status', v_conv.status,
                            'match_status', v_conv.match_status);
end;
$$;

-- ---------------------------------------------------------------------------
-- Schemat: pg_cron → pg_net → awin-sync. Adressen och hemligheten ligger i Vault
-- (project_url, awin_sync_secret) och läggs in utanför migrationen. Hemligheten
-- ger bara rätt att starta awin-sync.
-- ---------------------------------------------------------------------------
create or replace function private.network_sync_request()
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
  v_id bigint;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'awin_sync_secret';
  if v_url is null or v_secret is null then
    raise exception 'project_url eller awin_sync_secret saknas i Vault' using errcode = 'P0002';
  end if;
  select net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/awin-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-kroona-sync-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  ) into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_network_sync_now()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return private.network_sync_request();
end;
$$;

create or replace function public.admin_network_sync_runs(p_limit integer default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return coalesce((
    select jsonb_agg(row_to_json(r)::jsonb order by r.started_at desc)
    from (
      select * from public.network_sync_runs
      order by started_at desc
      limit greatest(1, least(coalesce(p_limit, 20), 200))
    ) r
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Rättigheter
-- ---------------------------------------------------------------------------
revoke all on function public.network_transaction_upsert(text, jsonb) from public, anon, authenticated;
grant execute on function public.network_transaction_upsert(text, jsonb) to service_role;

do $$
declare
  f text;
begin
  foreach f in array array['admin_network_sync_now()', 'admin_network_sync_runs(integer)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end;
$$;

revoke all on function private.signed_minor(jsonb), private.payload_timestamptz(jsonb),
  private.network_kroona_status(text, boolean), private.network_sync_request()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- pg_cron: var sjätte timme, minut 13.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from cron.job where jobname = 'awin-sync') then
    perform cron.unschedule('awin-sync');
  end if;
  perform cron.schedule('awin-sync', '13 */6 * * *', 'select private.network_sync_request()');
end;
$$;
