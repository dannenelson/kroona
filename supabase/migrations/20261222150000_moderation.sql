-- Brief 145: rapportera, blockera, ordfilter, riktlinjer och dölj (App Store 1.2,
-- spec-forslag H5, wireframes §4 och §9).
--
-- Översikt:
-- 1. Ordfilter: private.banned_words och kontroller i triggrar (namn, bio,
--    samlingars namn och beskrivning, anteckning på önskelistrader). Handles
--    med ett ord ur listan är reserverade.
-- 2. Riktlinjer: profiles.guidelines_accepted_at/_version. Utan godkännande
--    av den aktuella versionen kan ett konto inte publicera.
-- 3. Blockera: public.blocks och block_user/unblock_user/blocked_list. Åt
--    båda hållen: profil, samlingar, följa och wishlist_join.
-- 4. Rapportera: public.reports och report_content. Ingen läser rapporterna
--    utom Kroona-admin via portalen.
-- 5. Dölj: flaggor på profiler och samlingar. Det dolda flyttas till
--    private.hidden_content, så att inget annat än ägaren kan läsa det.
-- 6. Portalens funktioner (admin_reports, admin_report, admin_dismiss_reports,
--    admin_hide_profile_part, admin_hide_collection, admin_show_collection).
--
-- Kontrollerna gäller ändringar via API:t (anon/authenticated), som övriga
-- textkontroller: seed, service role och security definer-funktioner rörs inte.

-- ===========================================================================
-- 1. Ordfilter
-- ===========================================================================

-- Svenska och engelska grova ord, slurs och sexuella ord. Hela ord efter
-- normalisering (gemener, vanliga sifferbyten). Kort och tydlig: Daniel går
-- igenom den. Böjningar står som egna ord. Ord som också är vanliga ord
-- (svenskans "slut", engelskans "chink" och "fag") står inte med.
-- in_handles: entydiga ord som stoppas även som del av ett användarnamn
-- ("fuckyou"); övriga bara som hela namnet, så att t.ex. "grapes" inte
-- stoppas av "rape".
create table private.banned_words (
  word text primary key check (word = lower(word)),
  in_handles boolean not null default false
);
revoke all on private.banned_words from public, anon, authenticated;

insert into private.banned_words (word) values
  -- Svenska: sexuella och grova
  ('fitta'), ('fittan'), ('fittor'), ('fittorna'),
  ('kuk'), ('kuken'), ('kukar'), ('kukarna'),
  ('knulla'), ('knullar'), ('knullade'), ('knull'),
  ('runka'), ('runkar'), ('runkade'),
  ('hora'), ('horan'), ('horor'), ('hororna'), ('horunge'), ('horungar'),
  ('luder'), ('ludret'), ('subba'), ('subban'), ('slyna'), ('slynan'),
  ('porr'), ('porrfilm'), ('våldta'), ('våldtar'), ('våldtäkt'), ('pedofil'), ('pedofiler'),
  -- Svenska: slurs
  ('neger'), ('negern'), ('negrer'), ('negrerna'),
  ('blatte'), ('blattar'), ('blattarna'),
  ('svartskalle'), ('svartskallar'),
  ('zigenarjävel'), ('bögjävel'), ('bögjävlar'), ('mongo'), ('mongot'),
  -- Engelska: sexuella och grova
  ('fuck'), ('fucks'), ('fucked'), ('fucker'), ('fuckers'), ('fucking'), ('motherfucker'), ('motherfuckers'),
  ('cunt'), ('cunts'), ('whore'), ('whores'),
  ('porn'), ('rape'), ('rapes'), ('raped'), ('rapist'), ('pedophile'), ('paedophile'),
  ('blowjob'), ('cumshot'), ('dildo'),
  -- Engelska: slurs
  ('nigger'), ('niggers'), ('nigga'), ('niggas'),
  ('faggot'), ('faggots'),
  ('retard'), ('retards'), ('retarded'),
  ('kike'), ('kikes'), ('spic'), ('spics'),
  ('paki'), ('pakis'), ('tranny'), ('trannies');

update private.banned_words set in_handles = true where word in (
  'fitta', 'knulla', 'runka', 'horunge', 'pedofil', 'svartskalle', 'blatte',
  'fuck', 'motherfucker', 'cunt', 'whore', 'nigger', 'nigga', 'faggot', 'pedophile', 'paedophile'
);

