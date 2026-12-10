-- REPUNIT 0051: pause the AI verifier as requested and keep new lift submissions unverified.
-- The worker triggers remain defined and can be re-enabled after the verifier is ready.

begin;

create or replace function public.require_pending_lift_submission()
returns trigger
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  submitting_user uuid := auth.uid();
begin
  if submitting_user is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if new.user_id is distinct from submitting_user then
    raise exception 'You can only submit your own lifts' using errcode = '42501';
  end if;

  if new.video_path is null or btrim(new.video_path) = ''
     or split_part(new.video_path, '/', 1) <> submitting_user::text then
    raise exception 'Video proof is required in your own private folder' using errcode = '23514';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'lift-videos'
      and o.name = new.video_path
      and o.metadata->>'mimetype' in ('video/mp4', 'video/quicktime', 'video/webm')
  ) then
    raise exception 'Uploaded video not found or unsupported' using errcode = '23514';
  end if;

  -- Never trust a client-supplied status. Verification is paused, so new lifts
  -- remain pending and are shown as NOT VERIFIED until a verifier is re-enabled.
  new.status := 'PENDING';
  new.verification_reason := 'Awaiting verification.';
  new.verified_at := null;
  new.xp_awarded_at := null;
  return new;
end;
$$;

create or replace function public.protect_lift_verification_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  authorized_workflow boolean :=
    coalesce(current_setting('repunit.lift_workflow', true), '') = 'on'
    and auth.uid() is not null
    and old.user_id = auth.uid()
    and new.user_id = auth.uid();
  authorized_review boolean :=
    coalesce(current_setting('repunit.admin_lift_review', true), '') = 'on'
    and (
      public.has_role(auth.uid(), 'admin')
      or public.has_role(auth.uid(), 'moderator')
    );
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if new.user_id is distinct from old.user_id
    or new.exercise is distinct from old.exercise
    or new.weight_kg is distinct from old.weight_kg
    or new.reps is distinct from old.reps
    or new.lifted_on is distinct from old.lifted_on
    or new.plate_video_path is distinct from old.plate_video_path then
    raise exception 'Submitted lift details cannot be changed directly' using errcode = '42501';
  end if;

  if (
    new.video_path is distinct from old.video_path
    or new.status is distinct from old.status
    or new.verification_reason is distinct from old.verification_reason
    or new.verified_at is distinct from old.verified_at
    or new.xp_awarded_at is distinct from old.xp_awarded_at
  ) and not authorized_workflow and not authorized_review then
    raise exception 'Lift evidence and verification status can only be changed through the guarded workflow' using errcode = '42501';
  end if;

  return new;
end;
$$;

create or replace function public.attach_lift_video(_lift_id uuid, _video_path text)
returns public.lifts
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  result_lift public.lifts;
begin
  if auth.uid() is null then
    raise exception 'Sign in to add video proof' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 370037));

  if _video_path is null or btrim(_video_path) = ''
     or split_part(_video_path, '/', 1) <> auth.uid()::text then
    raise exception 'The video must be uploaded to your own private folder' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'lift-videos'
      and o.name = _video_path
      and o.metadata->>'mimetype' in ('video/mp4', 'video/quicktime', 'video/webm')
  ) then
    raise exception 'The uploaded video could not be found' using errcode = '23514';
  end if;

  perform set_config('repunit.lift_workflow', 'on', true);
  update public.lifts
  set video_path = _video_path,
      status = 'PENDING',
      verification_reason = 'Video proof received. Awaiting verification.',
      verified_at = null,
      xp_awarded_at = null
  where id = _lift_id
    and user_id = auth.uid()
    and status <> 'VERIFIED'
  returning * into result_lift;
  perform set_config('repunit.lift_workflow', 'off', true);

  if result_lift.id is null then
    raise exception 'Only your unverified lift can receive replacement video' using errcode = '42501';
  end if;

  return result_lift;
end;
$$;
revoke all on function public.attach_lift_video(uuid,text) from public, anon;
grant execute on function public.attach_lift_video(uuid,text) to authenticated;

-- Stop stale external worker callbacks and AI status transitions while verification is paused.
alter table public.lifts disable trigger "repunit-lift-ai-worker";
alter table public.lifts disable trigger "repunit-lift-ai-worker-requeued";
alter table public.lifts disable trigger "repunit-lift-ai-worker-video-replaced";
alter table public.lifts disable trigger "zzzz_lifts_require_ai_review";

notify pgrst, 'reload schema';
commit;
