-- Brief 94: storlek som reserv. I HomeRooms fil saknar många varianter
-- storlek (Fashion:size tom) men skiljer sig ändå, t.ex. badrock S/M och L/XL
-- eller posters i tre format; storleken står då efter grupp-id:t i säljarens
-- id (1745524-01-LXL). Urvalet markerar rader där färg och storlek krockar
-- inom gruppen, och inläsningen tar då suffixet som storlek.

alter table public.import_staging
  add column color text,
  add column size text,
  add column use_suffix boolean not null default false;

create or replace function public.import_select(p_run uuid)
returns integer
language plpgsql
security definer
set search_path = ''
set statement_timeout = '120s'
as $$
declare
  v_source uuid;
  v_per integer;
  v_selected integer;
begin
  select r.source_id, (s.selection->>'per_category')::integer into v_source, v_per
  from public.import_runs r join public.sources s on s.id = r.source_id
  where r.id = p_run;

  if v_per is null then
    update public.import_staging set selected = true where run_id = p_run;
  else
    with groups as (
      -- En rad per grupp: kategori och stig från gruppens första rad.
      select distinct on (st.group_id) st.group_id, st.category_id, st.merchant_path,
        exists (
          select 1 from public.product_sources ps where ps.source_id = v_source and ps.source_group_id = st.group_id
        ) as existing
      from public.import_staging st
      where st.run_id = p_run
      order by st.group_id, st.line
    ),
    ranked as (
      select g.*,
        row_number() over (partition by g.category_id, g.merchant_path order by g.group_id) as rank_in_path
      from groups g
    ),
    ordered as (
      select r.group_id,
        row_number() over (
          partition by r.category_id
          order by (not r.existing), r.rank_in_path, r.merchant_path, r.group_id
        ) as place
      from ranked r
    )
    update public.import_staging st
    set selected = true
    from ordered o
    where st.run_id = p_run and st.group_id = o.group_id and o.place <= v_per;
  end if;

  -- Krock på (färg, storlek) inom en grupp: storleken tas ur säljarens id.
  with clashes as (
    select group_id, color, size
    from public.import_staging
    where run_id = p_run and selected
    group by group_id, color, size
    having count(*) > 1
  )
  update public.import_staging st
  set use_suffix = true
  from clashes c
  where st.run_id = p_run and st.selected and st.group_id = c.group_id
    and st.color is not distinct from c.color and st.size is not distinct from c.size;

  select count(distinct group_id) into v_selected from public.import_staging where run_id = p_run and selected;
  update public.import_runs
  set skipped = skipped + (select count(*) from public.import_staging where run_id = p_run and not selected)
  where id = p_run;
  return v_selected;
end;
$$;
revoke all on function public.import_select(uuid) from public, anon, authenticated;
grant execute on function public.import_select(uuid) to service_role;
