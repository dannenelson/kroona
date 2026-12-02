-- Brief 89, rättelse: namn och handle när kontot blir riktigt.
-- GoTrue gör kontot permanent och sätter e-posten i separata uppdateringar, och
-- Apples namn sparas av appen efter kopplingen. Därför fylls namn och handle
-- om vid varje sådan ändring, så länge handle inte är bekräftat (profilen är
-- inte publik). Det användaren själv har satt eller bekräftat rörs aldrig.

-- Handle som är ledigt för just den här profilen (den egna räknas inte som krock).
create or replace function private.generate_handle(base text, self uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  stem text := left(regexp_replace(translate(lower(coalesce(base, '')), 'åäöéèüæø', 'aaoeeuao'), '[^a-z0-9]', '', 'g'), 20);
  candidate text;
  n integer := 1;
begin
  if length(stem) < 2 then
    stem := 'kroona';
  end if;
  candidate := stem;
  while exists (select 1 from public.profiles p where p.handle = candidate and p.id is distinct from self) loop
    n := n + 1;
    candidate := stem || n::text;
  end loop;
  return candidate;
end;
$$;
revoke all on function private.generate_handle(text, uuid) from public, anon, authenticated;
drop function private.generate_handle(text);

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
    -- Apples namn ersätter ett tomt namn eller ett som bara kom från e-posten.
    when full_name is not null and (profile.name = '' or profile.name = local_part) then full_name
    when profile.name = '' then coalesce(local_part, '')
    else profile.name
  end;
  update public.profiles
  set
    name = next_name,
    handle = private.generate_handle(coalesce(nullif(next_name, ''), local_part), new.id)
  where id = new.id;
  return new;
end;
$$;
revoke all on function private.handle_user_upgrade() from public, anon, authenticated;
