-- Brief 99: ett beslut i kön finns kvar även om den nya produkten raderas
-- (t.ex. försvinner ur källan och kommer tillbaka som en ny produkt), så att
-- regeln "föreslå inte samma kandidat för samma rad i källan" fortsätter gälla.
alter table public.match_suggestions alter column product_id drop not null;
alter table public.match_suggestions drop constraint match_suggestions_product_id_fkey;
alter table public.match_suggestions add constraint match_suggestions_product_id_fkey
  foreign key (product_id) references public.products (id) on delete set null;
drop index public.match_suggestions_pair;
create unique index match_suggestions_pair on public.match_suggestions
  (least(product_id, candidate_id), greatest(product_id, candidate_id))
  where product_id is not null;
