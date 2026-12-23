-- Brief 149: pausa ett konto (App Store 1.2). Kroona-admin pausar ett konto i
-- portalen och häver pausen. Under pausen:
-- - andra ser inte profilen eller de publika samlingarna, och delningslänkar
--   till personens önskelistor svarar som ogiltiga (appen och webben),
-- - de som redan är mottagare av en önskelista behåller den och sina
--   reservationer,
-- - personen kan inte publicera, ändra namn, användarnamn, bio, kanaler eller
--   bilder, följa eller be om att följa personer, godkänna följare, dela en
--   önskelista eller skapa en ny länk, gå med i andras listor eller reservera.
-- Inget raderas och ingen inställning ändras: när pausen hävs är allt som förut.
--
-- Funktionerna nedan är skrivna om från de aktuella definitionerna i databasen
-- (2026-12-23, efter 20261222180000). Varje ändring är märkt "Brief 149".

-- ===========================================================================
-- 1. Tabellen och den gemensamma kontrollen
-- ===========================================================================

create table private.account_pauses (
  id uuid primary key default gen_random_uuid(),
  -- Påhittade personer har också en profil; raderna försvinner med kontot.
  user_id uuid not null references public.profiles (id) on delete cascade,
  paused_at timestamptz not null default now(),
  paused_by uuid references auth.users (id) on delete set null,
  note text check (note is null or char_length(note) between 1 and 500),
  lifted_at timestamptz,
  lifted_by uuid references auth.users (id) on delete set null,
  check (lifted_at is null or lifted_at >= paused_at)
);
-- Högst en aktiv paus per person; används också av is_paused.
create unique index account_pauses_active on private.account_pauses (user_id) where lifted_at is null;
create index account_pauses_user_idx on private.account_pauses (user_id, paused_at desc);
alter table private.account_pauses enable row level security;
revoke all on private.account_pauses from public, anon, authenticated;

-- Är personen pausad just nu? Används av policyer, triggrar och funktioner.
create function private.is_paused(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user is not null and exists (
    select 1 from private.account_pauses a where a.user_id = p_user and a.lifted_at is null
  );
$$;
revoke all on function private.is_paused(uuid) from public;
grant execute on function private.is_paused(uuid) to anon, authenticated;

-- Syns personen inte för tittaren? Pausad och inte tittaren själv.
create function private.paused_for_viewer(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user is distinct from (select auth.uid()) and private.is_paused(p_user);
$$;
revoke all on function private.paused_for_viewer(uuid) from public;
grant execute on function private.paused_for_viewer(uuid) to anon, authenticated;

-- Felet appen känner igen: 42501 med meddelandet account_paused.
create function private.raise_account_paused()
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'account_paused' using errcode = '42501',
    detail = 'Ditt konto är pausat.';
end;
$$;
revoke all on function private.raise_account_paused() from public;
grant execute on function private.raise_account_paused() to anon, authenticated;

-- Det egna läget: pausad och sedan när. Aldrig anteckningen eller vem.
create function public.account_pause_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'paused', a.paused_at is not null,
    'since', a.paused_at
  )
  from (select 1) x
  left join private.account_pauses a on a.user_id = (select auth.uid()) and a.lifted_at is null;
$$;

-- ===========================================================================
-- 2. Andra ser inte profilen eller samlingarna
-- ===========================================================================

-- Profilen: som i 20261222150000, men inte en pausad (utom för personen själv).
drop policy "Publika profiler, den egna och följda" on public.profiles;
create policy "Publika profiler, den egna och följda" on public.profiles
  for select to anon, authenticated
  using (
    id = (select auth.uid())
    or ((is_public or private.viewer_follows(id)) and not private.blocked_between(id) and not private.is_paused(id))
  );

-- Vem ser profilen och dess samlingar märkta Publik (används av policyn på
-- collections): som i 20261222150000. Brief 149: inte en pausad.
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
      and not private.is_paused(p_user)
      and (
        coalesce((select p.is_public from public.profiles p where p.id = p_user), false)
        or exists (
          select 1 from public.follows f
          where f.user_id = (select auth.uid()) and f.target_type = 'person' and f.target_id = p_user
        )
      )
    );
$$;

