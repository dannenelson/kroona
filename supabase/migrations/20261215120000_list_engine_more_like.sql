-- Brief 127: "Hitta fler" på egna samlingar och önskelistor. Nytt valfritt urval
-- i listmotorn, like_products (produkternas slugs): produkter i samma kategorier
-- (med nivåerna under) eller från samma varumärken, utom produkterna själva.
-- Appen skickar slugarna, inte samlingens: egna samlingar är privata och kan
-- aldrig listas här. Varumärke och kategori läses ur products, så att även en
-- produkt som inte längre säljs räknas. Övriga urval är oförändrade.

create or replace function private.lp_select(p jsonb)
returns table (id uuid, ord bigint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_q boolean := p ? 'q';
  v_words text[] := private.search_words(p->>'q');
  v_regexes text[];
  v_cat uuid;
  v_used boolean := coalesce((p->>'used')::boolean, false);
  v_area boolean := p ? 'area';
  v_area_cats uuid[] := '{}';
  v_area_styles text[] := '{}';
  v_brand text := p->>'brand';
  v_seller text := p->>'seller';
  v_coll boolean := p ? 'collection';
  v_coll_ids uuid[];
  v_rule_brand text;
  v_rule_style text;
  v_similar boolean := p ? 'similar_to';
  v_base private.product_list%rowtype;
  v_exclude text := p->>'exclude_product';
  v_mode public.selection_mode;
  v_coll_id uuid;
  v_root text := p->>'root';
  v_types text[] := private.jtext(p, 'types');
  v_styles text[] := private.jtext(p, 'styles');
  v_new_only boolean := coalesce((p->>'new_only')::boolean, false);
  v_like boolean := p ? 'like_products';
  v_like_ids uuid[] := '{}';
  v_like_cats uuid[] := '{}';
  v_like_brands uuid[] := '{}';
begin
  if v_q then
    if cardinality(v_words) = 0 then
      return; -- inga sökord: inga träffar (som searchProducts)
    end if;
    select array_agg(private.variants_regex(private.search_variants(w))) into v_regexes from unnest(v_words) w;
  end if;
  if p ? 'category' then
    select c.id into v_cat from public.categories c where c.slug = p->>'category';
    if v_cat is null then return; end if;
  end if;
  if v_area then
    if not exists (select 1 from public.areas a where a.slug = p->>'area') then return; end if;
    select coalesce(array_agg(ac.category_id), '{}') into v_area_cats
    from public.areas a join public.area_categories ac on ac.area_id = a.id where a.slug = p->>'area';
    select coalesce(array_agg(s.name), '{}') into v_area_styles
    from public.areas a join public.area_styles ast on ast.area_id = a.id join public.styles s on s.id = ast.style_id
    where a.slug = p->>'area';
  end if;
  if v_coll then
    select c.id, c.selection_mode, b.name, s.name into v_coll_id, v_mode, v_rule_brand, v_rule_style
    from public.collections c
    left join public.brands b on b.id = c.rule_brand_id
    left join public.styles s on s.id = c.rule_style_id
    where c.slug = p->>'collection' and c.visibility = 'public';
    if v_coll_id is null then return; end if;
    if v_mode = 'handpicked' then
      select coalesce(array_agg(ci.product_id), '{}') into v_coll_ids from public.collection_items ci where ci.collection_id = v_coll_id;
    end if;
  end if;
  if v_similar then
    select * into v_base from private.product_list pl where pl.slug = p->>'similar_to';
    if v_base.id is null then return; end if;
  end if;
  if v_like then
    select coalesce(array_agg(pr.id), '{}'),
      coalesce(array_agg(distinct pr.category_id) filter (where pr.category_id is not null), '{}'),
      coalesce(array_agg(distinct pr.brand_id) filter (where pr.brand_id is not null), '{}')
    into v_like_ids, v_like_cats, v_like_brands
    from public.products pr where pr.slug = any (private.jtext(p, 'like_products'));
    if cardinality(v_like_ids) = 0 then return; end if;
  end if;

  return query
  select pl.id,
    case
      -- Sökning: fler ord som träffar i namnet först, sedan katalogens ordning.
      when v_q then
        (cardinality(v_words) - (select count(*) from unnest(v_regexes) rx where lower(pl.name) ~ rx)) * 1000000 + pl.catalog_rank
      -- Liknande: stil (2) och typ (1), sedan katalogens ordning.
      when v_similar then
        (3 - ((case when coalesce(pl.style, '') = coalesce(v_base.style, '') then 2 else 0 end)
             + (case when v_base.type_key is not null and pl.type_key = v_base.type_key then 1 else 0 end))) * 1000000 + pl.catalog_rank
      -- Mer som: både kategori och varumärke, sedan kategori, sedan varumärke.
      when v_like then
        (3 - ((case when pl.category_path && v_like_cats then 2 else 0 end)
             + (case when pl.brand_id = any (v_like_brands) then 1 else 0 end))) * 1000000 + pl.catalog_rank
      else pl.catalog_rank
    end
  from private.product_list pl
  where (v_cat is null or pl.category_path @> array[v_cat])
    and (not v_used or pl.has_used)
    and (not v_area or (
      (cardinality(v_area_cats) = 0 or pl.category_path && v_area_cats)
      and (cardinality(v_area_styles) = 0 or pl.style = any (v_area_styles))
    ))
    and (v_brand is null or pl.brand = v_brand)
    and (v_seller is null or exists (select 1 from private.list_offers o where o.product_id = pl.id and o.seller_slug = v_seller))
    and (not v_coll or (
      case when v_mode = 'handpicked' then pl.id = any (v_coll_ids)
      else (v_rule_brand is null or pl.brand = v_rule_brand) and (v_rule_style is null or pl.style = v_rule_style) end
    ))
    and (not v_q or not exists (select 1 from unnest(v_regexes) rx where pl.search_text !~ rx))
    and (not v_similar or (
      pl.id <> v_base.id and pl.category_key = v_base.category_key
      and ((coalesce(pl.style, '') = coalesce(v_base.style, '')) or (v_base.type_key is not null and pl.type_key = v_base.type_key))
    ))
    and (v_exclude is null or pl.slug <> v_exclude)
    and (not v_like or (
      (pl.category_path && v_like_cats or pl.brand_id = any (v_like_brands))
      and pl.id <> all (v_like_ids)
    ))
    -- Idékortens urval (getProductsForFilter): rotkategori, typer, stilar, nyheter.
    and (v_root is null or pl.category_key = v_root)
    and (cardinality(v_types) = 0 or pl.type_key = any (v_types))
    and (cardinality(v_styles) = 0 or pl.style = any (v_styles))
    and (not v_new_only or (not pl.initial_load and pl.first_seen_at > now() - interval '30 days'));
end;
$$;

revoke all on function private.lp_select(jsonb) from public, anon, authenticated;
