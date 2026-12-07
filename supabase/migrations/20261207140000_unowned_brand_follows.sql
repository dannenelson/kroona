-- Brief 112: alla varumärken har en sida och går att följa. Ett varumärke
-- utan ägare följs med sin slug som nyckel (follows: target_type 'brand',
-- target_id = brands.id, som redan fanns). Följer-flödet (feed_source) får
-- därför en sista väg: en nyckel som varken är område, samling eller
-- organisation men ett aktivt varumärke ger varumärkets produkter.
-- Ett varumärke med ägare nås som förut via organisationens slug.

create or replace function private.feed_source(key text)
returns table (id uuid, ord bigint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_org public.organizations%rowtype;
  v_brand text;
begin
  if exists (select 1 from public.areas a where a.slug = key) then
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('area', key)) s;
    return;
  end if;
  if exists (
    select 1 from public.collections c
    left join public.profiles p on p.id = c.owner_user_id
    where c.slug = key and c.visibility = 'public'
      and (c.owner_user_id is null or (p.is_public and p.slug is not null))
  ) then
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('collection', key)) s;
    return;
  end if;
  select * into v_org from public.organizations o where o.slug = key and o.status = 'active';
  if v_org.id is null then
    -- Varumärke utan ägare (brief 112): nyckeln är varumärkets slug.
    select b.name into v_brand from public.brands b
    where b.slug = key and b.status = 'active' and b.owner_organization_id is null;
    if v_brand is null then return; end if;
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('brand', v_brand)) s;
    return;
  end if;
  if v_org.profile_type = 'brand' then
    select b.name into v_brand from public.brands b where b.owner_organization_id = v_org.id order by b.name limit 1;
    if v_brand is null then return; end if;
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('brand', v_brand)) s;
  else
    return query select s.id, s.ord from private.lp_select(jsonb_build_object('seller', key)) s;
  end if;
end;
$$;

revoke all on function private.feed_source(text) from public, anon, authenticated;
