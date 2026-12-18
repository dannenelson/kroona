-- Brief 137: delningsläget för ägarens egna önskelistor.
--
-- Appen behöver veta om en lista är delad: raden i Sparat ("Önskelista ·
-- N produkter · Delad"), heroraden ("Önskelista av dig · delad med N") och
-- Dela-sheeten (första gången eller Hantera delning). Länkarna läses bara via
-- funktioner (brief 136), och wishlist_share_link skapar en länk om ingen
-- finns, så den går inte att använda för att bara fråga.
--
-- Funktionen ger, för den inloggades egna önskelistor: listans id och slug,
-- om det finns en aktiv länk och antalet mottagare. Aldrig något om
-- reservationer, och aldrig token (den hämtas med wishlist_share_link när
-- ägaren delar). Gäster och andra än ägaren får inga rader.
create function public.wishlist_sharing()
returns table (collection_id uuid, slug text, link_active boolean, member_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.slug,
    exists (
      select 1 from public.wishlist_links l
      where l.collection_id = c.id and l.revoked_at is null
    ),
    (select count(*)::integer from public.wishlist_members m where m.collection_id = c.id)
  from public.collections c
  where c.kind = 'wishlist'
    and c.owner_user_id = (select private.real_user())
  order by c.created_at;
$$;
revoke all on function public.wishlist_sharing() from public, anon;
grant execute on function public.wishlist_sharing() to authenticated;
