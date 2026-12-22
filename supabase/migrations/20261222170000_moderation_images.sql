-- Brief 145b: en dold profil- eller omslagsbild går inte att öppna.
--
-- I brief 145 tog dölj bara bort adressen ur profilen; filen låg kvar i den
-- publika bucketen avatars. Nu flyttas filen till den privata bucketen
-- moderation under samma sökväg (<user_id>/<fil>.jpg), så att den publika
-- adressen ger 404. Själva flytten görs av Edge Function moderate-image
-- (service role), som portalen anropar; databasen säger vilken fil det gäller.
--
-- - private.hidden_content.storage_path: filens sökväg för dolda bilder.
-- - admin_hide_profile_part ger nu sökvägen tillbaka (text, null för text-
--   delar), så att funktionen vet vilken fil som ska flyttas.
-- - admin_hidden_path och admin_show_profile_part: Visa igen (filen flyttas
--   tillbaka först, sedan sätts adressen och texten igen).
-- - own_hidden_content ger också sökvägen: appen hämtar en signerad adress
--   till ägarens original.
-- - admin_report ger sökvägarna, så att portalen kan visa den dolda bilden
--   via en signerad adress.
-- - Bucketen moderation: privat. Ägaren och Kroona-admin får läsa (bara via
--   signerad adress eller nedladdning med sin session), ingen laddar upp.
--   Ägaren får ta bort sina filer när de inte längre är dolda (efter att hen
--   bytt eller tagit bort bilden).

-- ---------------------------------------------------------------------------
-- Bucketen
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('moderation', 'moderation', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

alter table private.hidden_content add column storage_path text;

-- Är filen i moderation fortfarande dold? Då får ägaren inte ta bort den.
create function private.moderation_file_hidden(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.hidden_content h where h.storage_path = p_name);
$$;
revoke all on function private.moderation_file_hidden(text) from public, anon;
grant execute on function private.moderation_file_hidden(text) to authenticated;

create policy "Dold bild: ägaren och Kroona-admin läser" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'moderation'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_kroona_admin()))
  );

create policy "Dold bild: ägaren tar bort när den inte längre är dold" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'moderation'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not (select private.moderation_file_hidden(name))
  );

