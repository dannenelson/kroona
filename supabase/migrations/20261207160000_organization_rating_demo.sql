-- Butiksbetyg (brief 117): betyg (0–5, en decimal) och antal omdömen per
-- organisation. DUMMYDATA: demosiffror för alla butiker och tjänster med
-- erbjudanden, stabila ur sluggen. Byts mot riktig källa i Fas 1
-- (spec-forslag.md B2). Kolumnerna läses som resten av organisationen
-- (policyn "Aktiva organisationer är publika").

alter table public.organizations
  add column rating numeric(2, 1) check (rating between 0 and 5),
  add column review_count integer check (review_count >= 0);

comment on column public.organizations.rating is 'DUMMYDATA (brief 117): butiksbetyg 0–5 för demo, riktig källa i Fas 1.';
comment on column public.organizations.review_count is 'DUMMYDATA (brief 117): antal omdömen för demo, riktig källa i Fas 1.';

update public.organizations o
set rating = round(3.8 + (abs(hashtext(o.slug)) % 11) / 10.0, 1),
    review_count = 40 + abs(hashtext(o.slug || ':omdomen')) % 2400
where exists (select 1 from public.offers f where f.seller_organization_id = o.id);
