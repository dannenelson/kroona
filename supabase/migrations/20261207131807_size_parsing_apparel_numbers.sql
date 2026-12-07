-- Brief 110: uppföljning av storlekstolkningen (brief 109).
-- 1. Tal i Mode › Kläder är Storlek (apparel): jeansmidja och EU-storlekar
--    (20–60, t.ex. 32 och 34–56) och W/L-par ("W32 L34", "W32/L34"; W32 utan
--    längd blir 32). Tal sorteras efter bokstäverna, W/L efter talen (midja,
--    sedan längd), skor efter W/L och One size sist.
-- 2. Bokstavsstorlekar i Hem (S, M, L på textil, dekor) är redan apparel
--    enligt regeln i brief 109; inget ändras för dem.
-- Samma nyckel kan nu vara både ett klädtal och en skostorlek ("42"). Storleks-
-- facettens ordning tar därför det lägsta size_sort som nyckeln har bland
-- varianterna, med tolkningen som reserv.

-- Tolkar ett storleksvärde. Tål x, X, ×, *, mellanslag, decimalkomma och
-- "cm" efter måttet. p_root och p_level2 avgör vad ett ensamt tal är.
-- Sortering i Storlek: bokstäver (100–180) → tal i Kläder (200 + tal) →
-- W/L (300 + midja + längd/100) → skor (1000 + storlek) → One size (9000).
create or replace function private.parse_size(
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

  -- Jeans (brief 110): W32 L34, W32/L34 (bara i Mode). W32 utan längd är ett tal (nedan).
  m := regexp_match(u, '^W ?(\d{2}) ?/? ?L ?(\d{2})$');
  if m is not null then
    if p_root = 'mode' then
      kind := 'apparel';
      sort := trim_scale(300 + m[1]::numeric + m[2]::numeric / 100);
      key := 'W' || m[1]::int || ' L' || m[2]::int;
    end if;
    return;
  end if;
  u := regexp_replace(u, '^W ?(\d{2})$', '\1');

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
    -- Kläder med tal (brief 110): jeansmidja och EU-storlekar, efter bokstäverna.
    elsif m[1] is null and p_root = 'mode' and p_level2 = 'klader' and w between 20 and 60 then
      kind := 'apparel'; sort := 200 + w; key := trim_scale(w)::text;
    elsif m[1] is not null or p_root = 'hem-inredning' then
      kind := 'diameter'; width_cm := w;
      sort := round(pi()::numeric / 4 * w * w, 2) * 100000 + w;
      key := 'ø' || trim_scale(w)::text;
    end if;
  end if;
end;
$$;


create or replace function private.size_key_sort(p_facet text, p_key text)
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(
    case when p_facet = 'sizes' then (
      select min(v.size_sort) from public.variants v
      where v.size_key = p_key and v.size_kind in ('apparel', 'shoe', 'one_size')
    ) end,
    (select sort from private.parse_size(
      p_key,
      case when p_facet = 'sizes' then 'mode' else 'hem-inredning' end,
      case when p_facet = 'sizes' then 'skor' end
    ))
  );
$$;

create index variants_size_key on public.variants (size_key);

revoke all on function private.parse_size(text, text, text) from public, anon, authenticated;
revoke all on function private.size_key_sort(text, text) from public, anon, authenticated;

-- Befintliga varianter tolkas om, och listmotorns vy läser de nya nycklarna.
update public.variants set size = size where size is not null;
refresh materialized view private.product_list;