-- Sökvägen i avatars ur en publik adress (.../storage/v1/object/public/avatars/<sökväg>).
create function private.avatar_path(p_url text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(split_part(split_part(p_url, '/storage/v1/object/public/avatars/', 2), '?', 1), '');
$$;
revoke all on function private.avatar_path(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Dölj och Visa igen
-- ---------------------------------------------------------------------------

-- Som i 20261222150000_moderation, men ger sökvägen till den dolda bilden
-- (null för namn och bio, och för en bild som inte ligger i avatars).
drop function public.admin_hide_profile_part(uuid, text);
create function public.admin_hide_profile_part(p_user uuid, p_part text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_value text;
  saved_path text;
begin
  perform private.require_kroona_admin();
  if p_part not in ('name', 'bio', 'avatar', 'cover') then
    raise exception 'Okänd del: %', p_part using errcode = '22023';
  end if;
  select case p_part when 'name' then p.name when 'bio' then p.bio when 'avatar' then p.avatar_url else p.cover_url end
  into current_value
  from public.profiles p where p.id = p_user;
  if not found then
    raise exception 'Profilen finns inte' using errcode = 'P0002';
  end if;
  -- Redan dold: det sparade ligger kvar (kolumnen är redan tömd).
  if not exists (select 1 from private.hidden_content h where h.user_id = p_user and h.part = p_part) then
    insert into private.hidden_content (user_id, part, value, hidden_by, storage_path)
    values (
      p_user, p_part, current_value, (select auth.uid()),
      case when p_part in ('avatar', 'cover') then private.avatar_path(current_value) end
    );
  end if;
  select h.storage_path into saved_path from private.hidden_content h where h.user_id = p_user and h.part = p_part;
  update public.profiles set
    name = case when p_part = 'name' then 'Användare' else name end,
    name_hidden_at = case when p_part = 'name' then now() else name_hidden_at end,
    bio = case when p_part = 'bio' then null else bio end,
    bio_hidden_at = case when p_part = 'bio' then now() else bio_hidden_at end,
    avatar_url = case when p_part = 'avatar' then null else avatar_url end,
    avatar_hidden_at = case when p_part = 'avatar' then now() else avatar_hidden_at end,
    cover_url = case when p_part = 'cover' then null else cover_url end,
    cover_hidden_at = case when p_part = 'cover' then now() else cover_hidden_at end
  where id = p_user;
  perform private.handle_reports('profile', p_user, 'actioned');
  insert into public.notifications (user_id, type, payload)
  values (p_user, 'moderation_hidden', jsonb_build_object('part', p_part));
  return saved_path;
end;
$$;

-- Sökvägen till en dold bild (för Visa igen: filen flyttas tillbaka först).
create function public.admin_hidden_path(p_user uuid, p_part text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_kroona_admin();
  return (select h.storage_path from private.hidden_content h where h.user_id = p_user and h.part = p_part);
end;
$$;

-- Visa igen: innehållet tillbaka i profilen och flaggan bort. 'ok', eller
-- 'none' när delen inte är dold (t.ex. ägaren har redan bytt den).
create function public.admin_show_profile_part(p_user uuid, p_part text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved private.hidden_content%rowtype;
begin
  perform private.require_kroona_admin();
  select * into saved from private.hidden_content h where h.user_id = p_user and h.part = p_part;
  if not found then
    return 'none';
  end if;
  update public.profiles set
    name = case when p_part = 'name' then coalesce(saved.value, name) else name end,
    name_hidden_at = case when p_part = 'name' then null else name_hidden_at end,
    bio = case when p_part = 'bio' then saved.value else bio end,
    bio_hidden_at = case when p_part = 'bio' then null else bio_hidden_at end,
    avatar_url = case when p_part = 'avatar' then saved.value else avatar_url end,
    avatar_hidden_at = case when p_part = 'avatar' then null else avatar_hidden_at end,
    cover_url = case when p_part = 'cover' then saved.value else cover_url end,
    cover_hidden_at = case when p_part = 'cover' then null else cover_hidden_at end
  where id = p_user;
  delete from private.hidden_content h where h.user_id = p_user and h.part = p_part;
  return 'ok';
end;
$$;

-- Ägarens dolda delar, nu med sökvägen till en dold bild.
drop function public.own_hidden_content();
create function public.own_hidden_content()
returns table (part text, value text, hidden_at timestamptz, storage_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select h.part, h.value, h.hidden_at, h.storage_path
  from private.hidden_content h where h.user_id = (select auth.uid());
$$;

-- En rapport: som i 20261222150000_moderation, och för en profil sökvägarna
-- till dolda bilder ('hidden_paths'), som portalen visar via en signerad adress.
create or replace function public.admin_report(p_type text, p_target uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  content jsonb;
begin
  perform private.require_kroona_admin();
  if p_type = 'profile' then
    select jsonb_build_object(
      'id', p.id,
      'name', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'name'), p.name),
      'handle', p.handle,
      'bio', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'bio'), p.bio),
      'avatar_url', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'avatar'), p.avatar_url),
      'cover_url', coalesce((select h.value from private.hidden_content h where h.user_id = p.id and h.part = 'cover'), p.cover_url),
      'social', p.social,
      'is_public', p.is_public,
      'hidden', jsonb_build_object(
        'name', p.name_hidden_at, 'bio', p.bio_hidden_at, 'avatar', p.avatar_hidden_at, 'cover', p.cover_hidden_at),
      'hidden_paths', jsonb_build_object(
        'avatar', (select h.storage_path from private.hidden_content h where h.user_id = p.id and h.part = 'avatar'),
        'cover', (select h.storage_path from private.hidden_content h where h.user_id = p.id and h.part = 'cover'))
    ) into content
    from public.profiles p where p.id = p_target;
  else
    select jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'description', c.description,
      'cover_url', c.cover_url,
      'kind', c.kind,
      'visibility', c.visibility,
      'owner_name', o.name,
      'owner_handle', o.handle,
      'hidden_at', c.hidden_by_kroona_at,
      'products', coalesce((
        select jsonb_agg(jsonb_build_object('name', x.name, 'brand', x.brand, 'thumb_url', x.thumb) order by x.position)
        from (
          select p.name, b.name as brand, i.position,
            (select coalesce(pi.thumb_url, pi.url) from public.product_images pi where pi.product_id = p.id order by pi.position limit 1) as thumb
          from public.collection_items i
          join public.products p on p.id = i.product_id
          join public.brands b on b.id = p.brand_id
          where i.collection_id = c.id
          order by i.position, i.added_at
          limit 8
        ) x
      ), '[]'::jsonb)
    ) into content
    from public.collections c
    left join public.profiles o on o.id = c.owner_user_id
    where c.id = p_target;
  end if;
  return jsonb_build_object(
    'target_type', p_type,
    'target_id', p_target,
    'content', content,
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'reason', r.reason, 'details', r.details, 'created_at', r.created_at,
        'status', r.status, 'handled_at', r.handled_at,
        'reporter_handle', rp.handle
      ) order by r.created_at desc)
      from public.reports r
      left join public.profiles rp on rp.id = r.reporter_id
      where r.target_type = p_type and r.target_id = p_target
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Rättigheter
-- ---------------------------------------------------------------------------

revoke all on function
  public.admin_hide_profile_part(uuid, text), public.admin_hidden_path(uuid, text),
  public.admin_show_profile_part(uuid, text), public.own_hidden_content()
from public, anon;
grant execute on function
  public.admin_hide_profile_part(uuid, text), public.admin_hidden_path(uuid, text),
  public.admin_show_profile_part(uuid, text), public.own_hidden_content()
to authenticated, service_role;
