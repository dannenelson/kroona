-- Brief 86, migration 2: katalogen.
-- Organisationer, varumärken, certifikat, medlemskap, taxonomi (kategorier,
-- stilar, områden), produkter, bilder, varianter och erbjudanden.
-- Id är uuid; offentliga entiteter har dessutom en unik slug (seed sätter
-- dagens id från data/, så att lokalt sparad data och appens rutter pekar rätt).

-- updated_at sätts av en trigger.
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Organisationer och varumärken
-- ---------------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  profile_type public.profile_type not null,
  description text,
  values_text text,
  logo_url text,
  initial text,
  is_online boolean not null default true,
  -- Fysiska butiker som lista med ort, som i dag (["Stockholm", "Göteborg"]).
  stores jsonb not null default '[]'::jsonb,
  -- Hållbarhetsindex 1–5 med en decimal. null = "Ej redovisat".
  sustainability_score numeric(2, 1) check (sustainability_score between 1 and 5),
  -- Hållbara initiativ: [{ "title": …, "description": … }].
  sustainability_initiatives jsonb not null default '[]'::jsonb,
  status public.entity_status not null default 'active',
  -- Förbereds (ingen logik i 0.5).
  contact_email text,
  org_number text,
  billing jsonb,
  commercial_mode public.commercial_mode not null default 'none',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger organizations_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();

create table public.certifications (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  issuer text,
  explanation text
);

create table public.organization_certifications (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  certification_id uuid not null references public.certifications (id) on delete cascade,
  primary key (organization_id, certification_id)
);
create index organization_certifications_certification_id_idx
  on public.organization_certifications (certification_id);

-- Medlemskap (förbereds): användare × organisation × roll.
create table public.memberships (
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  role public.membership_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (user_id, organization_id)
);
create index memberships_organization_id_idx on public.memberships (organization_id);

-- Varumärke: namnet på produkterna, med eller utan ägare.
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  owner_organization_id uuid references public.organizations (id) on delete set null,
  logo_url text,
  description text,
  -- Andra stavningar i filer ("J. Lindeberg"), så att de hamnar på samma varumärke.
  aliases text[] not null default '{}',
  status public.entity_status not null default 'active',
  -- Förbereds: "claima varumärke" (D5).
  ownership_verified_at timestamptz,
  ownership_verified_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index brands_owner_organization_id_idx on public.brands (owner_organization_id);
create index brands_ownership_verified_by_idx on public.brands (ownership_verified_by);
create trigger brands_updated_at before update on public.brands
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Taxonomi (Kroona äger)
-- ---------------------------------------------------------------------------

-- Kategoriträd. Begagnat är ingen kategori (det är en egenskap hos erbjudandet).
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  parent_id uuid references public.categories (id) on delete restrict,
  position integer not null default 0
);
create index categories_parent_id_idx on public.categories (parent_id);

create table public.styles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  position integer not null default 0
);

-- ---------------------------------------------------------------------------
-- Produkter, bilder, varianter och erbjudanden
-- ---------------------------------------------------------------------------

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  brand_id uuid not null references public.brands (id) on delete restrict,
  -- Ett löv i kategoriträdet (ersätter category + type).
  category_id uuid not null references public.categories (id) on delete restrict,
  style_id uuid references public.styles (id) on delete set null,
  gender public.gender,
  age_group public.age_group,
  description text,
  material text,
  country_of_origin text,
  sustainability_score numeric(2, 1) check (sustainability_score between 1 and 5),
  sustainability_source public.sustainability_source,
  -- Dummy i 0.5 (B2).
  rating numeric(2, 1) check (rating between 0 and 5),
  review_count integer check (review_count >= 0),
  -- "Nyhet" räknas fram: ny i 30 dagar från första inläsningen.
  first_seen_at timestamptz not null default now(),
  is_featured boolean not null default false,
  -- Flödets item_group_id, för matchning (1b).
  source_group_id text,
  status public.product_status not null default 'active',
  merged_into_id uuid references public.products (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- En sammanslagen produkt pekar vidare, och bara den.
  constraint products_merged_into_check check ((status = 'merged') = (merged_into_id is not null))
);
create index products_brand_id_idx on public.products (brand_id);
create index products_category_id_idx on public.products (category_id);
create index products_style_id_idx on public.products (style_id);
create index products_merged_into_id_idx on public.products (merged_into_id);
create trigger products_updated_at before update on public.products
  for each row execute function private.set_updated_at();

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  url text not null,
  position integer not null default 0,
  -- Bredd / höjd.
  aspect_ratio numeric,
  unique (product_id, position)
);

