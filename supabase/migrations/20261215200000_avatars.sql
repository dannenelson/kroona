-- Brief 133: egna profilbilder. Filen heter <user_id>/<tidsstämpel>.jpg.

-- Publik bucket: alla kan läsa en bild via dess adress. Appen skickar 512 × 512
-- JPEG (under 200 kB); gränsen stoppar annat.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Läsning via publik adress går förbi RLS. Den här regeln gäller listning genom
-- API:t (appen letar upp sina gamla filer): bara den egna mappen, så att ingen
-- kan räkna upp användarnas id:n.
create policy "Egen profilbild: lista" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Egen profilbild: ladda upp" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false)
  );

create policy "Egen profilbild: ta bort" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false)
  );
