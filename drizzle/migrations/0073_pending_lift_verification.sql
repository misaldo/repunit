begin;

create or replace function public.require_pending_lift_submission()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare submitting_user uuid := auth.uid();
begin
  if submitting_user is null or new.user_id is distinct from submitting_user then
    raise exception 'A lift must be submitted by its owner' using errcode = '42501';
  end if;
  if nullif(btrim(new.video_path), '') is not null then
    if split_part(new.video_path, '/', 1) <> submitting_user::text or not exists (
      select 1 from storage.objects o where o.bucket_id = 'lift-videos'
        and o.name = new.video_path and o.metadata->>'mimetype' in ('video/mp4','video/quicktime','video/webm')
    ) then
      raise exception 'Uploaded video not found or unsupported' using errcode = '23514';
    end if;
  else
    new.video_path := null;
  end if;
  new.status := 'PENDING';
  new.verification_reason := 'Awaiting video review.';
  new.verified_at := null;
  new.xp_awarded_at := null;
  return new;
end;
$$;

create or replace function public.lift_submission_policy()
returns text
language sql stable security invoker
set search_path = ''
as $$ select 'manual_review_v1'::text $$;

revoke all on function public.lift_submission_policy() from public, anon;
grant execute on function public.lift_submission_policy() to authenticated;
notify pgrst, 'reload schema';

commit;
