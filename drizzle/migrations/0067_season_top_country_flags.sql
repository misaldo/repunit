-- REPUNIT 0067: expose optional country flags and the best available PR video for visible TOP lifters.
-- A country is shown only when the user has filled in profiles.country_code.
-- This helper only returns extras for users who are actually present in the requested seasonal TOP.

begin;

create or replace function public.get_season_top_lifter_extras(
  _lift text,
  _season_start date,
  _season_end date,
  _user_ids uuid[]
)
returns table (
  user_id uuid,
  country_code text,
  video_lift_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  with visible_top as materialized (
    select ranked.user_id
    from public.get_season_top_lifters(_lift, _season_start, _season_end, 10000, null) ranked
    where ranked.user_id = any(coalesce(_user_ids, array[]::uuid[]))
  ),
  video_lifts as (
    select distinct on (l.user_id)
      l.user_id,
      l.id as video_lift_id
    from public.lifts l
    join visible_top visible on visible.user_id = l.user_id
    where l.status = 'VERIFIED'
      and l.video_path is not null
      and l.exercise::text in ('bench', 'squat', 'deadlift')
      and l.lifted_on >= _season_start
      and l.lifted_on < _season_end
      and (_lift = 'total' or l.exercise::text = _lift)
    order by l.user_id, l.weight_kg desc, l.reps desc, l.lifted_on asc, l.id asc
  )
  select visible.user_id, profile.country_code::text, video.video_lift_id
  from visible_top visible
  join public.profiles profile on profile.id = visible.user_id
  left join video_lifts video on video.user_id = visible.user_id;
$$;

revoke all on function public.get_season_top_lifter_extras(text, date, date, uuid[]) from public;
grant execute on function public.get_season_top_lifter_extras(text, date, date, uuid[]) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
