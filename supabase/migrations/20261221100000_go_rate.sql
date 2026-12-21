-- Brief 138: spärr på klicken i Edge Function `go`.
--
-- Varje nytt klick registreras också i private.go_rate med besökarens nyckel:
-- 'u:<user_id>' för POST med användare, annars 'ip:<HMAC-SHA256 av IP och
-- dagens datum>' (räknas i `go`, IP:t lämnar aldrig funktionen). Utan nyckel
-- (GO_RATE_SECRET saknas) är visitor_key null och bara taket per erbjudande
-- gäller. Inget IP i klartext och ingen user agent sparas, varken här eller i
-- public.clicks. Raderna tas bort efter 24 timmar (pg_cron, varje timme).
--
-- public.go_register gör kontrollen och registreringen i ett anrop, under
-- transaktionslås per nyckel och per erbjudande, så att två samtidiga anrop
-- inte båda kommer under taket. Taken skickas in från `go` (konstanterna
-- GO_LIMITS i supabase/functions/go/index.ts), så att de ändras på ett ställe.

create table private.go_rate (
  id bigint generated always as identity primary key,
  visitor_key text check (visitor_key ~ '^(u:[0-9a-f-]{36}|ip:[0-9a-f]{64})$'),
  offer_id uuid not null,
  click_id text not null,
  -- Räknas mot taket per erbjudande (GET, och POST utan nyckel).
  per_offer boolean not null,
  created_at timestamptz not null default now()
);

comment on table private.go_rate is
  'Spärren i go (brief 138). Nyckel per besökare (user_id eller HMAC av IP + datum), aldrig IP i klartext. Rader äldre än 24 timmar tas bort varje timme.';

create index go_rate_key_idx on private.go_rate (visitor_key, created_at);
create index go_rate_offer_idx on private.go_rate (offer_id, created_at) where per_offer;
create index go_rate_click_idx on private.go_rate (click_id);
create index go_rate_created_at_idx on private.go_rate (created_at);

-- RLS på utan policyer. Schemat private är inte exponerat i API:t; anon och
-- authenticated har usage på schemat (för private.is_kroona_admin) men inga
-- rättigheter på tabellen.
alter table private.go_rate enable row level security;
revoke all on private.go_rate from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Kontroll och registrering. Svar:
--   status 'new'      → klicket sparades (i clicks och go_rate)
--   status 'repeat'   → samma nyckel och erbjudande inom fönstret, och det
--                       tidigare klicket är giltigt: dess click_id och url
--   status 'limited'  → över ett tak, inget sparat
-- ---------------------------------------------------------------------------
create or replace function public.go_register(
  p_visitor_key text,
  p_per_offer boolean,
  p_window_minutes integer,
  p_max_per_key integer,
  p_max_per_offer integer,
  p_click_id text,
  p_offer_id uuid,
  p_product_id uuid,
  p_variant_id uuid,
  p_seller_organization_id uuid,
  p_source_id uuid,
  p_channel public.commercial_mode,
  p_network text,
  p_user_id uuid,
  p_origin public.click_origin,
  p_target_url text
)
returns table (status text, click_id text, url text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(mins => p_window_minutes);
  v_click_id text;
  v_url text;
begin
  -- Lås i fast ordning (erbjudandet först, sedan nyckeln), så att samtidiga
  -- anrop väntar på varandra i stället för att båda räkna under taket.
  if p_per_offer then
    perform pg_advisory_xact_lock(hashtextextended('go_rate:offer:' || p_offer_id::text, 0));
  end if;
  if p_visitor_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('go_rate:key:' || p_visitor_key, 0));

    -- Samma klick igen: samma svar, ingen ny rad.
    select c.click_id, c.target_url into v_click_id, v_url
    from private.go_rate r
    join public.clicks c on c.click_id = r.click_id
    where r.visitor_key = p_visitor_key
      and r.offer_id = p_offer_id
      and r.created_at > v_since
      and c.valid_until > now()
    order by r.created_at desc
    limit 1;
    if v_click_id is not null then
      return query select 'repeat'::text, v_click_id, v_url;
      return;
    end if;

    if (select count(*) from private.go_rate r
        where r.visitor_key = p_visitor_key and r.created_at > v_since) >= p_max_per_key then
      return query select 'limited'::text, null::text, null::text;
      return;
    end if;
  end if;

  if p_per_offer and (select count(*) from private.go_rate r
      where r.offer_id = p_offer_id and r.per_offer and r.created_at > v_since) >= p_max_per_offer then
    return query select 'limited'::text, null::text, null::text;
    return;
  end if;

  insert into public.clicks (
    click_id, offer_id, product_id, variant_id, seller_organization_id, source_id,
    channel, network, user_id, origin, target_url
  ) values (
    p_click_id, p_offer_id, p_product_id, p_variant_id, p_seller_organization_id, p_source_id,
    p_channel, p_network, p_user_id, p_origin, p_target_url
  );
  insert into private.go_rate (visitor_key, offer_id, click_id, per_offer)
  values (p_visitor_key, p_offer_id, p_click_id, p_per_offer);

  return query select 'new'::text, p_click_id, p_target_url;
end;
$$;

comment on function public.go_register is
  'Spärren i go (brief 138): dubbletter och tak kontrolleras och klicket sparas i ett anrop. Bara service_role.';

revoke all on function public.go_register from public, anon, authenticated;
grant execute on function public.go_register to service_role;

-- ---------------------------------------------------------------------------
-- Städning: rader äldre än 24 timmar, en gång i timmen (minut 17).
-- ---------------------------------------------------------------------------
create or replace function private.go_rate_cleanup()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from private.go_rate where created_at < now() - interval '24 hours' returning 1
  )
  select count(*)::integer from gone;
$$;

revoke all on function private.go_rate_cleanup() from public, anon, authenticated;

create extension if not exists pg_cron;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'go-rate-cleanup') then
    perform cron.unschedule('go-rate-cleanup');
  end if;
  perform cron.schedule('go-rate-cleanup', '17 * * * *', 'select private.go_rate_cleanup()');
end;
$$;
