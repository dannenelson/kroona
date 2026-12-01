-- Brief 86, migration 4: åtkomstregler (RLS).
-- RLS är på för alla tabeller i public. Grundregel: bara service role (seed,
-- Studio) skriver i katalogen. Användaren skriver bara sina egna rader.

-- ---------------------------------------------------------------------------
-- Hjälpfunktioner (schemat private exponeras inte via Data API)
-- ---------------------------------------------------------------------------

-- Är den inloggade användaren medlem i organisationen?
create function private.is_org_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org and m.user_id = (select auth.uid())
  );
$$;

-- Är den inloggade användaren Kroona-admin? Används inte i någon regel än,
-- men finns så att Fas 1 (portalens admin-del) kan bygga på den.
create function private.is_kroona_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.is_kroona_admin from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

revoke all on function private.is_org_member(uuid) from public;
revoke all on function private.is_kroona_admin() from public;
revoke all on function private.set_updated_at() from public;
revoke all on function private.protect_kroona_admin() from public;
revoke all on function private.lock_collection_kind() from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.is_org_member(uuid) to anon, authenticated;
grant execute on function private.is_kroona_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS på alla tabeller
-- ---------------------------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.certifications enable row level security;
alter table public.organization_certifications enable row level security;
alter table public.memberships enable row level security;
alter table public.brands enable row level security;
alter table public.categories enable row level security;
alter table public.styles enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_certifications enable row level security;
alter table public.variants enable row level security;
alter table public.offers enable row level security;
alter table public.areas enable row level security;
alter table public.area_categories enable row level security;
alter table public.area_styles enable row level security;
alter table public.profiles enable row level security;
alter table public.collections enable row level security;
alter table public.collection_items enable row level security;
alter table public.saved_products enable row level security;
alter table public.follows enable row level security;

-- Katalogen: ingen skrivning via API, även utan regler (dubbelt skydd).
revoke insert, update, delete, truncate on
  public.organizations, public.certifications, public.organization_certifications,
  public.memberships, public.brands, public.categories, public.styles,
  public.products, public.product_images, public.product_certifications,
  public.variants, public.offers, public.areas, public.area_categories, public.area_styles
from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Katalog: alla får läsa det som är synligt
-- ---------------------------------------------------------------------------

create policy "Aktiva organisationer är publika" on public.organizations
  for select to anon, authenticated using (status = 'active');

create policy "Aktiva varumärken är publika" on public.brands
  for select to anon, authenticated using (status = 'active');

-- Sammanslagna produkter syns, så att de kan peka vidare.
create policy "Aktiva och sammanslagna produkter är publika" on public.products
  for select to anon, authenticated using (status in ('active', 'merged'));

create policy "Produktbilder är publika" on public.product_images
  for select to anon, authenticated using (true);

create policy "Varianter är publika" on public.variants
  for select to anon, authenticated using (true);

create policy "Aktiva och utgångna erbjudanden är publika" on public.offers
  for select to anon, authenticated using (status in ('active', 'expired'));

create policy "Certifikat är publika" on public.certifications
  for select to anon, authenticated using (true);
create policy "Organisationers certifikat är publika" on public.organization_certifications
  for select to anon, authenticated using (true);
create policy "Produkters certifikat är publika" on public.product_certifications
  for select to anon, authenticated using (true);
create policy "Kategorier är publika" on public.categories
  for select to anon, authenticated using (true);
create policy "Stilar är publika" on public.styles
  for select to anon, authenticated using (true);
create policy "Områden är publika" on public.areas
  for select to anon, authenticated using (true);
create policy "Områdens kategorier är publika" on public.area_categories
  for select to anon, authenticated using (true);
create policy "Områdens stilar är publika" on public.area_styles
  for select to anon, authenticated using (true);

-- Medlemskap: bara egna rader. Skrivs bara av service role.
create policy "Egna medlemskap" on public.memberships
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Profiler
-- ---------------------------------------------------------------------------

create policy "Publika profiler och den egna" on public.profiles
  for select to anon, authenticated
  using (is_public or id = (select auth.uid()));

create policy "Skapa den egna profilen" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

-- is_kroona_admin skyddas av triggern profiles_protect_kroona_admin.
create policy "Ändra den egna profilen" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Samlingar
-- ---------------------------------------------------------------------------

-- Publika samlingar: alla. Privata: ägaren, eller en medlem i ägarorganisationen.
create policy "Publika samlingar och egna" on public.collections
  for select to anon, authenticated
  using (
    visibility = 'public'
    or owner_user_id = (select auth.uid())
    or (owner_organization_id is not null and (select private.is_org_member(owner_organization_id)))
  );

-- Användaren skapar, ändrar och tar bort bara sina egna. Organisationer och
-- Kroona skriver inte via API i 0.5.
create policy "Skapa egen samling" on public.collections
  for insert to authenticated
  with check (owner_user_id = (select auth.uid()) and owner_organization_id is null and not owner_is_kroona);

create policy "Ändra egen samling" on public.collections
  for update to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()) and owner_organization_id is null and not owner_is_kroona);

create policy "Ta bort egen samling" on public.collections
  for delete to authenticated
  using (owner_user_id = (select auth.uid()));

-- Raderna följer samlingen: synliga när samlingen är synlig (RLS på collections
-- gäller i underfrågan), skrivbara när samlingen är användarens egen.
create policy "Rader i synliga samlingar" on public.collection_items
  for select to anon, authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id));

create policy "Lägg till rad i egen samling" on public.collection_items
  for insert to authenticated
  with check (exists (
    select 1 from public.collections c
    where c.id = collection_id and c.owner_user_id = (select auth.uid())
  ));

create policy "Ändra rad i egen samling" on public.collection_items
  for update to authenticated
  using (exists (
    select 1 from public.collections c
    where c.id = collection_id and c.owner_user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.collections c
    where c.id = collection_id and c.owner_user_id = (select auth.uid())
  ));

create policy "Ta bort rad ur egen samling" on public.collection_items
  for delete to authenticated
  using (exists (
    select 1 from public.collections c
    where c.id = collection_id and c.owner_user_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- Sparat och följningar: bara egna rader
-- ---------------------------------------------------------------------------

create policy "Egna sparade produkter" on public.saved_products
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Egna följningar" on public.follows
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
