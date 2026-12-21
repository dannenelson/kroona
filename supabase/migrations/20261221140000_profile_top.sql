-- Brief 143: omslagsbild, bio och sociala kanaler på profilen.
--
-- Läsning: RLS på profiles gäller hela raden ("Publika profiler och den egna"),
-- så de nya kolumnerna syns med samma regler som i dag: en publik profil för
-- alla, en privat bara för ägaren. Inga kolumnrättigheter behöver ändras.
--
-- Omslagsbilden ligger i bucketen avatars som <user_id>/cover-<tidsstämpel>.jpg.
-- Policyerna i 20261215200000_avatars.sql gäller bara mappen (första delen av
-- sökvägen), inte filnamnet, så de räcker utan ändring. delete-account tar redan
-- bort hela mappen.

alter table public.profiles add column cover_url text;
alter table public.profiles add column social jsonb not null default '{}'::jsonb;

-- Ett användarnamn per tjänst. Samma regler i appen (lib/social.ts); håll dem lika.
-- Gemener, utan @ och utan adress. Hellre lite strängt än för tillåtande:
--   instagram  1–30: a–z 0–9 . _  (inte . först eller sist, inte ..)
--   tiktok     2–24: a–z 0–9 . _  (inte . sist)
--   pinterest  3–30: a–z 0–9 _
--   youtube    3–30: a–z 0–9 . _ -  (handtaget, inte . först eller sist)
create function private.social_username_valid(service text, username text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case service
    when 'instagram' then username ~ '^[a-z0-9_](?:[a-z0-9._]{0,28}[a-z0-9_])?$' and username !~ '\.\.'
    when 'tiktok' then username ~ '^[a-z0-9._]{1,23}[a-z0-9_]$'
    when 'pinterest' then username ~ '^[a-z0-9_]{3,30}$'
    when 'youtube' then username ~ '^[a-z0-9_-][a-z0-9._-]{1,28}[a-z0-9_-]$'
    else false
  end;
$$;
revoke all on function private.social_username_valid(text, text) from public, anon, authenticated;

-- Bio, sociala kanaler och omslagsbild vid ändring via API:t (som namnet i
-- 20261215210000_display_name.sql). En trigger och inte en check på kolumnen:
-- de påhittade personerna har redan bios, och seed skriver med service role.
create function private.check_profile_extras()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  cleaned jsonb := '{}'::jsonb;
  item record;
  username text;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'UPDATE'
    and new.bio is not distinct from old.bio
    and new.social is not distinct from old.social
    and new.cover_url is not distinct from old.cover_url then
    return new;
  end if;
  if tg_op = 'INSERT' and new.bio is null and new.social = '{}'::jsonb and new.cover_url is null then
    return new;
  end if;

  -- Som övriga profilfält: bara riktiga konton.
  if coalesce((select (auth.jwt()->>'is_anonymous')::boolean), true) then
    raise exception 'Profilen kan bara ändras av ett riktigt konto' using errcode = 'insufficient_privilege';
  end if;

  if tg_op = 'INSERT' or new.bio is distinct from old.bio then
    -- Radslut blir \n, kanterna trimmas, tomt blir null.
    new.bio := nullif(btrim(replace(replace(new.bio, E'\r\n', E'\n'), E'\r', E'\n'), E' \t\n'), '');
    if new.bio is not null then
      if char_length(new.bio) > 160 then
        raise exception 'Bion får ha högst 160 tecken' using errcode = 'check_violation';
      end if;
      if char_length(new.bio) - char_length(replace(new.bio, E'\n', '')) > 3 then
        raise exception 'Bion får ha högst 3 radbrytningar' using errcode = 'check_violation';
      end if;
    end if;
  end if;

  if tg_op = 'INSERT' or new.social is distinct from old.social then
    if new.social is null or jsonb_typeof(new.social) <> 'object' then
      raise exception 'Sociala kanaler ska vara ett objekt' using errcode = 'check_violation';
    end if;
    for item in select key, value from jsonb_each(new.social) loop
      if item.key not in ('instagram', 'tiktok', 'pinterest', 'youtube') then
        raise exception 'Okänd tjänst: %', item.key using errcode = 'check_violation';
      end if;
      if jsonb_typeof(item.value) <> 'string' then
        raise exception 'Användarnamnet för % ska vara text', item.key using errcode = 'check_violation';
      end if;
      username := lower(regexp_replace(btrim(item.value #>> '{}'), '^@', ''));
      if username = '' then
        continue; -- tomt fält tar bort kanalen
      end if;
      if not private.social_username_valid(item.key, username) then
        raise exception 'Ogiltigt användarnamn för %', item.key using errcode = 'check_violation';
      end if;
      cleaned := cleaned || jsonb_build_object(item.key, username);
    end loop;
    new.social := cleaned;
  end if;

  return new;
end;
$$;
revoke all on function private.check_profile_extras() from public, anon, authenticated;

create trigger profiles_check_extras before insert or update on public.profiles
  for each row execute function private.check_profile_extras();