-- Produktcertifikat (t.ex. FSC), ersätter facts.certification.
create table public.product_certifications (
  product_id uuid not null references public.products (id) on delete cascade,
  certification_id uuid not null references public.certifications (id) on delete cascade,
  primary key (product_id, certification_id)
);
create index product_certifications_certification_id_idx
  on public.product_certifications (certification_id);

-- Variant: storlek och/eller färg. Varje produkt har minst en.
create table public.variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  size text,
  -- T.ex. 'letter' (XS–XL) eller 'EU'.
  size_system text,
  color text,
  ean text unique,
  image_url text,
  -- Målet för erbjudandets sammansatta FK (variant och produkt hör ihop).
  unique (id, product_id),
  -- En variant per kombination; seed uppdaterar på den.
  unique nulls not distinct (product_id, size, color)
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid,
  seller_organization_id uuid not null references public.organizations (id) on delete cascade,
  -- Radens id i säljarens fil, så att nästa inläsning uppdaterar rätt rad.
  seller_item_id text,
  condition_type public.condition_type not null,
  condition_grade public.condition_grade,
  -- Tjänstens egen skicktext ("Mycket gott skick").
  condition_text text,
  price_mode public.price_mode not null default 'fixed',
  -- Pris i ören.
  price_minor integer not null check (price_minor >= 0),
  -- Ordinarie pris i ören, bara när erbjudandet är nedsatt (filtret Nedsatt, brief 77).
  original_price_minor integer,
  currency char(3) not null default 'SEK',
  stock public.stock_status not null default 'in_stock',
  shipping text,
  url text,
  last_seen_at timestamptz not null default now(),
  status public.offer_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Varianten hör till samma produkt. Sammansatt FK i stället för trigger:
  -- Postgres kontrollerar det själv. Med variant_id null kontrolleras inget.
  constraint offers_variant_product_fkey foreign key (variant_id, product_id)
    references public.variants (id, product_id) on delete cascade,
  constraint offers_condition_grade_check check ((condition_grade is not null) = (condition_type = 'used')),
  constraint offers_auction_used_check check (price_mode = 'fixed' or condition_type = 'used'),
  constraint offers_new_has_variant_check check (condition_type = 'used' or variant_id is not null),
  constraint offers_original_price_check check (original_price_minor is null or original_price_minor > price_minor),
  unique (seller_organization_id, seller_item_id)
);
create index offers_product_id_idx on public.offers (product_id);
create index offers_variant_id_idx on public.offers (variant_id, product_id);
create index offers_seller_organization_id_idx on public.offers (seller_organization_id);
create trigger offers_updated_at before update on public.offers
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Områden (Kroonas urval)
-- ---------------------------------------------------------------------------

create table public.areas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  image_url text,
  position integer not null default 0
);

-- Ersätter AreaFilter. En produkt hör till området när dess kategori (eller en
-- förälder) finns i area_categories, om den listan inte är tom, och dess stil
-- finns i area_styles, om den listan inte är tom.
create table public.area_categories (
  area_id uuid not null references public.areas (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (area_id, category_id)
);
create index area_categories_category_id_idx on public.area_categories (category_id);

create table public.area_styles (
  area_id uuid not null references public.areas (id) on delete cascade,
  style_id uuid not null references public.styles (id) on delete cascade,
  primary key (area_id, style_id)
);
create index area_styles_style_id_idx on public.area_styles (style_id);
