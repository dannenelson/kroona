-- Brief 86, migration 5: vyn för produktkortet och bucketen för bilder.

-- Allt som toCardProduct (lib/cardProduct.ts) behöver för dagens Product, en
-- rad per aktiv produkt. security_invoker: vyn följer läsarens RLS.
-- Priser räknas på aktiva erbjudanden. Kortets pris i appen är lägsta nya,
-- annars lägsta begagnade (som toCardProduct).
create view public.product_cards
with (security_invoker = true)
as
select
  p.id,
  p.slug,
  p.name,
  b.name as brand_name,
  b.slug as brand_slug,
  img.url as image_url,
  img.aspect_ratio,
  prices.lowest_new_price_minor,
  prices.lowest_used_price_minor,
  prices.used_offer_count,
  (p.first_seen_at > now() - interval '30 days') as is_new,
  p.is_featured,
  p.sustainability_score,
  p.rating,
  p.review_count,
  c.slug as category_slug,
  parent.slug as parent_category_slug,
  s.name as style,
  p.gender,
  p.age_group,
  p.material
from public.products p
join public.brands b on b.id = p.brand_id
join public.categories c on c.id = p.category_id
left join public.categories parent on parent.id = c.parent_id
left join public.styles s on s.id = p.style_id
left join lateral (
  select i.url, i.aspect_ratio
  from public.product_images i
  where i.product_id = p.id
  order by i.position
  limit 1
) img on true
left join lateral (
  select
    min(o.price_minor) filter (where o.condition_type = 'new') as lowest_new_price_minor,
    min(o.price_minor) filter (where o.condition_type = 'used') as lowest_used_price_minor,
    count(*) filter (where o.condition_type = 'used') as used_offer_count
  from public.offers o
  where o.product_id = p.id and o.status = 'active'
) prices on true
where p.status = 'active';

grant select on public.product_cards to anon, authenticated;

-- Publik bucket för katalogens bilder och logotyper. Läses via publik adress;
-- bara service role (seed) laddar upp.
insert into storage.buckets (id, name, public)
values ('catalog', 'catalog', true)
on conflict (id) do nothing;
