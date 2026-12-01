-- Brief 87: samlingarnas redaktionella ordning (Hem, Partnerdetalj, profiler),
-- som tidigare låg i data/. Seed sätter den; appen sorterar på den.
alter table public.collections add column position integer not null default 0;
