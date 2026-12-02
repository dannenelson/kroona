-- Brief 89: anonymt konto blir riktigt (Apple eller e-post), ihopslagning med
-- befintligt konto, och bara riktiga konton får göra något publikt
-- (fas05-datamodell, Del 2, beslut 1–5).

-- ---------------------------------------------------------------------------
-- Publikt bara för riktiga konton. Restriktiva regler: gäller utöver de
-- befintliga (som avgör ägarskapet). Anonyma konton har is_anonymous = true i JWT:n.
-- ---------------------------------------------------------------------------

create policy "Publik samling kräver riktigt konto (insert)" on public.collections
  as restrictive for insert to authenticated
  with check (visibility = 'private' or not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

create policy "Publik samling kräver riktigt konto (update)" on public.collections
  as restrictive for update to authenticated
  using (true)
  with check (visibility = 'private' or not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

create policy "Publik profil kräver riktigt konto (insert)" on public.profiles
  as restrictive for insert to authenticated
  with check (not is_public or not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

create policy "Publik profil kräver riktigt konto (update)" on public.profiles
  as restrictive for update to authenticated
  using (true)
  with check (not is_public or not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false));

-- ---------------------------------------------------------------------------
-- Handle: gemener, a–z och 0–9 (2–30 tecken). Genereras när kontot blir
-- riktigt och bekräftas av användaren första gången något görs publikt.
-- ---------------------------------------------------------------------------

alter table public.profiles
  add constraint profiles_handle_format check (handle is null or handle ~ '^[a-z0-9]{2,30}$');

-- Ett ledigt handle från en bas (namn eller delen före @): å/ä → a, ö → o,
-- övriga tecken utanför a–z och 0–9 bort, högst 20 tecken. Tomt eller för
-- kort → "kroona". Vid krock läggs 2, 3, … till.
create function private.generate_handle(base text)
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
  while exists (select 1 from public.profiles p where p.handle = candidate) loop
    n := n + 1;
    candidate := stem || n::text;
  end loop;
  return candidate;
end;
$$;
revoke all on function private.generate_handle(text) from public, anon, authenticated;

-- Delen före @, men aldrig från Apples relay-adresser (slumpad, inget namn).
create function private.email_local_part(email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when email is null or email ilike '%@privaterelay.appleid.com' then null
    else nullif(split_part(email, '@', 1), '')
  end;
$$;
revoke all on function private.email_local_part(text) from public, anon, authenticated;

-- När kontot blir riktigt (is_anonymous true → false) eller Apples namn sparas
-- (raw_user_meta_data.full_name): fyll namn och handle om de är tomma. Rör
-- aldrig det användaren redan har.
create function private.handle_user_upgrade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  full_name text := nullif(trim(new.raw_user_meta_data->>'full_name'), '');
  local_part text := private.email_local_part(new.email);
  current_name text;
begin
  if new.is_anonymous then
    return new;
  end if;
  select name into current_name from public.profiles where id = new.id;
  update public.profiles p
  set
    name = case when coalesce(p.name, '') = '' then coalesce(full_name, local_part, '') else p.name end,
    handle = coalesce(p.handle, private.generate_handle(coalesce(full_name, nullif(current_name, ''), local_part)))
  where p.id = new.id;
  return new;
end;
$$;
revoke all on function private.handle_user_upgrade() from public, anon, authenticated;

create trigger on_auth_user_upgraded after update on auth.users
  for each row
  when (
    (old.is_anonymous and not new.is_anonymous)
    or (not new.is_anonymous and old.raw_user_meta_data->>'full_name' is distinct from new.raw_user_meta_data->>'full_name')
    or (not new.is_anonymous and old.email is distinct from new.email)
  )
  execute function private.handle_user_upgrade();

-- ---------------------------------------------------------------------------
-- Ihopslagning: en gäst loggar in på ett konto som redan finns. Anropas bara av
-- Edge Function merge-guest (service role), som verifierat båda användarna ur
-- deras JWT:er. Gästen tas bort av funktionen efteråt (auth.admin.deleteUser).
-- ---------------------------------------------------------------------------

create function public.merge_guest(p_guest uuid, p_target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  new_name text;
  n integer;
begin
  if p_guest = p_target then
    raise exception 'Gäst och mål är samma konto';
  end if;
  if not exists (select 1 from auth.users where id = p_guest and is_anonymous) then
    raise exception 'Gästen är inte ett anonymt konto';
  end if;
  if not exists (select 1 from auth.users where id = p_target and not is_anonymous) then
    raise exception 'Målet är inte ett riktigt konto';
  end if;

  -- Sparat och följningar: läggs ihop utan dubbletter, gästens tidpunkter behålls.
  insert into public.saved_products (user_id, product_id, saved_at)
  select p_target, product_id, saved_at from public.saved_products where user_id = p_guest
  on conflict do nothing;

  insert into public.follows (user_id, target_type, target_id, created_at)
  select p_target, target_type, target_id, created_at from public.follows where user_id = p_guest
  on conflict do nothing;

  -- Listorna byter ägare (innehållet följer med). Namnkrock: " 2", " 3", …
  for c in select id, name from public.collections where owner_user_id = p_guest order by created_at loop
    new_name := c.name;
    n := 1;
    while exists (select 1 from public.collections where owner_user_id = p_target and name = new_name) loop
      n := n + 1;
      new_name := c.name || ' ' || n::text;
    end loop;
    update public.collections set owner_user_id = p_target, name = new_name where id = c.id;
  end loop;
end;
$$;
revoke all on function public.merge_guest(uuid, uuid) from public, anon, authenticated;
grant execute on function public.merge_guest(uuid, uuid) to service_role;
