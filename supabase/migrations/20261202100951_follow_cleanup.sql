-- Brief 90: radera konto lämnar inga rader kvar. Användarens egna rader går
-- bort via on delete cascade (profiles, collections, saved_products, follows,
-- memberships, private.ai_usage). follows.target_id saknar foreign key (målet
-- ligger i olika tabeller), så andras följningar av den raderade personen och
-- av personens samlingar tas bort här.

create function private.delete_follows_of_target()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows
  where target_id = old.id
    and target_type = (case tg_table_name when 'profiles' then 'person' else 'collection' end)::public.follow_target;
  return old;
end;
$$;
revoke all on function private.delete_follows_of_target() from public, anon, authenticated;

create trigger profiles_delete_follows after delete on public.profiles
  for each row execute function private.delete_follows_of_target();

create trigger collections_delete_follows after delete on public.collections
  for each row execute function private.delete_follows_of_target();
