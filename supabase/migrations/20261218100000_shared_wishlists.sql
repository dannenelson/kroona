-- Brief 136: delade önskelistor, del 1 (databas och åtkomstregler).
-- Beslut i spec-forslag.md K, design i wireframes.md §11, data i
-- fas05-datamodell.md › Delade önskelistor.
--
-- Huvudregeln: ägaren kan aldrig se en reservation, varken som rad, antal,
-- via en vy eller som ett svar från en funktion hon kan anropa. Därför:
-- - wishlist_reservations läses bara av den som har reserverat,
-- - inget i ägarens funktioner läser reservationer,
-- - wishlist_state och wishlist_reserve ger ägaren samma svar som en lista
--   som inte finns,
-- - allt som händer med reservationer när ägaren ändrar listan görs tyst av
--   triggrar.

-- ---------------------------------------------------------------------------
-- 1. Önskemål per rad: storlek (variant), antal och anteckning.
-- ---------------------------------------------------------------------------

alter table public.collection_items
  add column variant_id uuid,
  add column quantity smallint not null default 1,
  add column note text,
  add constraint collection_items_quantity_check check (quantity between 1 and 10),
  add constraint collection_items_note_check check (note is null or char_length(note) between 1 and 140),
  -- Varianten hör till radens produkt (samma mönster som offers). Tas
  -- varianten bort blir raden "valfri storlek"; produkten ligger kvar.
  add constraint collection_items_variant_product_fkey foreign key (variant_id, product_id)
    references public.variants (id, product_id) on delete set null (variant_id);
create index collection_items_variant_id_idx on public.collection_items (variant_id) where variant_id is not null;

-- Anteckningen trimmas (tom blir null), och önskemål finns bara i önskelistor.
create function private.check_wishlist_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.note := nullif(btrim(new.note), '');
  if (new.variant_id is not null or new.quantity <> 1 or new.note is not null)
    and not exists (select 1 from public.collections c where c.id = new.collection_id and c.kind = 'wishlist')
  then
    raise exception 'Önskemål (storlek, antal, anteckning) finns bara i önskelistor'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.check_wishlist_item() from public, anon, authenticated;

create trigger collection_items_check_wishlist before insert or update on public.collection_items
  for each row execute function private.check_wishlist_item();

-- ---------------------------------------------------------------------------
-- 2. Delningslänk. Högst en aktiv per lista. Bara funktionerna läser den.
-- ---------------------------------------------------------------------------

-- 128 slumpbitar, base64url utan utfyllnad: 22 tecken.
create function private.new_wishlist_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(rtrim(encode(extensions.gen_random_bytes(16), 'base64'), '='), '+/', '-_');
$$;
revoke all on function private.new_wishlist_token() from public, anon, authenticated;

