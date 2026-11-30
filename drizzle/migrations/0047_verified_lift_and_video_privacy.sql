-- REPUNIT 0047: expose only verified lifts and their videos to other users.
-- Owners can still see their own pending/rejected lifts; moderators can review all submissions.

begin;

drop policy if exists "lifts public read" on public.lifts;

create policy "lifts verified public read"
on public.lifts for select to public
using (status = 'VERIFIED');

create policy "lifts own read"
on public.lifts for select to authenticated
using (user_id = auth.uid());

create policy "lifts moderators read"
on public.lifts for select to authenticated
using (
  public.has_role(auth.uid(), 'admin')
  or public.has_role(auth.uid(), 'moderator')
);

create index if not exists lifts_verified_video_path_idx
on public.lifts(video_path)
where status = 'VERIFIED' and video_path is not null;

-- The bucket stays private. Signed-in users may read their own submissions,
-- verified proof videos, or any submission when they are an admin/moderator.
drop policy if exists "lift videos signed-in read" on storage.objects;

create policy "lift videos owner verified or moderator read"
on storage.objects for select to authenticated
using (
  bucket_id = 'lift-videos'
  and (
    (storage.foldername(name))[1] = (select auth.uid()::text)
    or exists (
      select 1
      from public.lifts l
      where l.video_path = name
        and l.status = 'VERIFIED'
    )
    or public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'moderator')
  )
);

notify pgrst, 'reload schema';
commit;