-- Profildetalj: som i 20261222150000. Brief 149: en pausad svarar som en
-- profil som inte finns (utom för personen själv), och pausade följare räknas inte.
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
      and not private.paused_for_viewer(p.id)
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
    'followers', (
      select count(*)::int from public.follows f
      where f.target_type = 'person' and f.target_id = t.id and not private.is_paused(f.user_id)
    ),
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

-- Följare: som i 20261222150000. Brief 149: utan pausade.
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
    and not private.is_paused(f.user_id)
  order by f.created_at desc;
$$;

-- Förfrågningar: som i 20261222150000. Brief 149: utan pausade (de ligger kvar
-- och syns igen när pausen hävs).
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
    and not private.is_paused(r.requester_id)
  order by r.created_at desc;
$$;

-- Siffran på Inställningar: som i 20261222120000. Brief 149: räknar som
-- follow_requests_list (blockerade och pausade räknas inte).
create or replace function public.follow_requests_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.follow_requests r
  where r.target_id = private.real_user()
    and not private.blocked_pair(r.requester_id, r.target_id)
    and not private.is_paused(r.requester_id);
$$;

-- Hem-hyllornas samlingar: som i den aktuella versionen. Brief 149: inte
-- samlingar som ägs av en pausad (utom för ägaren själv).
create or replace function public.collection_summaries(slugs text[] default null::text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cols as (
    select c.id, c.slug, c.position, c.selection_mode, c.rule_brand_id, st.name as rule_style
    from public.collections c
    left join public.styles st on st.id = c.rule_style_id
    where c.visibility = 'public' and (slugs is null or c.slug = any (slugs))
      and not private.paused_for_viewer(c.owner_user_id)
  ),
  members as (
    select cols.id as collection_id, pl.*
    from cols
    join public.collection_items ci on ci.collection_id = cols.id and cols.selection_mode = 'handpicked'
    join private.product_list pl on pl.id = ci.product_id
    union all
    select cols.id, pl.*
    from cols
    join private.product_list pl
      on cols.selection_mode = 'rule'
     and (cols.rule_brand_id is null or pl.brand_id = cols.rule_brand_id)
     and (cols.rule_style is null or pl.style = cols.rule_style)
  ),
  summary as (
    select m.collection_id, count(*)::int as n,
      (count(*) filter (where not m.initial_load and m.first_seen_at > now() - interval '30 days'))::int as new_n,
      (array_agg(coalesce(m.thumb_url, m.image_url, '') order by m.catalog_rank))[1:4] as images
    from members m group by m.collection_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', cols.slug, 'count', coalesce(s.n, 0), 'newCount', coalesce(s.new_n, 0), 'images', to_jsonb(coalesce(s.images, '{}')))
    order by cols.position), '[]'::jsonb)
  from cols left join summary s on s.collection_id = cols.id;
$$;

