-- Brief 103 (steg E1): klickloggen. Varje tryck på "Köp hos …" går via Edge
-- Function `go`, som sparar ett klick här och skickar användaren vidare med
-- click_id i länken (cid för direktbutiker, clickref för Awin).
--
-- Klick är underlaget för provisionen (E2/E3) och får aldrig försvinna via
-- cascade: erbjudande, produkt, variant, källa och användare sätts till null
-- när de tas bort, säljaren kan inte tas bort så länge den har klick.
-- Inget IP, ingen user agent.

create type public.click_channel as enum ('direct', 'network');
create type public.click_origin as enum ('product_detail', 'dialog', 'web');

create table public.clicks (
  id uuid primary key default gen_random_uuid(),
  click_id text not null unique check (click_id ~ '^kr_[a-z0-9]{12}$'),
  offer_id uuid references public.offers (id) on delete set null,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.variants (id) on delete set null,
  seller_organization_id uuid not null references public.organizations (id) on delete restrict,
  source_id uuid references public.sources (id) on delete set null,
  channel public.click_channel not null,
  network text,
  user_id uuid references auth.users (id) on delete set null,
  origin public.click_origin not null,
  target_url text not null,
  created_at timestamptz not null default now(),
  valid_until timestamptz not null default now() + interval '30 days'
);

comment on table public.clicks is
  'Klickloggen (brief 103). Skrivs bara av Edge Function go (service role). valid_until = created_at + 30 dagar (spec §5).';

-- click_id har redan ett unikt index (unique-villkoret).
create index clicks_offer_id_idx on public.clicks (offer_id);
create index clicks_user_id_idx on public.clicks (user_id);
create index clicks_created_at_idx on public.clicks (created_at);
-- Index på övriga främmande nycklar, så att borttagning i föräldern inte söker igenom klicken.
create index clicks_product_id_idx on public.clicks (product_id);
create index clicks_variant_id_idx on public.clicks (variant_id);
create index clicks_seller_organization_id_idx on public.clicks (seller_organization_id);
create index clicks_source_id_idx on public.clicks (source_id);

-- RLS på utan policyer: anon och authenticated når ingenting.
alter table public.clicks enable row level security;
revoke all on public.clicks from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Kroona-admin ser dolda säljare (Testbutiken, Testmärket) i appen, så att
-- klicket kan provas från Produktdetalj. Vanliga användare påverkas inte.
-- Produkterna följer med via den befintliga policyn (exists på offers).
-- ---------------------------------------------------------------------------

create policy "Kroona-admin ser dolda organisationer" on public.organizations
  for select to authenticated
  using ((select private.is_kroona_admin()));

create policy "Kroona-admin ser dolda varumärken" on public.brands
  for select to authenticated
  using ((select private.is_kroona_admin()));

create policy "Kroona-admin ser erbjudanden från dolda säljare" on public.offers
  for select to authenticated
  using (status in ('active', 'expired') and (select private.is_kroona_admin()));
