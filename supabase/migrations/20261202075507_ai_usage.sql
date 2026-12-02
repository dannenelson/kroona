-- Brief 88: tak för AI-proxyn per användare och dygn (fas05-datamodell, Del 2, beslut 9).
-- Räknas i Edge Function claude-proxy, som anropar consume_ai_call med service
-- role efter att ha läst användaren ur JWT:n. Klienten når varken tabellen
-- (schemat private exponeras inte) eller funktionen (execute bara för service_role).

create table private.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Dygnet i UTC.
  day date not null default (now() at time zone 'utc')::date,
  count integer not null default 0,
  primary key (user_id, day)
);
revoke all on private.ai_usage from public, anon, authenticated;

-- Räknar upp dagens anrop för användaren och returnerar det nya antalet.
-- Atomiskt: samtidiga anrop räknas rätt.
create function public.consume_ai_call(p_user uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  insert into private.ai_usage as u (user_id, day, count)
  values (p_user, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set count = u.count + 1
  returning u.count;
$$;
revoke all on function public.consume_ai_call(uuid) from public, anon, authenticated;
grant execute on function public.consume_ai_call(uuid) to service_role;
