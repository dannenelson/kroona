-- Brief 144b: följa, följförfrågningar och följare (spec-forslag H3, wireframes §4, §9).
--
-- En följning av en person är en rad i follows, och det är samma sak som en
-- godkänd följare. Publik profil: följningen skapas direkt. Privat profil:
-- en förfrågan i follow_requests som ägaren godkänner (blir en följning) eller
-- nekar (tas bort, utan spår för den som frågade). De som följer ser en privat
-- profil och dess samlingar märkta Publik som om den vore publik.

-- ---------------------------------------------------------------------------
-- 1. Förfrågningarna
-- ---------------------------------------------------------------------------

create table public.follow_requests (
  requester_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requester_id, target_id),
  check (requester_id <> target_id)
);
create index follow_requests_target_idx on public.follow_requests (target_id, created_at desc);
alter table public.follow_requests enable row level security;
revoke all on public.follow_requests from anon;
-- Bara funktionerna nedan skriver.
revoke insert, update, delete, truncate on public.follow_requests from authenticated;

create policy "Egna förfrågningar, båda parter" on public.follow_requests
  for select to authenticated
  using (requester_id = (select auth.uid()) or target_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 2. Vem ser en profil och dess samlingar: ägaren, alla om den är publik,
--    och de som följer den.
-- ---------------------------------------------------------------------------

-- Följer tittaren personen? security definer: läser follows oavsett RLS och
-- rättigheter (policyn på profiles gäller även anon).
create function private.viewer_follows(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.follows f
    where f.user_id = (select auth.uid()) and f.target_type = 'person' and f.target_id = p_user
  );
$$;
revoke all on function private.viewer_follows(uuid) from public;
grant execute on function private.viewer_follows(uuid) to anon, authenticated;

-- security definer: läser profilen och följningen oavsett RLS.
create function private.can_see_profile(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user = (select auth.uid())
    or coalesce((select p.is_public from public.profiles p where p.id = p_user), false)
    or exists (
      select 1 from public.follows f
      where f.user_id = (select auth.uid()) and f.target_type = 'person' and f.target_id = p_user
    );
$$;
revoke all on function private.can_see_profile(uuid) from public;
grant execute on function private.can_see_profile(uuid) to anon, authenticated;

-- Profilen: hela raden för ägaren, publika profiler och följarna. Andra får
-- bara toppen av en privat profil, via public.profile_view nedan.
drop policy "Publika profiler och den egna" on public.profiles;
create policy "Publika profiler, den egna och följda" on public.profiles
  for select to anon, authenticated
  using (
    is_public
    or id = (select auth.uid())
    or private.viewer_follows(id)
  );

-- Samlingar märkta Publik: ägarens profil är publik, eller tittaren följer ägaren.
drop policy "Publika samlingar och egna" on public.collections;
create policy "Publika samlingar och egna" on public.collections
  for select to anon, authenticated
  using (
    (visibility = 'public' and (owner_user_id is null or (select private.can_see_profile(owner_user_id))))
    or owner_user_id = (select auth.uid())
    or (owner_organization_id is not null and (select private.is_org_member(owner_organization_id)))
  );

-- ---------------------------------------------------------------------------
-- 3. follows: en klient skapar bara en följning av en publik profil, och
--    aldrig av sig själv. Privata profiler går via funktionerna nedan.
-- ---------------------------------------------------------------------------

create policy "Följa person kräver publik profil" on public.follows
  as restrictive for insert to authenticated
  with check (
    target_type <> 'person'
    or (target_id <> (select auth.uid()) and (select private.profile_is_public(target_id)))
  );

-- ---------------------------------------------------------------------------
-- 4. Notiser: follow_new (till ägaren av en publik profil), follow_request
--    (till ägaren av en privat) och follow_accepted (till den som frågade).
--    Payload: den andras id, namn, handle och avatar.
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'wishlist_item_removed', 'wishlist_quantity_reduced', 'wishlist_size_changed', 'wishlist_deleted',
  'follow_new', 'follow_request', 'follow_accepted'
));
create index notifications_follow_idx on public.notifications (user_id, type, (payload->>'user_id'))
  where type in ('follow_new', 'follow_request', 'follow_accepted');