-- Gemener och vanliga sifferbyten (0→o, 1→i, 3→e, 4→a, 5→s, 7→t, @→a, $→s).
-- å, ä och ö ligger kvar; é och ü blir e och u.
create function private.text_normalize(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(lower(coalesce(p_text, '')), '013457@$éèü', 'oieastaseeu');
$$;
revoke all on function private.text_normalize(text) from public, anon, authenticated;

-- Innehåller texten ett ord ur listan (hela ord)?
create function private.has_banned_word(p_text text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_text is not null and exists (
    select 1
    from regexp_split_to_table(private.text_normalize(p_text), '[^a-zåäö]+') as token
    join private.banned_words w on w.word = token
  );
$$;
revoke all on function private.has_banned_word(text) from public;
grant execute on function private.has_banned_word(text) to anon, authenticated;

-- Användarnamn (bara a–z och 0–9, inga mellanrum): ett ord ur listan som hela
-- namnet, eller ett entydigt ord (in_handles) som del av namnet.
create function private.handle_has_banned_word(p_handle text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_handle is not null and exists (
    select 1 from private.banned_words w
    where private.text_normalize(p_handle) = w.word
      or (w.in_handles and private.text_normalize(p_handle) like '%' || w.word || '%')
  );
$$;
revoke all on function private.handle_has_banned_word(text) from public, anon, authenticated;

-- Reserverade handles (20261222090000): plus de med ett ord ur listan.
create or replace function private.handle_reserved(p_handle text)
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
    or private.handle_has_banned_word(p_handle)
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

-- Felet appen känner igen: 23514 med meddelandet banned_words.
create function private.raise_banned_words()
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'banned_words' using errcode = '23514',
    detail = 'Texten innehåller ord som inte är tillåtna.';
end;
$$;
revoke all on function private.raise_banned_words() from public;
grant execute on function private.raise_banned_words() to anon, authenticated;

-- Samlingar och önskelistor: namn och beskrivning.
create function private.check_collection_words()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if (tg_op = 'INSERT' or new.name is distinct from old.name) and private.has_banned_word(new.name) then
    perform private.raise_banned_words();
  end if;
  if (tg_op = 'INSERT' or new.description is distinct from old.description) and private.has_banned_word(new.description) then
    perform private.raise_banned_words();
  end if;
  return new;
end;
$$;
revoke all on function private.check_collection_words() from public, anon, authenticated;

create trigger collections_check_words before insert or update of name, description on public.collections
  for each row execute function private.check_collection_words();

-- Anteckningen på en önskelistrad.
create function private.check_item_words()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if (tg_op = 'INSERT' or new.note is distinct from old.note) and private.has_banned_word(new.note) then
    perform private.raise_banned_words();
  end if;
  return new;
end;
$$;
revoke all on function private.check_item_words() from public, anon, authenticated;

create trigger collection_items_check_words before insert or update of note on public.collection_items
  for each row execute function private.check_item_words();

-- ===========================================================================
-- 2. Riktlinjer och 5. dölj: kolumnerna på profiles och collections
-- ===========================================================================

alter table public.profiles
  add column guidelines_accepted_at timestamptz,
  add column guidelines_version text,
  -- Dolt av Kroona-admin (brief 145): tidpunkten. Admin och det dolda ligger i private.hidden_content.
  add column name_hidden_at timestamptz,
  add column bio_hidden_at timestamptz,
  add column avatar_hidden_at timestamptz,
  add column cover_hidden_at timestamptz;

alter table public.collections
  add column hidden_by_kroona_at timestamptz,
  add column hidden_by uuid references auth.users (id) on delete set null;

-- Den aktuella versionen av riktlinjerna (appens GUIDELINES_VERSION).
create function private.guidelines_version()
returns text
language sql
immutable
set search_path = ''
as $$
  select '2026-12'::text;
$$;
grant execute on function private.guidelines_version() to anon, authenticated;

-- Har den inloggade godkänt den aktuella versionen?
create function private.guidelines_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.guidelines_accepted_at is not null and p.guidelines_version = private.guidelines_version()
    from public.profiles p where p.id = (select auth.uid())
  ), false);
$$;
revoke all on function private.guidelines_ok() from public;
grant execute on function private.guidelines_ok() to anon, authenticated;

create function private.raise_guidelines_required()
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'guidelines_required' using errcode = '42501',
    detail = 'Godkänn Kroonas riktlinjer för att publicera.';
end;
$$;
revoke all on function private.raise_guidelines_required() from public;
grant execute on function private.raise_guidelines_required() to anon, authenticated;

-- Det dolda innehållet (bio, profilbild, omslagsbild, visningsnamn), för
-- ägaren och portalen. Ingen annan läser det.
create table private.hidden_content (
  user_id uuid not null references auth.users (id) on delete cascade,
  part text not null check (part in ('name', 'bio', 'avatar', 'cover')),
  value text,
  hidden_at timestamptz not null default now(),
  hidden_by uuid references auth.users (id) on delete set null,
  primary key (user_id, part)
);
revoke all on private.hidden_content from public, anon, authenticated;

-- Ägaren ändrar en dold del: flaggan och det sparade tas bort. Bara den egna.
create function private.forget_hidden(p_part text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.hidden_content h where h.user_id = (select auth.uid()) and h.part = p_part;
$$;
revoke all on function private.forget_hidden(text) from public;
grant execute on function private.forget_hidden(text) to authenticated;

-- Profilen via API:t (körs efter check_*-triggrarna, i bokstavsordning):
-- - riktlinjernas kolumner och dölj-flaggorna kan inte sättas av användaren,
-- - ändrar ägaren en dold del försvinner flaggan för den delen,
-- - publicera (göra profilen publik, ändra namn, användarnamn, bio, kanaler
--   eller bilder) kräver godkända riktlinjer.
create function private.check_profile_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.guidelines_accepted_at := null;
    new.guidelines_version := null;
    new.name_hidden_at := null;
    new.bio_hidden_at := null;
    new.avatar_hidden_at := null;
    new.cover_hidden_at := null;
    return new;
  end if;
  new.guidelines_accepted_at := old.guidelines_accepted_at;
  new.guidelines_version := old.guidelines_version;

  if (new.is_public and not old.is_public)
    or new.name is distinct from old.name
    or new.handle is distinct from old.handle
    or new.bio is distinct from old.bio
    or new.social is distinct from old.social
    or new.avatar_url is distinct from old.avatar_url
    or new.cover_url is distinct from old.cover_url then
    if not private.guidelines_ok() then
      perform private.raise_guidelines_required();
    end if;
  end if;

  new.name_hidden_at := case when new.name is distinct from old.name then null else old.name_hidden_at end;
  new.bio_hidden_at := case when new.bio is distinct from old.bio then null else old.bio_hidden_at end;
  new.avatar_hidden_at := case when new.avatar_url is distinct from old.avatar_url then null else old.avatar_hidden_at end;
  new.cover_hidden_at := case when new.cover_url is distinct from old.cover_url then null else old.cover_hidden_at end;
  if old.name_hidden_at is not null and new.name_hidden_at is null then perform private.forget_hidden('name'); end if;
  if old.bio_hidden_at is not null and new.bio_hidden_at is null then perform private.forget_hidden('bio'); end if;
  if old.avatar_hidden_at is not null and new.avatar_hidden_at is null then perform private.forget_hidden('avatar'); end if;
  if old.cover_hidden_at is not null and new.cover_hidden_at is null then perform private.forget_hidden('cover'); end if;
  return new;
end;
$$;
revoke all on function private.check_profile_moderation() from public, anon, authenticated;

create trigger profiles_moderation before insert or update on public.profiles
  for each row execute function private.check_profile_moderation();

-- Ordfiltret på visningsnamn och bio (efter check_profile_name och
-- check_profile_extras, som normaliserar texten).
create function private.check_profile_words()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if (tg_op = 'INSERT' or new.name is distinct from old.name) and private.has_banned_word(new.name) then
    perform private.raise_banned_words();
  end if;
  if (tg_op = 'INSERT' or new.bio is distinct from old.bio) and private.has_banned_word(new.bio) then
    perform private.raise_banned_words();
  end if;
  return new;
end;
$$;
revoke all on function private.check_profile_words() from public, anon, authenticated;

create trigger profiles_check_words before insert or update of name, bio on public.profiles
  for each row execute function private.check_profile_words();

-- Samlingar via API:t: dölj-flaggan kan inte ändras av ägaren (en dold
-- samling är dold tills admin visar den igen), och en samling görs publik
-- bara med godkända riktlinjer.
create function private.check_collection_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.hidden_by_kroona_at := null;
    new.hidden_by := null;
    if new.visibility = 'public' and not private.guidelines_ok() then
      perform private.raise_guidelines_required();
    end if;
    return new;
  end if;
  new.hidden_by_kroona_at := old.hidden_by_kroona_at;
  new.hidden_by := old.hidden_by;
  if new.visibility = 'public' and old.visibility <> 'public' and not private.guidelines_ok() then
    perform private.raise_guidelines_required();
  end if;
  return new;
end;
$$;
revoke all on function private.check_collection_moderation() from public, anon, authenticated;

create trigger collections_moderation before insert or update on public.collections
  for each row execute function private.check_collection_moderation();

-- Godkänn riktlinjerna (inloggningsarket och arket vid start).
create function public.accept_guidelines(p_version text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.real_user();
begin
  if me is null then
    return 'denied';
  end if;
  if p_version is distinct from private.guidelines_version() then
    return 'invalid';
  end if;
  update public.profiles set guidelines_accepted_at = now(), guidelines_version = p_version where id = me;
  return 'ok';
end;
$$;

-- ===========================================================================
-- 3. Blockera
-- ===========================================================================

create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon;
revoke insert, update, delete, truncate on public.blocks from authenticated;
grant select on public.blocks to authenticated;

-- Bara den som blockerar ser raden. Den blockerade får aldrig veta.
create policy "Egna blockeringar" on public.blocks
  for select to authenticated
  using (blocker_id = (select auth.uid()));

-- Finns en blockering åt något håll mellan den inloggade och personen?
create function private.blocked_between(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p_other)
       or (b.blocker_id = p_other and b.blocked_id = (select auth.uid()))
  );
$$;
revoke all on function private.blocked_between(uuid) from public;
grant execute on function private.blocked_between(uuid) to anon, authenticated;

-- Mellan två bestämda personer (för funktioner som inte utgår från tittaren).
create function private.blocked_pair(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;
revoke all on function private.blocked_pair(uuid, uuid) from public, anon, authenticated;

-- Profilen: som i 20261222120000, men aldrig vid en blockering åt något håll.
drop policy "Publika profiler, den egna och följda" on public.profiles;
create policy "Publika profiler, den egna och följda" on public.profiles
  for select to anon, authenticated
  using (
    id = (select auth.uid())
    or ((is_public or private.viewer_follows(id)) and not private.blocked_between(id))
  );

-- Vem ser profilen och dess samlingar märkta Publik: som i 20261222120000,
-- men inte vid en blockering.
create or replace function private.can_see_profile(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user = (select auth.uid())
    or (
      not private.blocked_between(p_user)
      and (
        coalesce((select p.is_public from public.profiles p where p.id = p_user), false)
        or exists (
          select 1 from public.follows f
          where f.user_id = (select auth.uid()) and f.target_type = 'person' and f.target_id = p_user
        )
      )
    );
$$;

-- Samlingar märkta Publik: dessutom inte dolda av Kroona (ägaren ser sina).
drop policy "Publika samlingar och egna" on public.collections;
create policy "Publika samlingar och egna" on public.collections
  for select to anon, authenticated
  using (
    (visibility = 'public' and hidden_by_kroona_at is null
      and (owner_user_id is null or (select private.can_see_profile(owner_user_id))))
    or owner_user_id = (select auth.uid())
    or (owner_organization_id is not null and (select private.is_org_member(owner_organization_id)))
  );

drop policy "Delade önskelistor för mottagare" on public.collections;
create policy "Delade önskelistor för mottagare" on public.collections
  for select to authenticated
  using (kind = 'wishlist' and hidden_by_kroona_at is null and (select private.is_wishlist_member(id)));

-- Går att följa: som i 20261222120000, men inte vid en blockering.
create or replace function private.followable(p_target uuid, p_me uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_target <> p_me
    and exists (select 1 from public.profiles p where p.id = p_target)
    and exists (select 1 from auth.users u where u.id = p_target and not u.is_anonymous)
    and not private.blocked_pair(p_target, p_me);
$$;

-- Direkt i follows (publik profil, 20261222120000): inte heller vid en blockering.
drop policy "Följa person kräver publik profil" on public.follows;
create policy "Följa person kräver publik profil" on public.follows
  as restrictive for insert to authenticated
  with check (
    target_type <> 'person'
    or (
      target_id <> (select auth.uid())
      and (select private.profile_is_public(target_id))
      and not (select private.blocked_between(target_id))
    )
  );

-- Listorna över förfrågningar och följare: aldrig någon med en blockering
-- (raderna tas bort vid blockeringen; det här är ett extra skydd).
create or replace function public.follow_requests_list()
returns table (user_id uuid, name text, handle text, avatar_url text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.handle, p.avatar_url, r.created_at
  from public.follow_requests r
  join public.profiles p on p.id = r.requester_id
  where r.target_id = private.real_user() and not private.blocked_pair(r.requester_id, r.target_id)
  order by r.created_at desc;
$$;

create or replace function public.followers_list()
returns table (user_id uuid, name text, handle text, avatar_url text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.handle, p.avatar_url, f.created_at
  from public.follows f
  join public.profiles p on p.id = f.user_id
  where f.target_type = 'person' and f.target_id = private.real_user()
    and not private.blocked_pair(f.user_id, f.target_id)
  order by f.created_at desc;
$$;

-- Profildetalj: som i 20261222130000_profile_view_fix, men en blockering åt
-- något håll svarar som en profil som inte finns (null).
create or replace function public.profile_view(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with target as (
    select p.* from public.profiles p
    where (p.handle = lower(p_key) or p.slug = p_key or p.id::text = p_key)
      and not private.blocked_between(p.id)
    order by (p.handle = lower(p_key)) desc nulls last
    limit 1
  )
  select jsonb_build_object(
    'id', t.id,
    'slug', t.slug,
    'name', t.name,
    'handle', t.handle,
    'bio', t.bio,
    'initial', t.initial,
    'avatar_url', t.avatar_url,
    'cover_url', t.cover_url,
    'social', t.social,
    'is_public', t.is_public,
    'followers', (select count(*)::int from public.follows f where f.target_type = 'person' and f.target_id = t.id),
    'following', exists (
      select 1 from public.follows f
      where f.user_id = (select auth.uid()) and f.target_type = 'person' and f.target_id = t.id
    ),
    'requested', exists (
      select 1 from public.follow_requests r where r.requester_id = (select auth.uid()) and r.target_id = t.id
    ),
    'can_see', private.can_see_profile(t.id),
    'collections', (
      select count(*)::int from public.collections c
      where c.owner_user_id = t.id and c.kind = 'collection' and c.visibility = 'public'
        and c.hidden_by_kroona_at is null
    )
  )
  from target t;
$$;

-- Gå med i en delad önskelista: som i 20261218100000, men en blockering
-- mellan mottagaren och ägaren svarar som en länk som inte finns.
create or replace function public.wishlist_join(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  link public.wishlist_links%rowtype;
  owner_id uuid;
  me uuid := (select auth.uid());
  added integer;
begin
  select * into link from public.wishlist_links l where l.token = p_token and l.revoked_at is null;
  if not found then
    return jsonb_build_object('status', 'invalid', 'collection_id', null);
  end if;
  select c.owner_user_id into owner_id from public.collections c where c.id = link.collection_id;
  if me is not null and private.blocked_pair(me, owner_id) then
    return jsonb_build_object('status', 'invalid', 'collection_id', null);
  end if;
  if me is null or (select private.real_user()) is null then
    return jsonb_build_object('status', 'guest', 'collection_id', null);
  end if;
  if owner_id = me then
    return jsonb_build_object('status', 'owner', 'collection_id', link.collection_id);
  end if;
  insert into public.wishlist_members (collection_id, user_id, link_id)
  values (link.collection_id, me, link.id)
  on conflict do nothing;
  get diagnostics added = row_count;
  return jsonb_build_object('status', case when added = 1 then 'joined' else 'already' end, 'collection_id', link.collection_id);
end;
$$;

-- Blockera: i en transaktion bort med följningar och förfrågningar åt båda
-- hållen (och notiserna), mottagarskap och reservationer i varandras
-- önskelistor (utan notis), och följnotiser mellan dem.
create function public.block_user(p_target uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.real_user();
begin
  if me is null then
    return 'denied';
  end if;
  if p_target is null or p_target = me or not exists (select 1 from public.profiles p where p.id = p_target) then
    return 'invalid';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, p_target) on conflict do nothing;

  delete from public.follows f
  where f.target_type = 'person'
    and ((f.user_id = me and f.target_id = p_target) or (f.user_id = p_target and f.target_id = me));
  -- Förfrågningarnas notiser tas bort av triggern på follow_requests.
  delete from public.follow_requests r
  where (r.requester_id = me and r.target_id = p_target) or (r.requester_id = p_target and r.target_id = me);
  delete from public.notifications n
  where n.type in ('follow_new', 'follow_request', 'follow_accepted')
    and ((n.user_id = me and n.payload->>'user_id' = p_target::text)
      or (n.user_id = p_target and n.payload->>'user_id' = me::text));

  -- Önskelistor åt båda hållen: reservationer först, sedan mottagarskapet.
  delete from public.wishlist_reservations r
  using public.collections c
  where c.id = r.collection_id
    and ((c.owner_user_id = me and r.user_id = p_target) or (c.owner_user_id = p_target and r.user_id = me));
  delete from public.wishlist_members m
  using public.collections c
  where c.id = m.collection_id
    and ((c.owner_user_id = me and m.user_id = p_target) or (c.owner_user_id = p_target and m.user_id = me));
  return 'ok';
end;
$$;

-- Häv blockering. Ingen följning eller mottagarskap kommer tillbaka.
create function public.unblock_user(p_target uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.real_user();
begin
  if me is null then
    return 'denied';
  end if;
  delete from public.blocks b where b.blocker_id = me and b.blocked_id = p_target;
  return case when found then 'ok' else 'invalid' end;
end;
$$;

-- De man har blockerat, senast först (namn och bild som de ser ut nu).
create function public.blocked_list()
returns table (user_id uuid, name text, handle text, avatar_url text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.handle, p.avatar_url, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = private.real_user()
  order by b.created_at desc;
$$;

-- ===========================================================================
-- 4. Rapportera
-- ===========================================================================

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  target_type text not null check (target_type in ('profile', 'collection')),
  target_id uuid not null,
  reason text not null check (reason in ('inappropriate', 'spam', 'impersonation', 'other')),
  details text check (details is null or char_length(details) between 1 and 500),
  created_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz
);
create unique index reports_open_once on public.reports (reporter_id, target_type, target_id) where status = 'open';
create index reports_target_idx on public.reports (target_type, target_id, created_at desc);
alter table public.reports enable row level security;
-- Ingen policy: ingen läser rapporter via API:t, inte heller rapportören.
revoke all on public.reports from anon, authenticated;

-- Rapportera en profil eller en användares samling. 'ok', 'already' (en
-- öppen rapport från samma person på samma mål finns), 'denied' (inget
-- riktigt konto) eller 'invalid'. Annat kräver en text.
create function public.report_content(p_type text, p_target uuid, p_reason text, p_details text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.real_user();
  details text := nullif(btrim(p_details), '');
  added integer;
begin
  if me is null then
    return 'denied';
  end if;
  if p_reason not in ('inappropriate', 'spam', 'impersonation', 'other')
    or (p_reason = 'other' and details is null)
    or char_length(coalesce(details, '')) > 500 then
    return 'invalid';
  end if;
  if p_type = 'profile' then
    if p_target = me or not exists (select 1 from public.profiles p where p.id = p_target) then
      return 'invalid';
    end if;
  elsif p_type = 'collection' then
    if not exists (
      select 1 from public.collections c
      where c.id = p_target and c.owner_user_id is not null and c.owner_user_id <> me
    ) then
      return 'invalid';
    end if;
  else
    return 'invalid';
  end if;
  insert into public.reports (reporter_id, target_type, target_id, reason, details)
  values (me, p_type, p_target, p_reason, details)
  on conflict (reporter_id, target_type, target_id) where status = 'open' do nothing;
  get diagnostics added = row_count;
  return case when added = 1 then 'ok' else 'already' end;
end;
$$;

-- ===========================================================================
-- 5. Dölj: notisen och ägarens egna dolda delar
-- ===========================================================================

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'wishlist_item_removed', 'wishlist_quantity_reduced', 'wishlist_size_changed', 'wishlist_deleted',
  'follow_new', 'follow_request', 'follow_accepted', 'moderation_hidden'
));

-- Ägarens dolda delar med innehållet, så att ägaren ser sitt eget.
create function public.own_hidden_content()
returns table (part text, value text, hidden_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select h.part, h.value, h.hidden_at from private.hidden_content h where h.user_id = (select auth.uid());
$$;

-- ===========================================================================
-- 6. Portalen: Kroona-admin › Rapporter
-- ===========================================================================

-- Målets namn för listan.
create function private.report_target_summary(p_type text, p_target uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case p_type
    when 'profile' then (
      select jsonb_build_object('name', coalesce(h.value, p.name), 'handle', p.handle, 'exists', true)
      from public.profiles p
      left join private.hidden_content h on h.user_id = p.id and h.part = 'name'
      where p.id = p_target
    )
    else (
      select jsonb_build_object('name', c.name, 'owner_name', o.name, 'owner_handle', o.handle,
        'kind', c.kind, 'hidden', c.hidden_by_kroona_at is not null, 'exists', true)
      from public.collections c
      left join public.profiles o on o.id = c.owner_user_id
      where c.id = p_target
    )
  end;
$$;
revoke all on function private.report_target_summary(text, uuid) from public, anon, authenticated;

-- Rapporterna grupperade per mål, nyast först. p_status: 'open' eller 'handled'.
create function public.admin_reports(p_status text default 'open')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return coalesce((
    select jsonb_agg(g order by g->>'latest' desc)
    from (
      select jsonb_build_object(
        'target_type', r.target_type,
        'target_id', r.target_id,
        'target', coalesce(private.report_target_summary(r.target_type, r.target_id), jsonb_build_object('exists', false)),
        'count', count(*),
        'reasons', jsonb_agg(distinct r.reason),
        'latest', max(r.created_at),
        'status', case when bool_or(r.status = 'actioned') then 'actioned' when bool_or(r.status = 'open') then 'open' else 'dismissed' end
      ) as g
      from public.reports r
      where (p_status = 'open' and r.status = 'open') or (p_status <> 'open' and r.status <> 'open')
      group by r.target_type, r.target_id
    ) groups
  ), '[]'::jsonb);
end;
$$;

-- Ett mål: innehållet, de dolda delarna och alla rapporter.
create function public.admin_report(p_type text, p_target uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  content jsonb;
begin
  perform private.require_kroona_admin();
  if p_type = 'profile' then
    select jsonb_build_object(
      'id', p.id,
      'name', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'name'), p.name),
      'handle', p.handle,
      'bio', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'bio'), p.bio),
      'avatar_url', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'avatar'), p.avatar_url),
      'cover_url', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'cover'), p.cover_url),
      'social', p.social,
      'is_public', p.is_public,
      'hidden', jsonb_build_object(
        'name', p.name_hidden_at, 'bio', p.bio_hidden_at, 'avatar', p.avatar_hidden_at, 'cover', p.cover_hidden_at)
    ) into content
    from public.profiles p where p.id = p_target;
  else
    select jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'description', c.description,
      'cover_url', c.cover_url,
      'kind', c.kind,
      'visibility', c.visibility,
      'owner_name', o.name,
      'owner_handle', o.handle,
      'hidden_at', c.hidden_by_kroona_at,
      'products', coalesce((
        select jsonb_agg(jsonb_build_object('name', x.name, 'brand', x.brand, 'thumb_url', x.thumb) order by x.position)
        from (
          select p.name, b.name as brand, i.position,
            (select coalesce(pi.thumb_url, pi.url) from public.product_images pi where pi.product_id = p.id order by pi.position limit 1) as thumb
          from public.collection_items i
          join public.products p on p.id = i.product_id
          join public.brands b on b.id = p.brand_id
          where i.collection_id = c.id
          order by i.position, i.added_at
          limit 8
        ) x
      ), '[]'::jsonb)
    ) into content
    from public.collections c
    left join public.profiles o on o.id = c.owner_user_id
    where c.id = p_target;
  end if;
  return jsonb_build_object(
    'target_type', p_type,
    'target_id', p_target,
    'content', content,
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'reason', r.reason, 'details', r.details, 'created_at', r.created_at,
        'status', r.status, 'handled_at', r.handled_at,
        'reporter_handle', rp.handle
      ) order by r.created_at desc)
      from public.reports r
      left join public.profiles rp on rp.id = r.reporter_id
      where r.target_type = p_type and r.target_id = p_target
    ), '[]'::jsonb)
  );
