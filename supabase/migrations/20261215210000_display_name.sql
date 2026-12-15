-- Brief 134: användaren ändrar sitt visningsnamn (profiles.name).
-- RLS är oförändrad: "Ändra den egna profilen" släpper bara fram den egna raden.

-- Namnet är valt av användaren själv och fylls aldrig om automatiskt.
alter table public.profiles add column name_set_by_user boolean not null default false;

-- Reglerna i appen (lib/displayName.ts): mellanslag i kanterna bort, flera i rad
-- blir ett, 1–40 tecken. Gäller ändringar via API:t. En vanlig check på kolumnen
-- går inte: gäster har tomt namn, och ett långt Apple-namn får inte stoppa en
-- inloggning.
create function private.check_profile_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- Ny profil utan namn är tillåten (standardvärdet).
    if new.name = '' then
      return new;
    end if;
  elsif new.name is not distinct from old.name then
    return new;
  end if;
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  if new.name is null or char_length(new.name) not between 1 and 40 then
    raise exception 'Visningsnamnet ska ha 1–40 tecken' using errcode = 'check_violation';
  end if;
  new.name_set_by_user := true;
  return new;
end;
$$;
revoke all on function private.check_profile_name() from public, anon, authenticated;

create trigger profiles_check_name before insert or update on public.profiles
  for each row execute function private.check_profile_name();

-- Som i 20261202105106, men ett eget valt namn (och handle, som annars hade
-- räknats om ur det nya namnet) ligger kvar när kontot t.ex. kopplas till Apple.
create or replace function private.handle_user_upgrade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  full_name text := nullif(trim(new.raw_user_meta_data->>'full_name'), '');
  local_part text := private.email_local_part(new.email);
  profile public.profiles%rowtype;
  next_name text;
begin
  if new.is_anonymous then
    return new;
  end if;
  select * into profile from public.profiles where id = new.id;
  if not found or profile.is_public then
    -- Publik profil: namn och handle är bekräftade av användaren.
    return new;
  end if;
  next_name := case
    when profile.name_set_by_user then profile.name
    when full_name is not null and (profile.name = '' or profile.name = local_part) then full_name
    when profile.name = '' then coalesce(local_part, '')
    else profile.name
  end;
  update public.profiles
  set
    name = next_name,
    handle = case
      -- Handle som användaren själv har valt rörs inte (brief 91).
      when profile.handle_set_by_user or (profile.name_set_by_user and profile.handle is not null) then profile.handle
      else private.generate_handle(coalesce(nullif(next_name, ''), local_part), new.id)
    end
  where id = new.id;
  return new;
end;
$$;
revoke all on function private.handle_user_upgrade() from public, anon, authenticated;