-- Listmotorns urval: som i den aktuella versionen. Brief 149: en samling som
-- ägs av en pausad ger inga produkter, utom för ägaren själv och för den som
-- redan är mottagare (önskelistor).
create or replace function private.lp_select(p jsonb)
returns table (id uuid, ord bigint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_q boolean := p ? 'q';
  v_words text[] := private.search_words(p->>'q');
  v_regexes text[];
  v_cat uuid;
  v_used boolean := coalesce((p->>'used')::boolean, false);
  v_area boolean := p ? 'area';
  v_area_cats uuid[] := '{}';
  v_area_styles text[] := '{}';
  v_brand text := p->>'brand';
  v_seller text := p->>'seller';
  v_coll boolean := p ? 'collection';
  v_coll_ids uuid[];
  v_rule_brand text;
  v_rule_style text;
  v_similar boolean := p ? 'similar_to';
  v_base private.product_list%rowtype;
  v_exclude text := p->>'exclude_product';
  v_mode public.selection_mode;
  v_coll_id uuid;
  v_root text := p->>'root';
  v_types text[] := private.jtext(p, 'types');
  v_styles text[] := private.jtext(p, 'styles');
  v_new_only boolean := coalesce((p->>'new_only')::boolean, false);
  v_like boolean := p ? 'like_products';
  v_like_ids uuid[] := '{}';
  v_like_cats uuid[] := '{}';
  v_like_brands uuid[] := '{}';
begin
  if v_q then
    if cardinality(v_words) = 0 then
      return; -- inga sökord: inga träffar (som searchProducts)
    end if;
    select array_agg(private.variants_regex(private.search_variants(w))) into v_regexes from unnest(v_words) w;
  end if;
  if p ? 'category' then
    select c.id into v_cat from public.categories c where c.slug = p->>'category';
    if v_cat is null then return; end if;
  end if;
  if v_area then
    if not exists (select 1 from public.areas a where a.slug = p->>'area') then return; end if;
    select coalesce(array_agg(ac.category_id), '{}') into v_area_cats
    from public.areas a join public.area_categories ac on ac.area_id = a.id where a.slug = p->>'area';
    select coalesce(array_agg(s.name), '{}') into v_area_styles
    from public.areas a join public.area_styles ast on ast.area_id = a.id join public.styles s on s.id = ast.style_id
    where a.slug = p->>'area';
  end if;
  if v_coll then
    select c.id, c.selection_mode, b.name, s.name into v_coll_id, v_mode, v_rule_brand, v_rule_style
    from public.collections c
    left join public.brands b on b.id = c.rule_brand_id
    left join public.styles s on s.id = c.rule_style_id
    where c.slug = p->>'collection' and c.visibility = 'public'
      -- Brief 149: inte en pausads samling, utom för ägaren och mottagare.
      and (not private.paused_for_viewer(c.owner_user_id) or private.is_wishlist_member(c.id));
    if v_coll_id is null then return; end if;
    if v_mode = 'handpicked' then
      select coalesce(array_agg(ci.product_id), '{}') into v_coll_ids from public.collection_items ci where ci.collection_id = v_coll_id;
    end if;
  end if;
  if v_similar then
    select * into v_base from private.product_list pl where pl.slug = p->>'similar_to';
    if v_base.id is null then return; end if;
  end if;
  if v_like then
    select coalesce(array_agg(pr.id), '{}'),
      coalesce(array_agg(distinct pr.category_id) filter (where pr.category_id is not null), '{}'),
      coalesce(array_agg(distinct pr.brand_id) filter (where pr.brand_id is not null), '{}')
    into v_like_ids, v_like_cats, v_like_brands
    from public.products pr where pr.slug = any (private.jtext(p, 'like_products'));
    if cardinality(v_like_ids) = 0 then return; end if;
  end if;

  return query
  select pl.id,
    case
      -- Sökning: fler ord som träffar i namnet först, sedan katalogens ordning.
      when v_q then
        (cardinality(v_words) - (select count(*) from unnest(v_regexes) rx where lower(pl.name) ~ rx)) * 1000000 + pl.catalog_rank
      -- Liknande: stil (2) och typ (1), sedan katalogens ordning.
      when v_similar then
        (3 - ((case when coalesce(pl.style, '') = coalesce(v_base.style, '') then 2 else 0 end)
             + (case when v_base.type_key is not null and pl.type_key = v_base.type_key then 1 else 0 end))) * 1000000 + pl.catalog_rank
      -- Mer som: både kategori och varumärke, sedan kategori, sedan varumärke.
      when v_like then
        (3 - ((case when pl.category_path && v_like_cats then 2 else 0 end)
             + (case when pl.brand_id = any (v_like_brands) then 1 else 0 end))) * 1000000 + pl.catalog_rank
      else pl.catalog_rank
    end
  from private.product_list pl
  where (v_cat is null or pl.category_path @> array[v_cat])
    and (not v_used or pl.has_used)
    and (not v_area or (
      (cardinality(v_area_cats) = 0 or pl.category_path && v_area_cats)
      and (cardinality(v_area_styles) = 0 or pl.style = any (v_area_styles))
    ))
    and (v_brand is null or pl.brand = v_brand)
    and (v_seller is null or exists (select 1 from private.list_offers o where o.product_id = pl.id and o.seller_slug = v_seller))
    and (not v_coll or (
      case when v_mode = 'handpicked' then pl.id = any (v_coll_ids)
      else (v_rule_brand is null or pl.brand = v_rule_brand) and (v_rule_style is null or pl.style = v_rule_style) end
    ))
    and (not v_q or not exists (select 1 from unnest(v_regexes) rx where pl.search_text !~ rx))
    and (not v_similar or (
      pl.id <> v_base.id and pl.category_key = v_base.category_key
      and ((coalesce(pl.style, '') = coalesce(v_base.style, '')) or (v_base.type_key is not null and pl.type_key = v_base.type_key))
    ))
    and (v_exclude is null or pl.slug <> v_exclude)
    and (not v_like or (
      (pl.category_path && v_like_cats or pl.brand_id = any (v_like_brands))
      and pl.id <> all (v_like_ids)
    ))
    -- Idékortens urval (getProductsForFilter): rotkategori, typer, stilar, nyheter.
    and (v_root is null or pl.category_key = v_root)
    and (cardinality(v_types) = 0 or pl.type_key = any (v_types))
    and (cardinality(v_styles) = 0 or pl.style = any (v_styles))
    and (not v_new_only or (not pl.initial_load and pl.first_seen_at > now() - interval '30 days'));
end;
$$;

-- ===========================================================================
-- 3. Följa
-- ===========================================================================

-- Går att följa: som i 20261222150000. Brief 149: inte en pausad.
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
    and not private.blocked_pair(p_target, p_me)
    and not private.is_paused(p_target);
$$;

-- Direkt i follows: som i 20261222150000. Brief 149: inte en pausad person.
drop policy "Följa person kräver publik profil" on public.follows;
create policy "Följa person kräver publik profil" on public.follows
  as restrictive for insert to authenticated
  with check (
    target_type <> 'person'
    or (
      target_id <> (select auth.uid())
      and (select private.profile_is_public(target_id))
      and not (select private.blocked_between(target_id))
      and not (select private.is_paused(target_id))
    )
  );

-- Den pausade börjar själv följa en person via API:t: account_paused. Bara det
-- personen gör själv: triggrar och funktioner (security definer) rörs inte.
create function private.check_follow_paused()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated')
    and new.user_id = (select auth.uid())
    and private.is_paused(new.user_id) then
    perform private.raise_account_paused();
  end if;
  return new;
end;
$$;
revoke all on function private.check_follow_paused() from public, anon, authenticated;

create trigger follows_check_paused before insert on public.follows
  for each row when (new.target_type = 'person')
  execute function private.check_follow_paused();

-- Följ en person: som i 20261222120000. Brief 149: 'paused' när den som
-- följer är pausad (en pausad att följa svarar invalid via followable).
create or replace function public.follow_person(p_target uuid)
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
  if private.is_paused(me) then
    return 'paused';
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

-- Godkänn en förfrågan: som i 20261222120000. Brief 149: 'paused' när den
-- som godkänner är pausad; är den som bett om att följa pausad svarar den
-- 'invalid' och förfrågan ligger kvar.
create or replace function public.approve_follow_request(p_requester uuid)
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
  if private.is_paused(me) then
    return 'paused';
  end if;
  if private.is_paused(p_requester) then
    return 'invalid';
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

-- Profilen blir publik: väntande förfrågningar blir följningar (som i
-- 20261222120000). Brief 149: förfrågningar från pausade hoppas över och ligger kvar.
create or replace function private.accept_requests_when_public()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('kroona.follow_quiet', 'on', true);
  insert into public.follows (user_id, target_type, target_id, created_at)
  select r.requester_id, 'person', r.target_id, r.created_at
  from public.follow_requests r where r.target_id = new.id and not private.is_paused(r.requester_id)
  on conflict do nothing;
  delete from public.follow_requests r where r.target_id = new.id and not private.is_paused(r.requester_id);
  perform set_config('kroona.follow_quiet', 'off', true);
  return null;
end;
$$;

-- Följer-flödet: som i den aktuella versionen. Brief 149: inte en pausad
-- persons samlingar (utom för personen själv).
create or replace function public.follow_feed(params jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_keys text[] := coalesce(array(select jsonb_array_elements_text(params->'keys')), '{}');
  v_people text[] := coalesce(array(select jsonb_array_elements_text(params->'people')), '{}');
  v_state bigint := coalesce((params->>'seed')::bigint, 0) & 4294967295;
  v_filter jsonb := coalesce(params->'filter', '{"kind": "all"}');
  v_offset integer := greatest(coalesce((params->>'offset')::integer, 0), 0);
  v_limit integer := least(greatest(coalesce((params->>'limit')::integer, 24), 0), 100);
  v_followed uuid[];
  v_inspiration uuid[];
  v_a uuid[];
  v_b uuid[];
  v_feed uuid[] := '{}';
  v_take_a boolean;
  v_r double precision;
  ia integer := 1;
  ib integer := 1;
  v_area_ids uuid[];
begin
  -- (a) Det följda, i ordning efter första förekomst: nyckel för nyckel, sedan
  -- personerna (deras samlingar i samlingarnas ordning); katalogordning inom källan.
  with src as (
    select k.i as src, 0::bigint as sub, s.id, s.ord
    from unnest(v_keys) with ordinality as k(key, i)
    cross join lateral private.feed_source(k.key) s
    union all
    select cardinality(v_keys) + p.i, c.position, s.id, s.ord
    from unnest(v_people) with ordinality as p(person, i)
    join public.profiles pr on pr.slug = p.person and pr.is_public and not private.paused_for_viewer(pr.id)
    join public.collections c on c.owner_user_id = pr.id and c.visibility = 'public'
    cross join lateral private.lp_select(jsonb_build_object('collection', c.slug)) s
  ),
  firsts as (
    select distinct on (src.id) src.id, src.src, src.sub, src.ord from src order by src.id, src.src, src.sub, src.ord
  )
  select coalesce(array_agg(f.id order by f.src, f.sub, f.ord), '{}') into v_followed from firsts f;

  -- (b) Inspiration: inte följt, men samma rotkategori, stil eller typ som något
  -- följt (en följd produkt utan stil tar med alla utan stil), i katalogordning.
  with fol as (
    select pl.category_key, coalesce(pl.style, '') as style, pl.type_key
    from private.product_list pl where pl.id = any (v_followed)
  )
  select coalesce(array_agg(pl.id order by pl.catalog_rank), '{}') into v_inspiration
  from private.product_list pl
  where not (pl.id = any (v_followed))
    and (pl.category_key in (select category_key from fol)
      or coalesce(pl.style, '') in (select style from fol)
      or (pl.type_key is not null and pl.type_key in (select type_key from fol where type_key is not null)));

  -- Blanda (samma slumptalsföljd som i appen) och tura om.
  select s.state, s.shuffled into v_state, v_a from private.feed_shuffle(v_followed, v_state) s;
  select s.state, s.shuffled into v_state, v_b from private.feed_shuffle(v_inspiration, v_state) s;
  select r.state, r.value into v_state, v_r from private.feed_rand(v_state) r;
  v_take_a := v_r < 0.5;
  while ia <= cardinality(v_a) or ib <= cardinality(v_b) loop
    if (v_take_a and ia <= cardinality(v_a)) or ib > cardinality(v_b) then
      v_feed := v_feed || v_a[ia];
      ia := ia + 1;
    else
      v_feed := v_feed || v_b[ib];
      ib := ib + 1;
    end if;
    v_take_a := not v_take_a;
  end loop;

  -- Pillen (Alla, Mode, Hem & inredning, Begagnat eller ett område).
  if v_filter->>'kind' = 'area' then
    select coalesce(array_agg(s.id), '{}') into v_area_ids
    from private.lp_select(jsonb_build_object('area', v_filter->>'area')) s;
  end if;

  return (
    with feed as (
      select f.id, f.n from unnest(v_feed) with ordinality as f(id, n)
      join private.product_list pl on pl.id = f.id
      where case v_filter->>'kind'
        when 'category' then pl.category_key = v_filter->>'category'
        when 'used' then pl.has_used
        when 'area' then pl.id = any (v_area_ids)
        else true
      end
    ),
    numbered as (
      select feed.id, row_number() over (order by feed.n) as k from feed
    )
    select jsonb_build_object(
      'total', (select count(*) from numbered),
      'items', coalesce((
        select jsonb_agg(private.card_item(pl) order by nb.k)
        from numbered nb join private.product_list pl on pl.id = nb.id
        where nb.k > v_offset and nb.k <= v_offset + v_limit
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- ===========================================================================
-- 4. Publicera: profilen och samlingar
-- ===========================================================================

-- Profilen via API:t: som i 20261222150000. Brief 149: allt som publicerar
-- (göra profilen publik, ändra namn, användarnamn, bio, kanaler eller bilder)
-- nekas för en pausad, före kontrollen av riktlinjerna.
create or replace function private.check_profile_moderation()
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
    if private.is_paused(old.id) then
      perform private.raise_account_paused();
    end if;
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

-- Samlingar via API:t: som i 20261222150000. Brief 149: en pausad kan inte
-- göra en samling publik (före kontrollen av riktlinjerna).
create or replace function private.check_collection_moderation()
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
    if new.visibility = 'public' and private.is_paused(new.owner_user_id) then
      perform private.raise_account_paused();
    end if;
    if new.visibility = 'public' and not private.guidelines_ok() then
      perform private.raise_guidelines_required();
    end if;
    return new;
  end if;
  new.hidden_by_kroona_at := old.hidden_by_kroona_at;
  new.hidden_by := old.hidden_by;
  if new.visibility = 'public' and old.visibility <> 'public' and private.is_paused(new.owner_user_id) then
    perform private.raise_account_paused();
  end if;
  if new.visibility = 'public' and old.visibility <> 'public' and not private.guidelines_ok() then
    perform private.raise_guidelines_required();
  end if;
  return new;
end;
$$;

-- ===========================================================================
-- 5. Önskelistor
-- ===========================================================================

-- Listan bakom länken (appen och webben): som i den aktuella versionen.
-- Brief 149: ägaren pausad ger inget svar, alltså en ogiltig länk.
create or replace function public.shared_wishlist(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'owner_name', coalesce(pr.name, ''),
    'name', c.name,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_id', p.id,
        'slug', p.slug,
        'brand', b.name,
        'name', p.name,
        'thumb_url', img.thumb,
        'image_url', img.url,
        'unavailable', best.id is null,
        'price_minor', best.price_minor,
        'currency', best.currency,
        'offer_id', best.id,
        'seller_name', best.seller_name,
        'size', v.size,
        'quantity', i.quantity,
        'note', i.note,
        'store_count', coalesce(stores.store_count, 0),
        'has_used', coalesce(stores.has_used, false)
      ) order by i.position, i.added_at)
      from public.collection_items i
      join public.products p on p.id = i.product_id
      join public.brands b on b.id = p.brand_id
      left join public.variants v on v.id = i.variant_id
      left join lateral (
        select coalesce(pi.thumb_url, pi.url) as thumb, pi.url
        from public.product_images pi
        where pi.product_id = p.id
        order by pi.position
        limit 1
      ) img on true
      -- Kortets pris: lägsta nya, annars lägsta begagnade (som toCardProduct),
      -- bara från säljare som syns i appen.
      left join lateral (
        select o.id, o.price_minor, o.currency, org.name as seller_name
        from public.offers o
        join public.organizations org on org.id = o.seller_organization_id
        where o.product_id = p.id and o.status = 'active' and p.status = 'active'
          and org.status = 'active'
        order by (o.condition_type = 'new') desc, o.price_minor, o.id
        limit 1
      ) best on true
      -- Antal butiker och begagnat, med samma regel.
      left join lateral (
        select count(distinct o.seller_organization_id)::integer as store_count,
               bool_or(o.condition_type = 'used') as has_used
        from public.offers o
        join public.organizations org on org.id = o.seller_organization_id
        where o.product_id = p.id and o.status = 'active' and p.status = 'active'
          and org.status = 'active'
      ) stores on true
      where i.collection_id = c.id
    ), '[]'::jsonb)
  )
  from public.wishlist_links l
  join public.collections c on c.id = l.collection_id and c.kind = 'wishlist'
  left join public.profiles pr on pr.id = c.owner_user_id
  where l.token = p_token and l.revoked_at is null
    and not private.is_paused(c.owner_user_id);
$$;

-- Gå med i en delad önskelista: som i 20261222150000. Brief 149: ägaren
-- pausad svarar som en länk som inte finns; den som går med är pausad: 'paused'.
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
  if private.is_paused(owner_id) then
    return jsonb_build_object('status', 'invalid', 'collection_id', null);
  end if;
  if me is not null and private.blocked_pair(me, owner_id) then
    return jsonb_build_object('status', 'invalid', 'collection_id', null);
  end if;
  if me is null or (select private.real_user()) is null then
    return jsonb_build_object('status', 'guest', 'collection_id', null);
  end if;
  if owner_id = me then
    return jsonb_build_object('status', 'owner', 'collection_id', link.collection_id);
  end if;
  if private.is_paused(me) then
    return jsonb_build_object('status', 'paused', 'collection_id', null);
  end if;
  insert into public.wishlist_members (collection_id, user_id, link_id)
  values (link.collection_id, me, link.id)
  on conflict do nothing;
  get diagnostics added = row_count;
  return jsonb_build_object('status', case when added = 1 then 'joined' else 'already' end, 'collection_id', link.collection_id);
end;
$$;

-- Reservera: som i den aktuella versionen. Brief 149: 'paused' för en pausad
-- (att ångra en egen reservation, wishlist_unreserve, går som vanligt).
create or replace function public.wishlist_reserve(p_collection uuid, p_product uuid, p_quantity integer default 1)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select private.real_user());
  wanted integer;
  others integer;
begin
  if p_quantity is null or p_quantity < 1 or p_quantity > 10 then
    raise exception 'Antal måste vara 1–10' using errcode = '22023';
  end if;
  if me is null or not exists (
    select 1 from public.wishlist_members m where m.collection_id = p_collection and m.user_id = me
  ) then
    return 'denied';
  end if;
  if private.is_paused(me) then
    return 'paused';
  end if;
  -- Låser raden: två som reserverar samtidigt väntar på varandra här.
  select i.quantity into wanted from public.collection_items i
  where i.collection_id = p_collection and i.product_id = p_product
  for update;
  if not found then
    return 'denied';
  end if;
  if not private.product_is_sold(p_product) then
    return 'unavailable';
  end if;
  select coalesce(sum(r.quantity), 0) into others from public.wishlist_reservations r
  where r.collection_id = p_collection and r.product_id = p_product and r.user_id <> me;
  if others + p_quantity > wanted then
    return 'taken';
  end if;
  insert into public.wishlist_reservations (collection_id, product_id, user_id, quantity)
  values (p_collection, p_product, me, p_quantity)
  on conflict (collection_id, product_id, user_id) do update set quantity = excluded.quantity;
  return 'ok';
end;
$$;

-- Dela (länken): som i den aktuella versionen. Brief 149: account_paused.
create or replace function public.wishlist_share_link(p_collection uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
begin
  perform private.require_own_wishlist(p_collection);
  if private.is_paused((select auth.uid())) then
    perform private.raise_account_paused();
  end if;
  insert into public.wishlist_links (collection_id) values (p_collection)
  on conflict (collection_id) where revoked_at is null do nothing;
  select l.token into t from public.wishlist_links l
  where l.collection_id = p_collection and l.revoked_at is null;
  return t;
end;
$$;

-- Ny länk: som i den aktuella versionen. Brief 149: account_paused.
create or replace function public.wishlist_rotate_link(p_collection uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
begin
  perform private.require_own_wishlist(p_collection);
  if private.is_paused((select auth.uid())) then
    perform private.raise_account_paused();
  end if;
  update public.wishlist_links set revoked_at = now()
  where collection_id = p_collection and revoked_at is null;
  insert into public.wishlist_links (collection_id) values (p_collection) returning token into t;
  return t;
end;
$$;

-- ===========================================================================
-- 6. Notiserna
-- ===========================================================================

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'wishlist_item_removed', 'wishlist_quantity_reduced', 'wishlist_size_changed', 'wishlist_deleted',
  'follow_new', 'follow_request', 'follow_accepted', 'moderation_hidden',
  'account_paused', 'account_resumed'
));

-- ===========================================================================
-- 7. Portalen: Kroona-admin › Rapporter
-- ===========================================================================

-- Målets namn för listan: som i 20261222150000. Brief 149: om kontot (eller
-- samlingens ägare) är pausat.
create or replace function private.report_target_summary(p_type text, p_target uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case p_type
    when 'profile' then (
      select jsonb_build_object('name', coalesce(h.value, p.name), 'handle', p.handle, 'exists', true,
        'paused', private.is_paused(p.id))
      from public.profiles p
      left join private.hidden_content h on h.user_id = p.id and h.part = 'name'
      where p.id = p_target
    )
    else (
      select jsonb_build_object('name', c.name, 'owner_name', o.name, 'owner_handle', o.handle,
        'kind', c.kind, 'hidden', c.hidden_by_kroona_at is not null, 'exists', true,
        'owner_paused', private.is_paused(c.owner_user_id))
      from public.collections c
      left join public.profiles o on o.id = c.owner_user_id
      where c.id = p_target
    )
  end;
$$;

-- Den aktiva pausen som portalen visar den.
create function private.pause_summary(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('since', a.paused_at, 'note', a.note, 'by_name', b.name, 'by_handle', b.handle)
  from private.account_pauses a
  left join public.profiles b on b.id = a.paused_by
  where a.user_id = p_user and a.lifted_at is null;
$$;
revoke all on function private.pause_summary(uuid) from public, anon, authenticated;

-- Ett mål: som i den aktuella versionen (20261222170000). Brief 149: pausen
-- för profilen, och samlingens ägare (id och paus) för knappen Pausa kontot.
create or replace function public.admin_report(p_type text, p_target uuid)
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
        'name', p.name_hidden_at, 'bio', p.bio_hidden_at, 'avatar', p.avatar_hidden_at, 'cover', p.cover_hidden_at),
      'hidden_paths', jsonb_build_object(
        'avatar', (select h.storage_path from private.hidden_content h where h.user_id = p.id and h.part = 'avatar'),
        'cover', (select h.storage_path from private.hidden_content h where h.user_id = p.id and h.part = 'cover')),
      'is_admin', p.is_kroona_admin,
      'pause', private.pause_summary(p.id)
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
      'owner_id', c.owner_user_id,
      'owner_name', o.name,
      'owner_handle', o.handle,
      'owner_is_admin', coalesce(o.is_kroona_admin, false),
      'owner_pause', private.pause_summary(c.owner_user_id),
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

-- Pausa ett konto. Inte sig själv och inte en admin. Från en rapport
-- (p_report_type och p_report_target) blir rapportens öppna rapporter
-- åtgärdade. Personen får en notis. Redan pausad: inget händer.
create function public.admin_pause_account(
  p_user uuid,
  p_note text default null,
  p_report_type text default null,
  p_report_target uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  note text := nullif(btrim(p_note), '');
  target public.profiles%rowtype;
begin
  perform private.require_kroona_admin();
  select * into target from public.profiles p where p.id = p_user;
  if not found then
    raise exception 'Profilen finns inte' using errcode = 'P0002';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'Du kan inte pausa ditt eget konto' using errcode = '42501';
  end if;
  if target.is_kroona_admin then
    raise exception 'En Kroona-admin kan inte pausas' using errcode = '42501';
  end if;
  if char_length(coalesce(note, '')) > 500 then
    raise exception 'Anteckningen får vara högst 500 tecken' using errcode = '22023';
  end if;
  if p_report_type is not null then
    perform private.handle_reports(p_report_type, p_report_target, 'actioned');
  end if;
  if private.is_paused(p_user) then
    return 'already';
  end if;
  insert into private.account_pauses (user_id, paused_by, note) values (p_user, (select auth.uid()), note);
  insert into public.notifications (user_id, type, payload) values (p_user, 'account_paused', '{}'::jsonb);
  return 'ok';
end;
$$;

-- Häv pausen. Personen får en notis. Inte pausad: inget händer.
create function public.admin_resume_account(p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  update private.account_pauses set lifted_at = now(), lifted_by = (select auth.uid())
  where user_id = p_user and lifted_at is null;
  if not found then
    return 'not_paused';
  end if;
  insert into public.notifications (user_id, type, payload) values (p_user, 'account_resumed', '{}'::jsonb);
  return 'ok';
end;
$$;

-- De pausade kontona, senast pausade först.
create function public.admin_paused_accounts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', a.user_id,
      'name', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'name'), p.name),
      'handle', p.handle,
      'since', a.paused_at,
      'note', a.note,
      'by_name', b.name,
      'by_handle', b.handle
    ) order by a.paused_at desc)
    from private.account_pauses a
    join public.profiles p on p.id = a.user_id
    left join public.profiles b on b.id = a.paused_by
    where a.lifted_at is null
  ), '[]'::jsonb);
end;
$$;

-- ===========================================================================
-- Rättigheter
-- ===========================================================================

revoke all on function
  public.account_pause_state(),
  public.admin_pause_account(uuid, text, text, uuid), public.admin_resume_account(uuid), public.admin_paused_accounts()
from public, anon;
grant execute on function
  public.account_pause_state(),
  public.admin_pause_account(uuid, text, text, uuid), public.admin_resume_account(uuid), public.admin_paused_accounts()
to authenticated, service_role;