end;
$$;

-- Markera målets öppna rapporter som hanterade.
create function private.handle_reports(p_type text, p_target uuid, p_status text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.reports
  set status = p_status, handled_by = (select auth.uid()), handled_at = now()
  where target_type = p_type and target_id = p_target and status = 'open';
$$;
revoke all on function private.handle_reports(text, uuid, text) from public, anon, authenticated;

-- Avfärda: målets öppna rapporter blir dismissed.
create function public.admin_dismiss_reports(p_type text, p_target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  perform private.handle_reports(p_type, p_target, 'dismissed');
end;
$$;

-- Dölj en del av en profil: innehållet flyttas till private.hidden_content,
-- kolumnen töms (visningsnamnet blir "Användare"), flaggan sätts, rapporterna
-- blir actioned och ägaren får en notis.
create function public.admin_hide_profile_part(p_user uuid, p_part text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_value text;
begin
  perform private.require_kroona_admin();
  if p_part not in ('name', 'bio', 'avatar', 'cover') then
    raise exception 'Okänd del: %', p_part using errcode = '22023';
  end if;
  select case p_part when 'name' then p.name when 'bio' then p.bio when 'avatar' then p.avatar_url else p.cover_url end
  into current_value
  from public.profiles p where p.id = p_user;
  if not found then
    raise exception 'Profilen finns inte' using errcode = 'P0002';
  end if;
  -- Redan dold: det sparade ligger kvar (kolumnen är redan tömd).
  if not exists (select 1 from private.hidden_content h where h.user_id = p_user and h.part = p_part) then
    insert into private.hidden_content (user_id, part, value, hidden_by)
    values (p_user, p_part, current_value, (select auth.uid()));
  end if;
  update public.profiles set
    name = case when p_part = 'name' then 'Användare' else name end,
    name_hidden_at = case when p_part = 'name' then now() else name_hidden_at end,
    bio = case when p_part = 'bio' then null else bio end,
    bio_hidden_at = case when p_part = 'bio' then now() else bio_hidden_at end,
    avatar_url = case when p_part = 'avatar' then null else avatar_url end,
    avatar_hidden_at = case when p_part = 'avatar' then now() else avatar_hidden_at end,
    cover_url = case when p_part = 'cover' then null else cover_url end,
    cover_hidden_at = case when p_part = 'cover' then now() else cover_hidden_at end
  where id = p_user;
  perform private.handle_reports('profile', p_user, 'actioned');
  insert into public.notifications (user_id, type, payload)
  values (p_user, 'moderation_hidden', jsonb_build_object('part', p_part));
end;
$$;

-- Dölj en hel samling tills admin visar den igen.
create function public.admin_hide_collection(p_collection uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
  list_name text;
begin
  perform private.require_kroona_admin();
  update public.collections set hidden_by_kroona_at = now(), hidden_by = (select auth.uid())
  where id = p_collection and owner_user_id is not null
  returning owner_user_id, name into owner_id, list_name;
  if owner_id is null then
    raise exception 'Samlingen finns inte eller ägs inte av en användare' using errcode = 'P0002';
  end if;
  perform private.handle_reports('collection', p_collection, 'actioned');
  insert into public.notifications (user_id, type, payload)
  values (owner_id, 'moderation_hidden', jsonb_build_object('part', 'collection', 'list_name', list_name, 'collection_id', p_collection));
end;
$$;

create function public.admin_show_collection(p_collection uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  update public.collections set hidden_by_kroona_at = null, hidden_by = null where id = p_collection;
end;
$$;

-- ===========================================================================
-- Rättigheter
-- ===========================================================================

revoke all on function
  public.accept_guidelines(text), public.block_user(uuid), public.unblock_user(uuid), public.blocked_list(),
  public.report_content(text, uuid, text, text), public.own_hidden_content(),
  public.admin_reports(text), public.admin_report(text, uuid), public.admin_dismiss_reports(text, uuid),
  public.admin_hide_profile_part(uuid, text), public.admin_hide_collection(uuid), public.admin_show_collection(uuid)
from public, anon;
grant execute on function
  public.accept_guidelines(text), public.block_user(uuid), public.unblock_user(uuid), public.blocked_list(),
  public.report_content(text, uuid, text, text), public.own_hidden_content(),
  public.admin_reports(text), public.admin_report(text, uuid), public.admin_dismiss_reports(text, uuid),
  public.admin_hide_profile_part(uuid, text), public.admin_hide_collection(uuid), public.admin_show_collection(uuid)
to authenticated, service_role;