create function private.person_payload(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('user_id', p.id, 'name', p.name, 'handle', p.handle, 'avatar_url', p.avatar_url)
  from public.profiles p where p.id = p_user;
$$;
revoke all on function private.person_payload(uuid) from public, anon, authenticated;

-- Ny följning: "<namn> följer dig". Inte för de påhittade personerna, inte när
-- en förfrågan godkänns eller förfrågningar blir följningar (kroona.follow_quiet).
-- En tidigare notis från samma person ersätts, så att följ–sluta–följ inte ger flera.
create function private.notify_follow_new()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('kroona.follow_quiet', true), '') = 'on' then
    return null;
  end if;
  -- Bara riktiga konton (en gäst med notiser kan inte slås ihop, merge_guest).
  if exists (select 1 from public.profiles p where p.id = new.target_id and p.slug is null)
    and exists (select 1 from auth.users u where u.id = new.target_id and not u.is_anonymous) then
    delete from public.notifications n
    where n.user_id = new.target_id and n.type = 'follow_new' and n.payload->>'user_id' = new.user_id::text;
    insert into public.notifications (user_id, type, payload)
    values (new.target_id, 'follow_new', private.person_payload(new.user_id));
  end if;
  return null;
end;
$$;
revoke all on function private.notify_follow_new() from public, anon, authenticated;

create trigger follows_notify_new after insert on public.follows
  for each row when (new.target_type = 'person')
  execute function private.notify_follow_new();

-- Ny förfrågan: "<namn> vill följa dig".
create function private.notify_follow_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, type, payload)
  values (new.target_id, 'follow_request', private.person_payload(new.requester_id));
  return null;
end;
$$;
revoke all on function private.notify_follow_request() from public, anon, authenticated;

create trigger follow_requests_notify after insert on public.follow_requests
  for each row execute function private.notify_follow_request();

-- Förfrågan försvinner (dras tillbaka, godkänns, nekas, profilen blir publik
-- eller ett konto raderas): ägarens notis försvinner också.
create function private.remove_follow_request_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notifications n
  where n.user_id = old.target_id and n.type = 'follow_request' and n.payload->>'user_id' = old.requester_id::text;
  return null;
end;
$$;
revoke all on function private.remove_follow_request_notification() from public, anon, authenticated;

create trigger follow_requests_remove_notification after delete on public.follow_requests
  for each row execute function private.remove_follow_request_notification();

-- ---------------------------------------------------------------------------
-- 5. Privat → publik: väntande förfrågningar blir följningar, utan notiser.
--    Publik → privat: följningarna ligger kvar.
-- ---------------------------------------------------------------------------

create function private.accept_requests_when_public()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('kroona.follow_quiet', 'on', true);
  insert into public.follows (user_id, target_type, target_id, created_at)
  select r.requester_id, 'person', r.target_id, r.created_at
  from public.follow_requests r where r.target_id = new.id
  on conflict do nothing;
  delete from public.follow_requests r where r.target_id = new.id;
  perform set_config('kroona.follow_quiet', 'off', true);
  return null;
end;
$$;
revoke all on function private.accept_requests_when_public() from public, anon, authenticated;

create trigger profiles_accept_requests after update of is_public on public.profiles
  for each row when (new.is_public and not old.is_public)
  execute function private.accept_requests_when_public();

-- ---------------------------------------------------------------------------
-- 6. Funktionerna. Användaren ur JWT:n, riktigt konto krävs. Svar: 'ok',
--    'requested', 'already', 'denied' (inget riktigt konto) eller 'invalid'.
-- ---------------------------------------------------------------------------

-- Inloggad med ett riktigt konto? Annars null.
create function private.real_user()
returns uuid
language sql
stable
set search_path = ''
as $$
  select case when coalesce((select (auth.jwt()->>'is_anonymous')::boolean), true) then null else (select auth.uid()) end;
$$;
revoke all on function private.real_user() from public;
grant execute on function private.real_user() to authenticated;

