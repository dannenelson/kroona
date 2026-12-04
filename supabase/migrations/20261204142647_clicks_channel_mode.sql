-- Brief 103: kanalen kopieras från organisationens commercial_mode vid klicket.
-- Den kan vara 'none' (ingen avtalsform), och klicket sparas ändå, så kolumnen
-- använder samma typ som organizations.commercial_mode. Tabellen är tom.
alter table public.clicks
  alter column channel type public.commercial_mode using channel::text::public.commercial_mode;
drop type public.click_channel;
