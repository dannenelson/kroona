-- Brief 96: varumärkena i användarens följda stilar (useDiscoverBrandTiles:
-- "Fler varumärken i din stil" och "Fler i din stil"). Antal produkter per
-- varumärke bland produkter i stilarna, utom de följda varumärkena; flest
-- först, vid lika efter första förekomst i katalogordningen (som förut).
create function public.style_brands(styles text[], exclude_brands text[] default '{}', lim integer default 6)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('brand', x.brand, 'count', x.n) order by x.n desc, x.first), '[]'::jsonb)
  from (
    select pl.brand, count(*)::int as n, min(pl.catalog_rank) as first
    from private.product_list pl
    where pl.style = any (coalesce(styles, '{}')) and not (pl.brand = any (coalesce(exclude_brands, '{}')))
    group by pl.brand
    order by n desc, first
    limit least(greatest(lim, 0), 24)
  ) x;
$$;
revoke all on function public.style_brands(text[], text[], integer) from public;
grant execute on function public.style_brands(text[], text[], integer) to anon, authenticated, service_role;