-- Går att följa: en profil med ett riktigt konto bakom, inte den egna.
create function private.followable(p_target uuid, p_me uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_target <> p_me
    and exists (select 1 from public.profiles p where p.id = p_target)
    and exists (select 1 from auth.users u where u.id = p_target and not u.is_anonymous);
$$;
revoke all on function private.followable(uuid, uuid) from public, anon, authenticated;

-- Publik profil → följning ('ok'); privat → förfrågan ('requested').
create function public.follow_person(p_target uuid)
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
  if not private.followable(p_target, me) then
    return 'invalid';
  end if;
  if exists (select 1 from public.follows f where f.user_id = me and f.target_type = 'person' and f.target_id = p_target) then
    return 'already';
  end if;
  if private.profile_is_public(p_target) then
    insert into public.follows (user_id, target_type, target_id) values (me, 'person', p_target);
    return 'ok';
  end if;
  insert into public.follow_requests (requester_id, target_id) values (me, p_target) on conflict do nothing;
  return 'requested';
end;
$$;

create function public.unfollow_person(p_target uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    return 'denied';
  end if;
  delete from public.follows f where f.user_id = me and f.target_type = 'person' and f.target_id = p_target;
  return 'ok';
end;
$$;

create function public.withdraw_follow_request(p_target uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    return 'denied';
  end if;
  delete from public.follow_requests r where r.requester_id = me and r.target_id = p_target;
  return 'ok';
end;
$$;

-- Ägarens väntande förfrågningar, nyast först.
create function public.follow_requests_list()
returns table (user_id uuid, name text, handle text, avatar_url text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.handle, p.avatar_url, r.created_at
  from public.follow_requests r
  join public.profiles p on p.id = r.requester_id
  where r.target_id = private.real_user()
  order by r.created_at desc;
$$;

create function public.follow_requests_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.follow_requests r where r.target_id = private.real_user();
$$;

-- Godkänn: förfrågan blir en följning, och den som frågade får en notis.
create function public.approve_follow_request(p_requester uuid)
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
  delete from public.follow_requests r where r.requester_id = p_requester and r.target_id = me;
  if not found then
    return 'invalid';
  end if;
  perform set_config('kroona.follow_quiet', 'on', true);
  insert into public.follows (user_id, target_type, target_id) values (p_requester, 'person', me) on conflict do nothing;
  perform set_config('kroona.follow_quiet', 'off', true);
  insert into public.notifications (user_id, type, payload)
  values (p_requester, 'follow_accepted', private.person_payload(me));
  return 'ok';
end;
$$;

-- Neka: förfrågan tas bort. Ingen notis och inget spår för den som frågade.
create function public.decline_follow_request(p_requester uuid)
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
  delete from public.follow_requests r where r.requester_id = p_requester and r.target_id = me;
  return case when found then 'ok' else 'invalid' end;
end;
$$;

-- Ägarens följare, senast först.
create function public.followers_list()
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
  order by f.created_at desc;
$$;

-- Ta bort en följare, tyst.
create function public.remove_follower(p_user uuid)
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
  delete from public.follows f where f.user_id = p_user and f.target_type = 'person' and f.target_id = me;
  return case when found then 'ok' else 'invalid' end;
end;
$$;

-- En profil för Profildetalj, även en privat: toppen (som alla får se),
-- om den är publik, följarsiffran, och tittarens läge (följer, har frågat, får
-- se samlingarna). Nyckeln är handle, de påhittade personernas slug eller id.
-- Null om profilen inte finns eller saknar ett riktigt konto.
create function public.profile_view(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with target as (
    select p.* from public.profiles p
    where (p.handle = lower(p_key) or p.slug = p_key or p.id::text = p_key)
      and (p.handle is not null or p.slug is not null)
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
    )
  )
  from target t;
$$;

revoke all on function
  public.follow_person(uuid), public.unfollow_person(uuid), public.withdraw_follow_request(uuid),
  public.follow_requests_list(), public.follow_requests_count(),
  public.approve_follow_request(uuid), public.decline_follow_request(uuid),
  public.followers_list(), public.remove_follower(uuid), public.profile_view(text)
from public, anon;
grant execute on function
  public.follow_person(uuid), public.unfollow_person(uuid), public.withdraw_follow_request(uuid),
  public.follow_requests_list(), public.follow_requests_count(),
  public.approve_follow_request(uuid), public.decline_follow_request(uuid),
  public.followers_list(), public.remove_follower(uuid), public.profile_view(text)
to authenticated;
-- Toppen av en profil får alla se, även utan session.
grant execute on function public.profile_view(text) to anon;
