-- Brief 91: vad en gäst kan göra (beslut 3, ändrat 2026-12-02), privat profil
-- (spec-forslag H3, 0.5-varianten) och handle som användaren själv bestämmer.

-- ---------------------------------------------------------------------------
-- Gäster: inga nya egna listor och ingen följning av personer. Befintliga
-- listor kan fortfarande ändras och tas bort.
-- ---------------------------------------------------------------------------

create policy "Egen lista kräver riktigt konto" on public.collections
  as restrictive for insert to authenticated
  with check (not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

create policy "Följa person kräver riktigt konto" on public.follows
  as restrictive for insert to authenticated
  with check (target_type <> 'person' or not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

-- ---------------------------------------------------------------------------
-- Privat profil: samlingar märkta Publik syns för andra bara när ägarens
-- profil är publik. Inställningen på samlingen ligger kvar.
-- ---------------------------------------------------------------------------

-- security definer: läser profilen oavsett RLS på profiles (en privat profil
-- är inte synlig för andra, men frågan "är den publik?" ska kunna besvaras).
create function private.profile_is_public(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_public from public.profiles p where p.id = p_user), false);
$$;
revoke all on function private.profile_is_public(uuid) from public;
grant execute on function private.profile_is_public(uuid) to anon, authenticated;

drop policy "Publika samlingar och egna" on public.collections;
create policy "Publika samlingar och egna" on public.collections
  for select to anon, authenticated
  using (
    (visibility = 'public' and (owner_user_id is null or (select private.profile_is_public(owner_user_id))))
    or owner_user_id = (select auth.uid())
    or (owner_organization_id is not null and (select private.is_org_member(owner_organization_id)))
  );

-- ---------------------------------------------------------------------------
-- Handle som användaren själv har ändrat fylls aldrig om automatiskt.
-- ---------------------------------------------------------------------------

alter table public.profiles add column handle_set_by_user boolean not null default false;

create function private.mark_handle_set_by_user()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Ändrat via API:t (användaren själv), inte av triggrarna eller seed.
  if current_user in ('anon', 'authenticated') and new.handle is distinct from old.handle then
    new.handle_set_by_user := true;
  end if;
  return new;
end;
$$;
revoke all on function private.mark_handle_set_by_user() from public, anon, authenticated;

create trigger profiles_mark_handle before update on public.profiles
  for each row execute function private.mark_handle_set_by_user();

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
    when full_name is not null and (profile.name = '' or profile.name = local_part) then full_name
    when profile.name = '' then coalesce(local_part, '')
    else profile.name
  end;
  update public.profiles
  set
    name = next_name,
    -- Handle som användaren själv har valt rörs inte (brief 91).
    handle = case
      when profile.handle_set_by_user then profile.handle
      else private.generate_handle(coalesce(nullif(next_name, ''), local_part), new.id)
    end
  where id = new.id;
  return new;
end;
$$;
revoke all on function private.handle_user_upgrade() from public, anon, authenticated;

-- Är ett handle ledigt för den inloggade? Svarar 'ok', 'taken', 'invalid'
-- (tecken utanför a–z och 0–9) eller 'length' (inte 2–30 tecken). Det egna
-- handle räknas inte som krock. Den unika regeln i databasen är sista spärren.
create function public.handle_available(p_handle text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_handle is null or p_handle !~ '^[a-z0-9]*$' then
    return 'invalid';
  end if;
  if length(p_handle) < 2 or length(p_handle) > 30 then
    return 'length';
  end if;
  if exists (select 1 from public.profiles p where p.handle = p_handle and p.id is distinct from (select auth.uid())) then
    return 'taken';
  end if;
  return 'ok';
end;
$$;
revoke all on function public.handle_available(text) from public, anon;
grant execute on function public.handle_available(text) to authenticated;
