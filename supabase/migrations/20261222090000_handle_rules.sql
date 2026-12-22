-- Brief 144a: användarnamn (handle) är 3–30 tecken, a–z och 0–9, och vissa
-- namn är reserverade: Kroonas egna (ingen ska kunna utge sig för att vara
-- Kroona) och företagens (varumärken och organisationer, tillägget i briefen).
-- Profiler nås på /profile/<handle> i appen.

-- ---------------------------------------------------------------------------
-- Normalisering som för handles: gemener, å/ä → a, ö → o, bara a–z och 0–9.
-- "J.Lindeberg" → jlindeberg, "H&M" → hm, nordic-nest → nordicnest.
-- ---------------------------------------------------------------------------

create function private.handle_normalize(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(translate(lower(coalesce(p_text, '')), 'åäöéèüæø', 'aaoeeuao'), '[^a-z0-9]', '', 'g');
$$;
revoke all on function private.handle_normalize(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reserverat för privatpersoner: en fast lista, allt som innehåller "kroona",
-- och organisationers och varumärkens slug, namn och alias (alla varumärken,
-- även de utan ägare). Tabellerna läses direkt, så ett nytt varumärke från en
-- inläsning är reserverat utan vidare. 78 varumärken och 12 organisationer
-- (2026-12-22): inget index behövs.
-- ---------------------------------------------------------------------------

create function private.handle_reserved(p_handle text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_handle is not null and (
    p_handle like '%kroona%'
    or p_handle = any (array[
      'me', 'admin', 'administrator', 'support', 'hjalp', 'help', 'info', 'kontakt', 'contact',
      'official', 'officiell', 'team', 'system', 'moderator', 'mod', 'staff', 'root', 'owner',
      'security', 'sakerhet', 'privacy', 'integritet', 'press', 'media', 'legal', 'villkor',
      'terms', 'kundtjanst', 'kundservice', 'customerservice', 'noreply', 'abuse', 'api', 'www',
      'app', 'profil', 'profile', 'installningar', 'settings', 'null', 'undefined'
    ])
    or exists (
      select 1 from public.organizations o
      where private.handle_normalize(o.slug) = p_handle or private.handle_normalize(o.name) = p_handle
    )
    or exists (
      select 1 from public.brands b
      where private.handle_normalize(b.slug) = p_handle
        or private.handle_normalize(b.name) = p_handle
        or exists (select 1 from unnest(b.aliases) a where private.handle_normalize(a) = p_handle)
    )
  );
$$;
revoke all on function private.handle_reserved(text) from public;
-- Triggern nedan körs som användaren och anropar den (jfr 20261221150000).
grant execute on function private.handle_reserved(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ledigt handle ur en bas: minst 3 tecken (fylls ut med siffror), aldrig
-- reserverat. Ersätter 20261202091449 (fallback "kroona" är nu reserverad).
-- ---------------------------------------------------------------------------

create or replace function private.generate_handle(base text, self uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  stem text := left(private.handle_normalize(base), 20);
  candidate text;
  n integer := 1;
begin
  if stem = '' or stem like '%kroona%' then
    stem := 'anvandare';
  end if;
  stem := rpad(stem, 3, '1');
  candidate := stem;
  while private.handle_reserved(candidate)
    or exists (select 1 from public.profiles p where p.handle = candidate and p.id is distinct from self) loop
    n := n + 1;
    candidate := stem || n::text;
  end loop;
  return candidate;
end;
$$;
revoke all on function private.generate_handle(text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Formatet: 3–30 tecken. Det här är den enda platsen i databasen där
-- 3-gränsen för sparade handles sitter (företag kan få kortare i Fas 1).
-- Befintliga handles på 2 tecken (0 st 2026-12-22) förlängs först;
-- handle_set_by_user behålls (uppdateringen görs inte som anon/authenticated).
-- Befintliga handles som krockar med reserverade namn ändras inte.
-- ---------------------------------------------------------------------------

update public.profiles p
set handle = private.generate_handle(p.handle, p.id)
where p.handle is not null and length(p.handle) < 3;

alter table public.profiles drop constraint profiles_handle_format;
alter table public.profiles
  add constraint profiles_handle_format check (handle is null or handle ~ '^[a-z0-9]{3,30}$');

-- ---------------------------------------------------------------------------
-- Användare kan inte ta ett reserverat handle. Gäller bara när handle ändras
-- och bara appens roller (anon/authenticated); generate_handle undviker
-- reserverade namn på egen hand, och Kroona-admin kan sätta dem.
-- ---------------------------------------------------------------------------

-- Inte security definer: current_user ska vara den som skriver.
create function private.check_profile_handle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.handle is not distinct from old.handle then
    return new;
  end if;
  if private.handle_reserved(new.handle) then
    raise exception 'handle_reserved' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.check_profile_handle() from public, anon, authenticated;

create trigger profiles_check_handle before insert or update of handle on public.profiles
  for each row execute function private.check_profile_handle();

-- ---------------------------------------------------------------------------
-- Är ett handle ledigt för den inloggade? Som i 20261202105106, men 'length'
-- betyder nu "inte 3–30 tecken" och reserverade namn svarar 'taken'.
-- ---------------------------------------------------------------------------

create or replace function public.handle_available(p_handle text)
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
  if length(p_handle) < 3 or length(p_handle) > 30 then
    return 'length';
  end if;
  if private.handle_reserved(p_handle)
    or exists (select 1 from public.profiles p where p.handle = p_handle and p.id is distinct from (select auth.uid())) then
    return 'taken';
  end if;
  return 'ok';
end;
$$;
revoke all on function public.handle_available(text) from public, anon;
grant execute on function public.handle_available(text) to authenticated;
