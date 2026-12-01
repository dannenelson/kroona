-- Brief 87: organisationernas redaktionella ordning (t.ex. varumärkena på Hem),
-- som tidigare låg i data/. Seed sätter den; appen sorterar på den.
alter table public.organizations add column position integer not null default 0;