create table public.wishlist_links (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections (id) on delete cascade,
  token text not null unique default private.new_wishlist_token(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index wishlist_links_one_active on public.wishlist_links (collection_id) where revoked_at is null;
alter table public.wishlist_links enable row level security;
revoke all on public.wishlist_links from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Mottagare.
-- ---------------------------------------------------------------------------

create table public.wishlist_members (
  collection_id uuid not null references public.collections (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Länken man gick med via. Ligger kvar som historik när länken återkallas.
  link_id uuid references public.wishlist_links (id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (collection_id, user_id)
);
create index wishlist_members_user_id_idx on public.wishlist_members (user_id);
create index wishlist_members_link_id_idx on public.wishlist_members (link_id);
alter table public.wishlist_members enable row level security;
revoke insert, update, delete, truncate on public.wishlist_members from anon, authenticated;
revoke all on public.wishlist_members from anon;

create policy "Egna medlemskap och mottagare på egna listor" on public.wishlist_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.collections c
      where c.id = collection_id and c.owner_user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Reservationer. Bara den som reserverat läser sin rad.
-- ---------------------------------------------------------------------------

create table public.wishlist_reservations (
  collection_id uuid not null,
  product_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  quantity smallint not null default 1 check (quantity between 1 and 10),
  created_at timestamptz not null default now(),
  primary key (collection_id, product_id, user_id),
  -- on update cascade: annars skulle en ändrad rad hos ägaren misslyckas just
  -- när den är reserverad, och det skulle avslöja reservationen.
  constraint wishlist_reservations_item_fkey foreign key (collection_id, product_id)
    references public.collection_items (collection_id, product_id) on delete cascade on update cascade
);
create index wishlist_reservations_user_id_idx on public.wishlist_reservations (user_id);
alter table public.wishlist_reservations enable row level security;
revoke insert, update, delete, truncate on public.wishlist_reservations from anon, authenticated;
revoke all on public.wishlist_reservations from anon;

create policy "Egna reservationer" on public.wishlist_reservations
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 8. Notiser (bara tabellen; appen läser den från brief 137).
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in (
    'wishlist_item_removed', 'wishlist_quantity_reduced', 'wishlist_size_changed', 'wishlist_deleted'
  )),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from anon;
revoke insert, update, delete, truncate on public.notifications from authenticated;
-- Bara läst-markeringen får ändras från appen.
grant update (read_at) on public.notifications to authenticated;

create policy "Egna notiser" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Markera egna notiser som lästa" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. Mottagare läser den delade listan (raderna följer collections via
--    policyn "Rader i synliga samlingar").
-- ---------------------------------------------------------------------------

create function private.is_wishlist_member(p_collection uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.wishlist_members m
    where m.collection_id = p_collection and m.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_wishlist_member(uuid) from public;
grant execute on function private.is_wishlist_member(uuid) to authenticated;

create policy "Delade önskelistor för mottagare" on public.collections
  for select to authenticated
  using (kind = 'wishlist' and (select private.is_wishlist_member(id)));

-- ---------------------------------------------------------------------------
-- 6. Funktioner. Användaren läses alltid ur JWT:n.
-- ---------------------------------------------------------------------------

/** Den inloggade, om det är ett riktigt konto (inte gäst), annars null. */
create function private.real_user()
returns uuid
language sql
stable
set search_path = ''
as $$
  select case
    when coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then null
    else auth.uid()
  end;
$$;
revoke all on function private.real_user() from public;
grant execute on function private.real_user() to authenticated;

/** Kastar 42501 om listan inte är den inloggades egen önskelista (riktigt konto). */
create function private.require_own_wishlist(p_collection uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.collections c
    where c.id = p_collection and c.kind = 'wishlist'
      and c.owner_user_id = (select private.real_user())
  ) then
    raise exception 'Inte din önskelista' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_own_wishlist(uuid) from public, anon, authenticated;

-- Ägaren ------------------------------------------------------------------

create function public.wishlist_share_link(p_collection uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
begin
  perform private.require_own_wishlist(p_collection);
  insert into public.wishlist_links (collection_id) values (p_collection)
  on conflict (collection_id) where revoked_at is null do nothing;
  select l.token into t from public.wishlist_links l
  where l.collection_id = p_collection and l.revoked_at is null;
  return t;
end;
$$;

create function public.wishlist_rotate_link(p_collection uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
begin
  perform private.require_own_wishlist(p_collection);
  update public.wishlist_links set revoked_at = now()
  where collection_id = p_collection and revoked_at is null;
  insert into public.wishlist_links (collection_id) values (p_collection) returning token into t;
  return t;
end;
$$;

create function public.wishlist_stop_sharing(p_collection uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_own_wishlist(p_collection);
  update public.wishlist_links set revoked_at = now()
  where collection_id = p_collection and revoked_at is null;
  delete from public.wishlist_reservations where collection_id = p_collection;
  delete from public.wishlist_members where collection_id = p_collection;
end;
$$;

create function public.wishlist_members_list(p_collection uuid)
returns table (user_id uuid, name text, avatar_url text, joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_own_wishlist(p_collection);
  return query
    select m.user_id, coalesce(p.name, ''), p.avatar_url, m.joined_at
    from public.wishlist_members m
    left join public.profiles p on p.id = m.user_id
    where m.collection_id = p_collection
    order by m.joined_at;
end;
$$;

create function public.wishlist_remove_member(p_collection uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_own_wishlist(p_collection);
  delete from public.wishlist_reservations where collection_id = p_collection and user_id = p_user;
  delete from public.wishlist_members where collection_id = p_collection and user_id = p_user;
end;
$$;

-- Mottagaren --------------------------------------------------------------

create function public.wishlist_join(p_token text)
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

create function public.wishlist_leave(p_collection uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  delete from public.wishlist_reservations where collection_id = p_collection and user_id = me;
  delete from public.wishlist_members where collection_id = p_collection and user_id = me;
end;
$$;

-- Reservationsläget per rad, bara för mottagare. Ägaren och alla andra får
-- ett tomt svar, samma som för en lista som inte finns. Andras reservationer
-- syns bara som antal.
create function public.wishlist_state(p_collection uuid)
returns table (product_id uuid, quantity integer, reserved_total integer, reserved_by_me integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.product_id,
    i.quantity::integer,
    coalesce(sum(r.quantity), 0)::integer,
    coalesce(sum(r.quantity) filter (where r.user_id = (select auth.uid())), 0)::integer
  from public.collection_items i
  left join public.wishlist_reservations r
    on r.collection_id = i.collection_id and r.product_id = i.product_id
  where i.collection_id = p_collection
    and (select private.real_user()) is not null
    and exists (
      select 1 from public.wishlist_members m
      where m.collection_id = p_collection and m.user_id = (select auth.uid())
    )
  group by i.product_id, i.quantity, i.position
  order by i.position, i.product_id;
$$;

/** Säljs produkten (aktiv och med minst ett aktivt erbjudande)? */
create function private.product_is_sold(p_product uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.products p
    where p.id = p_product and p.status = 'active'
      and exists (select 1 from public.offers o where o.product_id = p.id and o.status = 'active')
  );
$$;
revoke all on function private.product_is_sold(uuid) from public, anon, authenticated;

-- Reserverar p_quantity av raden (ersätter den egna reservationen om den finns).
-- Svar: 'ok', 'taken' (inte tillräckligt ledigt), 'unavailable' (säljs inte
-- längre) eller 'denied' (ägaren, en gäst, en som inte är mottagare eller en
-- rad som inte finns; samma svar för alla, så att inget avslöjas).
create function public.wishlist_reserve(p_collection uuid, p_product uuid, p_quantity integer default 1)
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

create function public.wishlist_unreserve(p_collection uuid, p_product uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.wishlist_reservations
  where collection_id = p_collection and product_id = p_product and user_id = (select auth.uid());
end;
$$;

-- Mottagarens listor under "Delat med mig" (används i brief 137). Ägarens
-- profil kan vara privat, därför via funktion. Den aktiva länken behövs för
-- mottagarens Dela (wireframes 11c.8).
create function public.wishlists_shared_with_me()
returns table (
  collection_id uuid,
  name text,
  owner_id uuid,
  owner_name text,
  owner_avatar_url text,
  item_count integer,
  token text,
  joined_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.name,
    c.owner_user_id,
    coalesce(p.name, ''),
    p.avatar_url,
    (select count(*)::integer from public.collection_items i where i.collection_id = c.id),
    (select l.token from public.wishlist_links l where l.collection_id = c.id and l.revoked_at is null),
    m.joined_at
  from public.wishlist_members m
  join public.collections c on c.id = m.collection_id
  left join public.profiles p on p.id = c.owner_user_id
  where m.user_id = (select auth.uid())
  order by m.joined_at desc;
$$;

-- Webben och gästen -------------------------------------------------------

-- Listan bakom en aktiv länk: ägarens namn, listans namn och raderna med
-- önskemål, kortdata och det billigaste aktiva erbjudandet. Aldrig
-- reservationer eller mottagare. Okänd eller återkallad länk: null.
create function public.shared_wishlist(p_token text)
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
        'note', i.note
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
      -- Kortets pris: lägsta nya, annars lägsta begagnade (som toCardProduct).
      left join lateral (
        select o.id, o.price_minor, o.currency, org.name as seller_name
        from public.offers o
        join public.organizations org on org.id = o.seller_organization_id
        where o.product_id = p.id and o.status = 'active' and p.status = 'active'
        order by (o.condition_type = 'new') desc, o.price_minor, o.id
        limit 1
      ) best on true
      where i.collection_id = c.id
    ), '[]'::jsonb)
  )
  from public.wishlist_links l
  join public.collections c on c.id = l.collection_id and c.kind = 'wishlist'
  left join public.profiles pr on pr.id = c.owner_user_id
  where l.token = p_token and l.revoked_at is null;
$$;

-- Behörigheter: allt utom shared_wishlist kräver inloggning.
revoke all on function public.wishlist_share_link(uuid) from public, anon;
revoke all on function public.wishlist_rotate_link(uuid) from public, anon;
revoke all on function public.wishlist_stop_sharing(uuid) from public, anon;
revoke all on function public.wishlist_members_list(uuid) from public, anon;
revoke all on function public.wishlist_remove_member(uuid, uuid) from public, anon;
revoke all on function public.wishlist_join(text) from public, anon;
revoke all on function public.wishlist_leave(uuid) from public, anon;
revoke all on function public.wishlist_state(uuid) from public, anon;
revoke all on function public.wishlist_reserve(uuid, uuid, integer) from public, anon;
revoke all on function public.wishlist_unreserve(uuid, uuid) from public, anon;
revoke all on function public.wishlists_shared_with_me() from public, anon;
revoke all on function public.shared_wishlist(text) from public;
grant execute on function
  public.wishlist_share_link(uuid),
  public.wishlist_rotate_link(uuid),
  public.wishlist_stop_sharing(uuid),
  public.wishlist_members_list(uuid),
  public.wishlist_remove_member(uuid, uuid),
  public.wishlist_join(text),
  public.wishlist_leave(uuid),
  public.wishlist_state(uuid),
  public.wishlist_reserve(uuid, uuid, integer),
  public.wishlist_unreserve(uuid, uuid),
  public.wishlists_shared_with_me()
  to authenticated;
grant execute on function public.shared_wishlist(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. När ägaren ändrar något: tyst för ägaren, notis till den som reserverat.
-- ---------------------------------------------------------------------------

/** Notisens gemensamma fält: ägarens namn, listans id och namn, produkten. */
create function private.wishlist_payload(p_collection uuid, p_product uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'owner_name', coalesce((select pr.name from public.profiles pr where pr.id = c.owner_user_id), ''),
    'collection_id', c.id,
    'list_name', c.name
  ) || coalesce((
    select jsonb_build_object('product_name', p.name, 'product_slug', p.slug)
    from public.products p where p.id = p_product
  ), '{}'::jsonb)
  from public.collections c
  where c.id = p_collection;
$$;
revoke all on function private.wishlist_payload(uuid, uuid) from public, anon, authenticated;

-- En rad tas bort: notis till dem som reserverat. Reservationerna försvinner
-- sedan via cascade. Tas hela listan bort är samlingen redan borta här, och
-- då skrivs bara notisen "listan är borttagen" (triggern på collections).
create function private.wishlist_item_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.collections c where c.id = old.collection_id) then
    insert into public.notifications (user_id, type, payload)
    select r.user_id, 'wishlist_item_removed', private.wishlist_payload(old.collection_id, old.product_id)
    from public.wishlist_reservations r
    where r.collection_id = old.collection_id and r.product_id = old.product_id;
  end if;
  return old;
end;
$$;
revoke all on function private.wishlist_item_deleted() from public, anon, authenticated;

create trigger collection_items_wishlist_deleted before delete on public.collection_items
  for each row execute function private.wishlist_item_deleted();

-- Antalet sänks under det reserverade: senaste reservationen bort först tills
-- summan ryms. Storleken byts: reservationerna ligger kvar, med notis.
create function private.wishlist_item_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  total integer;
begin
  if new.quantity < old.quantity then
    select coalesce(sum(x.quantity), 0) into total from public.wishlist_reservations x
    where x.collection_id = new.collection_id and x.product_id = new.product_id;
    for r in
      select x.user_id, x.quantity from public.wishlist_reservations x
      where x.collection_id = new.collection_id and x.product_id = new.product_id
      order by x.created_at desc, x.user_id desc
    loop
      exit when total <= new.quantity;
      delete from public.wishlist_reservations x
      where x.collection_id = new.collection_id and x.product_id = new.product_id and x.user_id = r.user_id;
      total := total - r.quantity;
      insert into public.notifications (user_id, type, payload)
      values (
        r.user_id,
        'wishlist_quantity_reduced',
        private.wishlist_payload(new.collection_id, new.product_id) || jsonb_build_object('removed', r.quantity)
      );
    end loop;
  end if;
  if new.variant_id is distinct from old.variant_id then
    insert into public.notifications (user_id, type, payload)
    select x.user_id, 'wishlist_size_changed',
      private.wishlist_payload(new.collection_id, new.product_id)
        || jsonb_build_object('size', (select v.size from public.variants v where v.id = new.variant_id))
    from public.wishlist_reservations x
    where x.collection_id = new.collection_id and x.product_id = new.product_id;
  end if;
  return null;
end;
$$;
revoke all on function private.wishlist_item_changed() from public, anon, authenticated;

create trigger collection_items_wishlist_changed after update of quantity, variant_id on public.collection_items
  for each row
  when (new.quantity < old.quantity or new.variant_id is distinct from old.variant_id)
  execute function private.wishlist_item_changed();

-- Listan tas bort: en notis per person som har reserverat något i den.
create function private.wishlist_collection_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.kind = 'wishlist' then
    insert into public.notifications (user_id, type, payload)
    select distinct r.user_id, 'wishlist_deleted'::text, private.wishlist_payload(old.id, null)
    from public.wishlist_reservations r
    where r.collection_id = old.id;
  end if;
  return old;
end;
$$;
revoke all on function private.wishlist_collection_deleted() from public, anon, authenticated;

create trigger collections_wishlist_deleted before delete on public.collections
  for each row execute function private.wishlist_collection_deleted();

-- Ägaren raderar sitt konto: profilen (namnet) kan försvinna före listorna i
-- cascaden, så notisen skrivs här, innan något tas bort. Reservationerna tas
-- bort direkt, så att triggern på collections inte skriver en notis till.
create function private.wishlist_owner_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, type, payload)
  select distinct r.user_id, 'wishlist_deleted'::text, private.wishlist_payload(c.id, null)
  from public.collections c
  join public.wishlist_reservations r on r.collection_id = c.id
  where c.owner_user_id = old.id and c.kind = 'wishlist';
  delete from public.wishlist_reservations r
  using public.collections c
  where c.id = r.collection_id and c.owner_user_id = old.id and c.kind = 'wishlist';
  return old;
end;
$$;
revoke all on function private.wishlist_owner_deleted() from public, anon, authenticated;

create trigger on_auth_user_deleted_wishlists before delete on auth.users
  for each row execute function private.wishlist_owner_deleted();

-- ---------------------------------------------------------------------------
-- 9. merge_guest: en gäst kan inte vara mottagare, ha reservationer eller
--    notiser. Finns sådana rader stoppas sammanslagningen hellre än att något
--    tappas tyst. Annars som i 20261202090734_permanent_accounts.sql.
-- ---------------------------------------------------------------------------

create or replace function public.merge_guest(p_guest uuid, p_target uuid)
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
  if exists (select 1 from public.wishlist_members where user_id = p_guest)
    or exists (select 1 from public.wishlist_reservations where user_id = p_guest)
    or exists (select 1 from public.notifications where user_id = p_guest)
    or exists (
      select 1 from public.wishlist_links l join public.collections col on col.id = l.collection_id
      where col.owner_user_id = p_guest
    )
  then
    raise exception 'Gästen har delade önskelistor, reservationer eller notiser, som inte kan slås ihop'
      using errcode = '55000';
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
