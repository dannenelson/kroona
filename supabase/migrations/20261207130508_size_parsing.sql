-- Brief 109 del 1: storleken tolkas vid inläsningen. Varje variant får,
-- utöver råvärdet i size, en typ och mått som filtren kan läsa:
--   size_kind  apparel (XXS–XXXL, även S/M), shoe (tal 16–50 i Mode › Skor),
--              dimension (B×L i cm), diameter (ett tal i Hem & inredning),
--              one_size, eller null (No size, tomt, okänt)
--   width_cm, length_cm  för dimension; width_cm för diameter
--   size_sort  sorteringsvärde: kläder i skalans ordning (100–180), skor
--              stigande (1000 + storlek), One size sist i Storlek (9000),
--              mått efter yta och sedan bredd
--   size_key   normaliserat värde som filtren använder ("M", "S/M", "42",
--              "One size", "160x230", "ø200")
-- Tolkningen är härledd ur size och sätts av en trigger, så att alla
-- importvägar (feed-import, import_apply, seed, portalen) får den. Låsta fält
-- och fältkällor (brief 101) rörs inte. Byter produkten kategori tolkas dess
-- varianter om (ett tal är skostorlek i Skor men diameter i Hem).

alter table public.variants
  add column size_kind text check (size_kind in ('apparel', 'shoe', 'dimension', 'diameter', 'one_size')),
  add column width_cm numeric,
  add column length_cm numeric,
  add column size_sort numeric,
  add column size_key text;

-- Kategorins rot och nivå 2 (slugs), t.ex. ('mode', 'skor').
create function private.category_group(p_category uuid, out root text, out level2 text)
language sql
stable
set search_path = ''
as $$
  with recursive up as (
    select c.id, c.parent_id, c.slug, 0 as depth from public.categories c where c.id = p_category
    union all
    select c.id, c.parent_id, c.slug, up.depth + 1 from public.categories c join up on c.id = up.parent_id
  ),
  chain as (
    select slug, row_number() over (order by depth desc) as level from up
  )
  select (select slug from chain where level = 1), (select slug from chain where level = 2);
$$;

-- Tolkar ett storleksvärde. Tål x, X, ×, *, mellanslag, decimalkomma och
-- "cm" efter måttet. p_root och p_level2 avgör vad ett ensamt tal är.
create function private.parse_size(
  p_size text,
  p_root text,
  p_level2 text,
  out kind text,
  out width_cm numeric,
  out length_cm numeric,
  out sort numeric,
  out key text
)
language plpgsql
immutable
set search_path = ''
as $$
declare
  ladder constant text[] := array['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
  u text := upper(btrim(regexp_replace(coalesce(p_size, ''), '\s+', ' ', 'g')));
  m text[];
  ta text;
  tb text;
  a int;
  b int;
  w numeric;
  l numeric;
begin
  if u = '' then
    return;
  end if;

  -- One size
  if u ~ '^ONE ?SIZE$' then
    kind := 'one_size'; sort := 9000; key := 'One size';
    return;
  end if;

  -- Kläder: XXS–XXXL (2XL och 3XL räknas som XXL och XXXL), ensam eller som S/M.
  m := regexp_match(u, '^([23]?X{0,3}[SML])(?: ?/ ?([23]?X{0,3}[SML]))?$');
  if m is not null then
    ta := case when m[1] ~ '^[23]XL$' then repeat('X', left(m[1], 1)::int) || 'L' else m[1] end;
    tb := case when m[2] ~ '^[23]XL$' then repeat('X', left(m[2], 1)::int) || 'L' else m[2] end;
    a := array_position(ladder, ta);
    b := coalesce(array_position(ladder, tb), a);
    if a is not null and (m[2] is null or array_position(ladder, tb) is not null) then
      kind := 'apparel';
      sort := trim_scale(100 + 10 * (a + b) / 2.0);
      key := ta || coalesce('/' || tb, '');
      return;
    end if;
  end if;

  u := replace(regexp_replace(u, ' ?CM$', ''), ',', '.');

  -- Mått: B×L
  m := regexp_match(u, '^(\d+(?:\.\d+)?) ?[X×*] ?(\d+(?:\.\d+)?)$');
  if m is not null then
    w := m[1]::numeric; l := m[2]::numeric;
    if w > 0 and l > 0 then
      kind := 'dimension'; width_cm := w; length_cm := l;
      sort := round(w * l, 2) * 100000 + w;
      key := trim_scale(w)::text || 'x' || trim_scale(l)::text;
    end if;
    return;
  end if;

  -- Ett tal (med Ø före är det alltid en diameter).
  m := regexp_match(u, '^(Ø ?)?(\d+(?:\.\d+)?)$');
  if m is not null then
    w := m[2]::numeric;
    if w <= 0 then
      return;
    end if;
    if m[1] is null and p_root = 'mode' and p_level2 = 'skor' and w between 16 and 50 then
      kind := 'shoe'; sort := 1000 + w; key := trim_scale(w)::text;
    elsif m[1] is not null or p_root = 'hem-inredning' then
      kind := 'diameter'; width_cm := w;
      sort := round(pi()::numeric / 4 * w * w, 2) * 100000 + w;
      key := 'ø' || trim_scale(w)::text;
    end if;
  end if;
end;
$$;

-- Trigger på variants: tolka när storleken skrivs.
create function private.variants_parse_size()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_root text;
  v_level2 text;
  r record;
begin
  select cg.root, cg.level2 into v_root, v_level2
  from public.products p, private.category_group(p.category_id) cg
  where p.id = new.product_id;
  select * into r from private.parse_size(new.size, v_root, v_level2);
  new.size_kind := r.kind;
  new.width_cm := r.width_cm;
  new.length_cm := r.length_cm;
  new.size_sort := r.sort;
  new.size_key := r.key;
  return new;
end;
$$;

create trigger variants_parse_size
before insert or update of size on public.variants
for each row execute function private.variants_parse_size();

-- Trigger på products: ny kategori → varianterna tolkas om.
create function private.products_reparse_sizes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.variants set size = size where product_id = new.id and size is not null;
  return null;
end;
$$;

create trigger products_reparse_sizes
after update of category_id on public.products
for each row when (old.category_id is distinct from new.category_id)
execute function private.products_reparse_sizes();

revoke all on function private.category_group(uuid) from public, anon, authenticated;
revoke all on function private.parse_size(text, text, text) from public, anon, authenticated;
revoke all on function private.variants_parse_size() from public, anon, authenticated;
revoke all on function private.products_reparse_sizes() from public, anon, authenticated;

-- Befintliga varianter (backfill), utan ny inläsning.
update public.variants set size = size where size is not null;
