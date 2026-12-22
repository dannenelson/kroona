-- Rättelse till 20261222120000_follow_requests (brief 144b): profile_view
-- krävde handle eller slug även när profilen slås upp på id. Ett konto som är
-- riktigt från början (t.ex. db:verifys testkonton, skapade direkt i Auth) har
-- inget handle förrän det byter namn, så funktionen gav null och alla
-- kontroller som läser profilen föll. Kravet tas bort: en uppslagning på
-- handle eller slug kräver ändå att fältet finns, och på id visas bara toppen,
-- med samma regler för can_see som förut.
create or replace function public.profile_view(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with target as (
    select p.* from public.profiles p
    where p.handle = lower(p_key) or p.slug = p_key or p.id::text = p_key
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
