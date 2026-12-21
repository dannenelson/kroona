-- Brief 08 (sajtens repo, del A): fler uppgifter per rad i shared_wishlist,
-- så att sidan /o/<token> kan visa vad appen ger för just de här produkterna.
--
-- - store_count: antal olika säljare med ett aktivt erbjudande på produkten,
--   nya och begagnade. Bara säljare som syns i appen (organizations.status =
--   'active', samma regel som RLS-policyn på offers och appens erbjudandelistor
--   på Produktdetalj). Dolda säljare som Testbutiken räknas inte.
-- - has_used: minst ett sådant erbjudande är begagnat.
-- - Säljs produkten inte längre (inaktiv produkt eller inga synliga
--   erbjudanden): store_count 0 och has_used false.
-- - Köplänken (offer_id, "best") väljs nu med samma regel, så att sidan aldrig
--   länkar till en dold säljare. Tidigare valdes den bland alla aktiva
--   erbjudanden oavsett säljarens status.
--
-- Uppgifterna gäller produkten, inte listan: inga reservationer eller
-- mottagare, varken direkt eller indirekt. I övrigt oförändrad mot
-- 20261218100000_shared_wishlists.sql.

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
  where l.token = p_token and l.revoked_at is null;
$$;

-- Samma rättigheter som förut (create or replace behåller dem; upprepas för tydlighet).
revoke all on function public.shared_wishlist(text) from public;
grant execute on function public.shared_wishlist(text) to anon, authenticated;
