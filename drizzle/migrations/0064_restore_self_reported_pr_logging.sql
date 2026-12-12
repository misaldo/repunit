-- REPUNIT 0064: restore self-reported PR logging.
-- 0051 made video mandatory and left every new lift PENDING, so no new PR could
-- reach TOP or Crew Battles. Video is optional again and new lifts count at once
-- (self-reported, same model as 0028). No AI or human verification is implied.

begin;

-- The live database has a second video gate that no migration in this repo
-- creates. It must go too, or video stays mandatory.
drop trigger if exists trg_lifts_require_video_before_insert on public.lifts;

create or replace function public.require_pending_lift_submission()
returns trigger
language plpgsql
security definer
set search_path = public, storage
as $function$
declare
  submitting_user uuid := auth.uid();
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if submitting_user is null or new.user_id is distinct from submitting_user then
    raise exception 'A lift must be submitted by its owner' using errcode = '42501';
  end if;

  if new.video_path is not null and btrim(new.video_path) <> '' then
    if split_part(new.video_path, '/', 1) <> submitting_user::text then
      raise exception 'The uploaded video must belong to the submitting user' using errcode = '42501';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'lift-videos'
        and o.name = new.video_path
        and o.metadata->>'mimetype' in ('video/mp4', 'video/quicktime', 'video/webm')
    ) then
      raise exception 'The video upload has not completed. Please retry the submission.' using errcode = '23514';
    end if;
  else
    new.video_path := null;
  end if;

  new.status := 'VERIFIED';
  new.verification_reason := null;
  new.verified_at := now();
  new.xp_awarded_at := null;
  return new;
end;
$function$;

notify pgrst, 'reload schema';
commit;
