-- REPUNIT 0043: allow users to upload and replace only their own public avatar objects.
-- Create the public "avatars" bucket through Supabase Storage (Dashboard/API).
-- A public bucket intentionally permits reads by URL; writes remain owner-scoped.

begin;

create policy "avatars_owner_upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "avatars_owner_read_for_upsert"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "avatars_owner_update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

commit;
