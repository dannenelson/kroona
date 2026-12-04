-- Brief 104 (steg E2): köp, retur och provision mot direktbutiker (Testbutiken).
--
-- Flödet: klick (brief 103) → butiken rapporterar köpet till Edge Function
-- `conversion` med sin egen nyckel → public.conversion_report() sparar köpet som
-- pending → pg_cron flyttar det till confirmed när returperioden gått ut →
-- Kroona-admin markerar paid. Hel retur ger cancelled, delretur sänker
-- provisionen. Varje statusändring sparas i conversion_status_history.
--
-- Reglerna ligger här i databasen (inte i Edge Functionen), så att de finns på
-- ett ställe och går att prova i SQL. Allt går via funktioner: tabellerna har
-- RLS utan policyer och inga rättigheter för anon och authenticated.

-- ---------------------------------------------------------------------------
-- Kroona-admin (samma logik som private.require_match_admin, eget meddelande):
-- admin, service role eller en direkt anslutning (Studio, skripten).
-- ---------------------------------------------------------------------------
create or replace function private.require_kroona_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (auth.jwt() is null or auth.jwt()->>'role' = 'service_role' or private.is_kroona_admin()) then
    raise exception 'Bara Kroona-admin' using errcode = '42501';
  end if;
end;
$$;

-- Vem som gör en ändring, för historiken: admin:<user-id>, eller admin:service
-- för service role och direkt anslutning.
create or replace function private.admin_actor()
returns text
language sql
stable
set search_path = ''
as $$
  select 'admin:' || coalesce((select auth.uid())::text, 'service');
$$;

