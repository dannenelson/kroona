-- Brief 96: collection_summaries utan lp_select per samling (81 ms → se
-- rapporten). Samma urval som lp_select för en samling: handplockad =
-- collection_items, regel = varumärke och/eller stil.
create or replace function public.collection_summaries(slugs text[] default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cols as (
    select c.id, c.slug, c.position, c.selection_mode, c.rule_brand_id, st.name as rule_style
    from public.collections c
    left join public.styles st on st.id = c.rule_style_id
    where c.visibility = 'public' and (slugs is null or c.slug = any (slugs))
  ),
  members as (
    select cols.id as collection_id, pl.*
    from cols
    join public.collection_items ci on ci.collection_id = cols.id and cols.selection_mode = 'handpicked'
    join private.product_list pl on pl.id = ci.product_id
    union all
    select cols.id, pl.*
    from cols
    join private.product_list pl
      on cols.selection_mode = 'rule'
     and (cols.rule_brand_id is null or pl.brand_id = cols.rule_brand_id)
     and (cols.rule_style is null or pl.style = cols.rule_style)
  ),
  summary as (
    select m.collection_id, count(*)::int as n,
      (count(*) filter (where not m.initial_load and m.first_seen_at > now() - interval '30 days'))::int as new_n,
      (array_agg(coalesce(m.image_url, '') order by m.catalog_rank))[1:4] as images
    from members m group by m.collection_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', cols.slug, 'count', coalesce(s.n, 0), 'newCount', coalesce(s.new_n, 0), 'images', to_jsonb(coalesce(s.images, '{}')))
    order by cols.position), '[]'::jsonb)
  from cols left join summary s on s.collection_id = cols.id;
$$;
