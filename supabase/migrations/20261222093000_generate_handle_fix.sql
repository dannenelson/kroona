-- Rättelse till 20261222090000_handle_rules (brief 144a): rpad(stem, 3, '1')
-- kortar också av en längre text till 3 tecken, så "verify-upgrade-…" blev
-- "ver", "anvandare" blev "anv" och "jlindeberg" blev "jli". Fyll bara ut när
-- stammen är kortare än 3 tecken.
create or replace function private.generate_handle(base text, self uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  stem text := left(private.handle_normalize(base), 20);
  candidate text;
  n integer := 1;
begin
  if stem = '' or stem like '%kroona%' then
    stem := 'anvandare';
  end if;
  if length(stem) < 3 then
    stem := rpad(stem, 3, '1');
  end if;
  candidate := stem;
  while private.handle_reserved(candidate)
    or exists (select 1 from public.profiles p where p.handle = candidate and p.id is distinct from self) loop
    n := n + 1;
    candidate := stem || n::text;
  end loop;
  return candidate;
end;
$$;
revoke all on function private.generate_handle(text, uuid) from public, anon, authenticated;