-- ---------------------------------------------------------------------------
-- Avtalet: provisionssats, returperiod och nyckel för konverterings-API:t.
-- organizations är läsbar för alla när organisationen är aktiv, så avtalet
-- ligger i en egen tabell som bara funktionerna når. Nyckeln sparas bara som
-- SHA-256; klartexten visas en gång av admin_agreement_new_key().
-- ---------------------------------------------------------------------------
create table public.organization_agreements (
  organization_id uuid primary key references public.organizations (id) on delete restrict,
  commission_rate numeric(5, 4) not null check (commission_rate >= 0 and commission_rate <= 1),
  return_period_days integer not null check (return_period_days between 1 and 365),
  -- Påhittad organisation: nyckeln får prefixet kr_test_ i stället för kr_live_.
  is_test boolean not null default false,
  key_hash bytea unique check (key_hash is null or octet_length(key_hash) = 32),
  key_prefix text,
  key_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.organization_agreements is
  'Avtal för direktrapportering (brief 104): provisionssats, returperiod och nyckelns hash. Bara via funktioner.';
comment on column public.organization_agreements.key_prefix is
  'Nyckelns början (t.ex. kr_test_3f9a), för felsökning. Inte hemlig.';

create trigger organization_agreements_touch before update on public.organization_agreements
for each row execute function private.touch_updated_at();

alter table public.organization_agreements enable row level security;
revoke all on public.organization_agreements from anon, authenticated;

-- Testbutiken: 10 %, 14 dagar. Testmärket och HomeRoom får ingen rad (HomeRoom via nätverket i E3).
insert into public.organization_agreements (organization_id, commission_rate, return_period_days, is_test)
select id, 0.10, 14, true from public.organizations where slug = 'testbutiken';

-- ---------------------------------------------------------------------------
-- Köpen
-- ---------------------------------------------------------------------------
create type public.conversion_status as enum ('pending', 'confirmed', 'cancelled', 'paid');
create type public.conversion_channel as enum ('direct', 'network');

create table public.conversions (
  id uuid primary key default gen_random_uuid(),
  click_id text not null references public.clicks (click_id) on delete restrict,
  seller_organization_id uuid not null references public.organizations (id) on delete restrict,
  user_id uuid references auth.users (id) on delete set null,
  order_id text not null check (length(order_id) between 1 and 200),
  -- Ordervärdet exkl. moms och frakt, i ören.
  value_minor bigint not null check (value_minor >= 0),
  -- Frakten exkl. moms, i ören. Sparas men räknas inte.
  shipping_minor bigint not null default 0 check (shipping_minor >= 0),
  currency text not null default 'SEK' check (currency = 'SEK'),
  -- Satsen från avtalet vid köpet. Ändras aldrig (triggern nedan).
  commission_rate numeric(5, 4) not null check (commission_rate >= 0 and commission_rate <= 1),
  -- Räknas av triggern: round((value_minor − returned_minor) × commission_rate).
  commission_minor bigint not null default 0,
  returned_minor bigint not null default 0 check (returned_minor >= 0 and returned_minor <= value_minor),
  status public.conversion_status not null default 'pending',
  return_period_ends_at timestamptz not null,
  -- direct = butiken rapporterar själv; network fylls av E3 (Awin).
  channel public.conversion_channel not null default 'direct',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (seller_organization_id, order_id)
);

comment on table public.conversions is
  'Köp som kom via Kroona (brief 104). Skrivs bara av funktionerna (conversion_report, conversion_return, confirm_due, mark_paid).';

-- Unik (seller_organization_id, order_id) täcker uppslag på säljaren.
create index conversions_click_id_idx on public.conversions (click_id);
create index conversions_user_id_idx on public.conversions (user_id);
create index conversions_created_at_idx on public.conversions (created_at desc);
-- Cron-jobbets uppslag: bara pending, sorterat på returperiodens slut.
create index conversions_pending_due_idx on public.conversions (return_period_ends_at) where status = 'pending';

alter table public.conversions enable row level security;
revoke all on public.conversions from anon, authenticated;

create table public.conversion_status_history (
  id uuid primary key default gen_random_uuid(),
  conversion_id uuid not null references public.conversions (id) on delete cascade,
  from_status public.conversion_status,
  to_status public.conversion_status not null,
  reason text not null,
  -- api, cron eller admin:<user-id> / admin:service
  actor text not null,
  created_at timestamptz not null default now()
);
create index conversion_status_history_conversion_idx on public.conversion_status_history (conversion_id, created_at);
alter table public.conversion_status_history enable row level security;
revoke all on public.conversion_status_history from anon, authenticated;

create table public.conversion_returns (
  id uuid primary key default gen_random_uuid(),
  conversion_id uuid not null references public.conversions (id) on delete cascade,
  return_id text not null check (length(return_id) between 1 and 200),
  -- Exkl. moms, i ören.
  amount_minor bigint not null check (amount_minor > 0),
  created_at timestamptz not null default now(),
  unique (conversion_id, return_id)
);
alter table public.conversion_returns enable row level security;
revoke all on public.conversion_returns from anon, authenticated;

create table public.conversion_rejections (
  id uuid primary key default gen_random_uuid(),
  -- Organisationen om nyckeln gick att avgöra, annars null.
  organization_id uuid references public.organizations (id) on delete set null,
  endpoint text not null check (endpoint in ('conversion', 'return')),
  reason text not null check (reason in (
    'bad_key', 'unknown_click', 'wrong_organization', 'click_expired', 'duplicate_order',
    'invalid_payload', 'unknown_order', 'not_returnable', 'return_exceeds_value', 'duplicate_return'
  )),
  -- Inkommande kropp, utan nyckeln (den kommer i en egen rubrik och sparas aldrig).
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index conversion_rejections_organization_idx on public.conversion_rejections (organization_id);
create index conversion_rejections_created_at_idx on public.conversion_rejections (created_at desc);
alter table public.conversion_rejections enable row level security;
revoke all on public.conversion_rejections from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Triggrar på conversions
-- ---------------------------------------------------------------------------

-- Provisionen räknas alltid med köpets EGEN commission_rate, som sparades vid
-- köpet (insert) från avtalet. Avtalets nuvarande sats används aldrig här, så en
-- senare ändring i organization_agreements påverkar inte gamla köp. Satsen på
-- köpet går inte att ändra efteråt. Tillåtna statusbyten:
-- pending → confirmed | cancelled, confirmed → paid.
create or replace function private.conversions_before()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.commission_rate is distinct from old.commission_rate then
      raise exception 'Köpets provisionssats kan inte ändras' using errcode = '23514';
    end if;
    if new.status is distinct from old.status and not (
      (old.status = 'pending' and new.status in ('confirmed', 'cancelled'))
      or (old.status = 'confirmed' and new.status = 'paid')
    ) then
      raise exception 'Statusbytet % → % är inte tillåtet', old.status, new.status using errcode = '23514';
    end if;
    new.updated_at := now();
  end if;
  new.commission_minor := round((new.value_minor - new.returned_minor) * new.commission_rate)::bigint;
  return new;
end;
$$;

create trigger conversions_before before insert or update on public.conversions
for each row execute function private.conversions_before();

-- Historiken: en rad när köpet skapas (null → pending) och vid varje statusbyte.
-- Vem och varför läses ur transaktionens inställningar kroona.actor och
-- kroona.reason, som funktionerna sätter (set_config(..., true)).
create or replace function private.conversions_history()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.conversion_status_history (conversion_id, from_status, to_status, reason, actor)
    values (
      new.id,
      case when tg_op = 'INSERT' then null else old.status end,
      new.status,
      coalesce(nullif(current_setting('kroona.reason', true), ''), 'Ändrad i SQL'),
      coalesce(nullif(current_setting('kroona.actor', true), ''), 'sql')
    );
  end if;
  return null;
end;
$$;

create trigger conversions_history after insert or update of status on public.conversions
for each row execute function private.conversions_history();

create or replace function private.set_change(p_actor text, p_reason text)
returns void
language sql
set search_path = ''
as $$
  select set_config('kroona.actor', p_actor, true), set_config('kroona.reason', p_reason, true);
$$;

-- ---------------------------------------------------------------------------
-- Hjälpfunktioner för API:t
-- ---------------------------------------------------------------------------

-- Organisationen bakom en nyckel (jämförs som SHA-256), eller null.
create or replace function private.org_by_key(p_key text)
returns uuid
language sql
stable
set search_path = ''
as $$
  select a.organization_id
  from public.organization_agreements a
  where p_key is not null and length(p_key) between 16 and 200
    and a.key_hash = sha256(convert_to(p_key, 'UTF8'));
$$;

-- Ett belopp i ören: heltal ≥ 0 (och rimligt stort), annars null.
create or replace function private.minor(p_value jsonb)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(p_value) = 'number'
      and (p_value::text)::numeric = trunc((p_value::text)::numeric)
      and (p_value::text)::numeric between 0 and 100000000000
    then (p_value::text)::numeric::bigint
  end;
$$;

-- En text i kroppen: sträng med 1–200 tecken, annars null.
create or replace function private.payload_text(p_value jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_value) = 'string' and length(btrim(p_value #>> '{}')) between 1 and 200
    then btrim(p_value #>> '{}') end;
$$;

-- Sparar en avvisning och returnerar svaret till API:t.
create or replace function private.reject(p_org uuid, p_endpoint text, p_reason text, p_payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  insert into public.conversion_rejections (organization_id, endpoint, reason, payload)
  values (
    p_org, p_endpoint, p_reason,
    case when p_payload is null then 'null'::jsonb
         when octet_length(p_payload::text) > 8000 then jsonb_build_object('truncated', true)
         else p_payload end
  );
  return jsonb_build_object('ok', false, 'reason', p_reason);
end;
$$;

-- ---------------------------------------------------------------------------
-- API: köpet och returen. Bara service role (Edge Function `conversion`).
-- Organisationen avgörs alltid av nyckeln, aldrig av kroppen.
-- ---------------------------------------------------------------------------
create or replace function public.conversion_report(p_key text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_by_key(p_key);
  v_agreement public.organization_agreements;
  v_click public.clicks;
  v_click_id text;
  v_order text;
  v_value bigint;
  v_shipping bigint;
  v_row public.conversions;
begin
  if v_org is null then
    return private.reject(null, 'conversion', 'bad_key', p_payload);
  end if;

  if jsonb_typeof(p_payload) is distinct from 'object' then
    return private.reject(v_org, 'conversion', 'invalid_payload', p_payload);
  end if;
  v_click_id := private.payload_text(p_payload->'click_id');
  v_order := private.payload_text(p_payload->'order_id');
  v_value := private.minor(p_payload->'value_minor');
  v_shipping := private.minor(p_payload->'shipping_minor');
  if v_click_id is null or v_order is null or v_value is null or v_shipping is null
     or (p_payload->>'currency') is distinct from 'SEK' then
    return private.reject(v_org, 'conversion', 'invalid_payload', p_payload);
  end if;

  select * into v_click from public.clicks where click_id = v_click_id;
  if not found then
    return private.reject(v_org, 'conversion', 'unknown_click', p_payload);
  end if;
  if v_click.seller_organization_id <> v_org then
    return private.reject(v_org, 'conversion', 'wrong_organization', p_payload);
  end if;
  if v_click.valid_until < now() then
    return private.reject(v_org, 'conversion', 'click_expired', p_payload);
  end if;

  select * into v_agreement from public.organization_agreements where organization_id = v_org;

  perform private.set_change('api', 'Köpet rapporterat');
  insert into public.conversions (
    click_id, seller_organization_id, user_id, order_id, value_minor, shipping_minor, currency,
    commission_rate, return_period_ends_at, channel
  ) values (
    v_click.click_id, v_org, v_click.user_id, v_order, v_value, v_shipping, 'SEK',
    v_agreement.commission_rate, now() + make_interval(days => v_agreement.return_period_days), 'direct'
  )
  on conflict (seller_organization_id, order_id) do nothing
  returning * into v_row;

  if v_row.id is null then
    return private.reject(v_org, 'conversion', 'duplicate_order', p_payload);
  end if;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id, 'status', v_row.status, 'commission_minor', v_row.commission_minor,
    'return_period_ends_at', v_row.return_period_ends_at
  );
end;
$$;

create or replace function public.conversion_return(p_key text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_by_key(p_key);
  v_order text;
  v_return text;
  v_amount bigint;
  v_row public.conversions;
begin
  if v_org is null then
    return private.reject(null, 'return', 'bad_key', p_payload);
  end if;

  if jsonb_typeof(p_payload) is distinct from 'object' then
    return private.reject(v_org, 'return', 'invalid_payload', p_payload);
  end if;
  v_order := private.payload_text(p_payload->'order_id');
  v_return := private.payload_text(p_payload->'return_id');
  v_amount := private.minor(p_payload->'amount_minor');
  if v_order is null or v_return is null or v_amount is null or v_amount = 0 then
    return private.reject(v_org, 'return', 'invalid_payload', p_payload);
  end if;

  -- Låser köpet, så att två samtidiga returer inte räknas fel.
  select * into v_row from public.conversions
  where seller_organization_id = v_org and order_id = v_order
  for update;
  if not found then
    return private.reject(v_org, 'return', 'unknown_order', p_payload);
  end if;
  if exists (select 1 from public.conversion_returns where conversion_id = v_row.id and return_id = v_return) then
    return private.reject(v_org, 'return', 'duplicate_return', p_payload);
  end if;
  if v_row.status <> 'pending' or v_row.return_period_ends_at <= now() then
    return private.reject(v_org, 'return', 'not_returnable', p_payload);
  end if;
  if v_row.returned_minor + v_amount > v_row.value_minor then
    return private.reject(v_org, 'return', 'return_exceeds_value', p_payload);
  end if;

  insert into public.conversion_returns (conversion_id, return_id, amount_minor)
  values (v_row.id, v_return, v_amount);

  perform private.set_change('api', 'Hel retur');
  update public.conversions
  set returned_minor = returned_minor + v_amount,
      status = case when returned_minor + v_amount = value_minor then 'cancelled'::public.conversion_status else status end
  where id = v_row.id
  returning * into v_row;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id, 'status', v_row.status, 'commission_minor', v_row.commission_minor,
    'returned_minor', v_row.returned_minor
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Confirmed: pending vars returperiod gått ut. Körs av pg_cron varje timme.
-- ---------------------------------------------------------------------------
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
  where status = 'pending' and return_period_ends_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Adminfunktioner (Kroona-admin, service role eller direkt anslutning)
-- ---------------------------------------------------------------------------
create or replace function public.admin_conversions_confirm_due()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return private.conversions_confirm_due(private.admin_actor());
end;
$$;

-- För prov: sätter returperiodens slut till nu på ett köp som är pending.
-- Ingen statusändring, så ingen rad i historiken.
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
  where id = p_id and status = 'pending'
  returning return_period_ends_at into v_at;
  if v_at is null then
    raise exception 'Hittar inget köp som är pending med id %', p_id using errcode = 'P0002';
  end if;
  return v_at;
end;
$$;

-- Paid: bara från confirmed. Returnerar antalet köp som ändrades.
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
  where id = any (p_ids) and status = 'confirmed';
  get diagnostics v_count = row_count;
  return v_count;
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
             c.returned_minor, c.status, c.return_period_ends_at, c.channel, c.created_at, c.updated_at
      from public.conversions c
      join public.organizations o on o.id = c.seller_organization_id
      order by c.created_at desc
      limit greatest(1, least(coalesce(p_limit, 100), 500))
    ) x
  ), '[]'::jsonb);
end;
$$;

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
    select row_to_json(c)::jsonb
      || jsonb_build_object(
        'seller_name', (select o.name from public.organizations o where o.id = c.seller_organization_id),
        'history', coalesce((
          select jsonb_agg(jsonb_build_object('from', h.from_status, 'to', h.to_status, 'reason', h.reason,
                                              'actor', h.actor, 'at', h.created_at) order by h.created_at, h.id)
          from public.conversion_status_history h where h.conversion_id = c.id), '[]'::jsonb),
        'returns', coalesce((
          select jsonb_agg(jsonb_build_object('return_id', r.return_id, 'amount_minor', r.amount_minor,
                                              'at', r.created_at) order by r.created_at)
          from public.conversion_returns r where r.conversion_id = c.id), '[]'::jsonb),
        'click', (
          select jsonb_build_object('click_id', k.click_id, 'offer_id', k.offer_id, 'product_id', k.product_id,
                                    'origin', k.origin, 'channel', k.channel, 'user_id', k.user_id,
                                    'created_at', k.created_at, 'valid_until', k.valid_until)
          from public.clicks k where k.click_id = c.click_id)
      )
    from public.conversions c
    where c.id = p_id
  );
end;
$$;

-- Ny nyckel för en organisation med avtal. Klartexten returneras en gång; bara
-- hashen sparas. En ny nyckel ersätter den gamla direkt.
create or replace function public.admin_agreement_new_key(p_organization uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_test boolean;
  v_key text;
begin
  perform private.require_kroona_admin();
  select is_test into v_is_test from public.organization_agreements where organization_id = p_organization;
  if not found then
    raise exception 'Organisationen har inget avtal' using errcode = 'P0002';
  end if;
  v_key := case when v_is_test then 'kr_test_' else 'kr_live_' end
           || encode(extensions.gen_random_bytes(24), 'hex');
  update public.organization_agreements
  set key_hash = sha256(convert_to(v_key, 'UTF8')), key_prefix = left(v_key, 12), key_created_at = now()
  where organization_id = p_organization;
  return v_key;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rättigheter. Nya funktioner i public får annars execute för alla.
-- ---------------------------------------------------------------------------
revoke all on function public.conversion_report(text, jsonb), public.conversion_return(text, jsonb)
  from public, anon, authenticated;
grant execute on function public.conversion_report(text, jsonb), public.conversion_return(text, jsonb)
  to service_role;

do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_conversions_confirm_due()', 'admin_conversion_end_return_period(uuid)',
    'admin_conversions_mark_paid(uuid[])', 'admin_conversions(integer)', 'admin_conversion(uuid)',
    'admin_agreement_new_key(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end;
$$;

revoke all on function private.require_kroona_admin(), private.admin_actor(), private.conversions_before(),
  private.conversions_history(), private.set_change(text, text), private.org_by_key(text),
  private.minor(jsonb), private.payload_text(jsonb), private.reject(uuid, text, text, jsonb),
  private.conversions_confirm_due(text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- pg_cron: confirm_due en gång i timmen (minut 7).
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'conversions-confirm-due') then
    perform cron.unschedule('conversions-confirm-due');
  end if;
  perform cron.schedule('conversions-confirm-due', '7 * * * *', 'select private.conversions_confirm_due()');
end;
$$;
