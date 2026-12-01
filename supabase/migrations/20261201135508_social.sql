-- Brief 86, migration 3: profiler, samlingar, sparat och följningar.

-- Profil per användare (Supabase Auth). Personerna som går att följa i dag
-- blir påhittade användare med publik profil.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Läsbar adress för publika profiler (dagens person-id, t.ex. p-maja).
  slug text unique,
  name text not null,
  handle text unique,
  bio text,
  avatar_url text,
  -- Initialer som avatar tills riktiga bilder finns (som i dag).
  initial text,
  is_public boolean not null default false,
  is_kroona_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- is_kroona_admin får bara ändras av service role eller i Studio, aldrig av
-- användaren själv via API:t (anon/authenticated).
create function private.protect_kroona_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and new.is_kroona_admin then
      raise exception 'is_kroona_admin kan inte sättas via API:t';
    end if;
    if tg_op = 'UPDATE' and new.is_kroona_admin is distinct from old.is_kroona_admin then
      raise exception 'is_kroona_admin kan inte ändras via API:t';
    end if;
  end if;
  return new;
end;
$$;
create trigger profiles_protect_kroona_admin before insert or update on public.profiles
  for each row execute function private.protect_kroona_admin();

-- Samling eller önskelista. Ägs av exakt en: användare, organisation eller Kroona.
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  -- Egna samlingar som skapas i appen får en slumpad slug.
  slug text not null unique default gen_random_uuid()::text,
  name text not null,
  description text,
  cover_url text,
  -- Logotyp som visas över omslaget i stället för titeln (Kroonas samlingar).
  logo_url text,
  -- Etiketten på kortet ("Tema", "Varumärke", "Kollektion", "Samling").
  tag text,
  kind public.collection_kind not null default 'collection',
  owner_user_id uuid references auth.users (id) on delete cascade,
  owner_organization_id uuid references public.organizations (id) on delete cascade,
  owner_is_kroona boolean not null default false,
  visibility public.visibility not null default 'private',
  selection_mode public.selection_mode not null default 'handpicked',
  rule_brand_id uuid references public.brands (id) on delete restrict,
  rule_style_id uuid references public.styles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint collections_one_owner_check
    check (num_nonnulls(owner_user_id, owner_organization_id) + owner_is_kroona::int = 1),
  constraint collections_wishlist_private_check check (kind = 'collection' or visibility = 'private'),
  constraint collections_selection_check check (
    (selection_mode = 'handpicked' and rule_brand_id is null and rule_style_id is null)
    or (selection_mode = 'rule' and num_nonnulls(rule_brand_id, rule_style_id) = 1)
  )
);
create index collections_owner_user_id_idx on public.collections (owner_user_id);
create index collections_owner_organization_id_idx on public.collections (owner_organization_id);
create index collections_rule_brand_id_idx on public.collections (rule_brand_id);
create index collections_rule_style_id_idx on public.collections (rule_style_id);
create trigger collections_updated_at before update on public.collections
  for each row execute function private.set_updated_at();

-- Typen (samling/önskelista) kan inte ändras efteråt.
create function private.lock_collection_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind is distinct from old.kind then
    raise exception 'En samlings typ kan inte ändras';
  end if;
  return new;
end;
$$;
create trigger collections_lock_kind before update on public.collections
  for each row execute function private.lock_collection_kind();

create table public.collection_items (
  collection_id uuid not null references public.collections (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (collection_id, product_id)
);
create index collection_items_product_id_idx on public.collection_items (product_id);

-- Sparade produkter: en egen lista, ingen samling.
create table public.saved_products (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index saved_products_product_id_idx on public.saved_products (product_id);

-- Följningar. target_id saknar FK med avsikt: målet ligger i olika tabeller
-- beroende på target_type (brands, organizations, collections, areas, profiles).
create table public.follows (
  user_id uuid not null references auth.users (id) on delete cascade,
  target_type public.follow_target not null,
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);
create index follows_target_idx on public.follows (target_type, target_id);
