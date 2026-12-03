-- Brief 98: dialogen söker i databasen. list_products med `detail: true` ger
-- också kategori, stil, färger, material och skick per produkt, så att AI:n kan
-- välja och förklara. Utan `detail` är svaret som förut.

create or replace function public.list_products(params jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with e as materialized (
    select * from private.lp_eval(params) e
    where e.d_index and e.d_types and e.d_cats and e.d_sizes and e.d_colors and e.d_genders
      and e.d_mat and e.d_brands and e.d_styles and e.off_ok
  ),
  ordered as (
    select e.*,
      (not pl.initial_load and pl.first_seen_at > now() - interval '30 days') as is_new,
      row_number() over (
        order by
          case when params->>'sort' = 'priceAsc' then e.price_minor end asc,
          case when params->>'sort' = 'priceDesc' then e.price_minor end desc,
          case when params->>'sort' = 'newest' then (not pl.initial_load and pl.first_seen_at > now() - interval '30 days') end desc,
          e.ord
      ) as n
    from e join private.product_list pl on pl.id = e.id
  ),
  page as (
    select * from ordered o
    where o.n > coalesce((params->>'offset')::integer, 0)
      and o.n <= coalesce((params->>'offset')::integer, 0) + least(coalesce((params->>'limit')::integer, 24), 100)
  )
  select jsonb_build_object(
    'total', (select count(*) from e),
    'items', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', pl.slug,
        'name', pl.name,
        'brand', pl.brand,
        'imageUrl', coalesce(pl.thumb_url, pl.image_url, ''),
        'fullImageUrl', pl.image_url,
        'aspectRatio', pl.aspect_ratio,
        'featured', case when pl.is_featured then true end,
        'sustainabilityScore', pl.sustainability_score,
        'rating', pl.rating,
        'reviewCount', pl.review_count,
        'isUsed', case when pl.has_used and not pl.has_new then true end,
        'isNew', case when g.is_new then true end,
        'price', g.price_minor / 100.0,
        'priceIsUsed', case when g.price_used then true end,
        'originalPrice', g.original_minor / 100.0
      )) || case when coalesce((params->>'detail')::boolean, false) then jsonb_strip_nulls(jsonb_build_object(
        -- Dialogens sökning (brief 98): det AI:n behöver för att välja och förklara.
        'category', c.name,
        'style', pl.style,
        'colors', to_jsonb(pl.colors),
        'material', p.material,
        'condition', case when pl.has_new and pl.has_used then 'ny och begagnad' when pl.has_used then 'begagnad' else 'ny' end
      )) else '{}'::jsonb end order by g.n)
      from page g join private.product_list pl on pl.id = g.id
      left join public.products p on p.id = pl.id
      left join public.categories c on c.id = p.category_id
    ), '[]'::jsonb)
  );
$$;
