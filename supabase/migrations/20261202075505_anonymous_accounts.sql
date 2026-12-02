-- Brief 88: anonymt konto från första start (fas05-datamodell, Del 2, beslut 1 och 6).
-- Varje ny användare i auth.users (anonym eller inte) får en profil och följer
-- de förvalt följda samlingarna.

-- Anonyma konton har inget namn ännu (sätts vid inloggning i brief 89). Tomt
-- standardvärde i stället för nullable: inga typer i appen behöver ändras och
-- publika profiler har alltid namn.
alter table public.profiles alter column name set default '';

-- Förvalt följda samlingar för nya konton (ersätter lib/db/dummy.ts).
alter table public.collections add column default_followed boolean not null default false;

-- Skapar profil och förvalda följningar när en användare skapas. security
-- definer: körs som ägaren (postgres) eftersom auth-tjänsten skapar raden, inte
-- användaren. Ligger i private (nås inte via API:t) och går inte att anropa.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;

  insert into public.follows (user_id, target_type, target_id)
  select new.id, 'collection', c.id
  from public.collections c
  where c.default_followed
  on conflict do nothing;

  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();
