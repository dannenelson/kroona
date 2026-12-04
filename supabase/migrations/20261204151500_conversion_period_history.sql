-- Brief 104: när Kroona-admin sätter returperiodens slut till nu (för prov)
-- sparas det också i historiken (pending → pending), så att varje ändring av
-- köpet går att följa. Hela provkedjan ger då fyra rader: skapad, returperioden
-- avslutad, confirmed och paid.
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
  insert into public.conversion_status_history (conversion_id, from_status, to_status, reason, actor)
  values (p_id, 'pending', 'pending', 'Returperiodens slut satt till nu', private.admin_actor());
  return v_at;
end;
$$;
