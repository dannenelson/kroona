-- Brief 87: kategorikortens bild (Hitta och Alla kategorier). Tidigare i
-- data/categories.ts; seed fyller den.
alter table public.categories add column image_url text;
