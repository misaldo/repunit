-- REPUNIT 0071: seasonal gym leaderboard.
-- Public gym scores include verified seasonal strength from members of public Crews.
-- Users who opted out of public TOP are excluded from public gym scores.

begin;

create or replace function public.get_season_top_gyms(
  _lift text,
  _season_start date,
  _season_end date,
  _limit integer default 100
)
returns table (
  rank_position bigint,
  gym_id uuid,
  name text,
  city text,
  country text,
  member_count bigint,
  score numeric,
  best_user_id uuid,
  best_username text,
  best_avatar_url text,
  best_user_score numeric
)
language plpgsql
stable
security definer
set search_path = ''
set work_mem = '16MB'
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to view Gym seasonal rankings';
  end if;
  if _lift not in ('bench', 'squat', 'deadlift', 'total') then
    raise exception 'Invalid seasonal lift category';
  end if;
  if _season_start is null or _season_end is null or _season_end <= _season_start then
    raise exception 'Invalid season date range';
  end if;

  return query
  with user_best as materialized (
    select distinct on (l.user_id, l.exercise)
      l.user_id,
      l.exercise::text as exercise,
      l.weight_kg as best_weight,
      l.reps,
      l.lifted_on,
      l.id as lift_id
    from public.lifts l
    where l.status = 'VERIFIED'
      and l.exercise::text in ('bench', 'squat', 'deadlift')
      and l.lifted_on >= _season_start
      and l.lifted_on < _season_end
    order by l.user_id, l.exercise, l.weight_kg desc, l.reps desc, l.lifted_on asc, l.id asc
  ),
  gym_members as materialized (
    select distinct c.gym_id, cm.user_id
    from public.crews c
    join public.crew_members cm on cm.crew_id = c.id
    where c.gym_id is not null
      and c.is_public = true
  ),
  member_lifts as (
    select gm.gym_id, ub.user_id, ub.exercise, ub.best_weight
    from gym_members gm
    join user_best ub on ub.user_id = gm.user_id
    join public.profiles p on p.id = gm.user_id
    where not p.top_opt_out
  ),
  member_scores as (
    select ml.gym_id, ml.user_id,
      case when _lift = 'total' then sum(ml.best_weight) else max(ml.best_weight) end as member_score
    from member_lifts ml
    where _lift = 'total' or ml.exercise = _lift
    group by ml.gym_id, ml.user_id
    having _lift <> 'total' or count(*) = 3
  ),
  ranked_members as (
    select ms.*,
      row_number() over(partition by ms.gym_id order by ms.member_score desc, ms.user_id asc) as member_position
    from member_scores ms
  ),
  gym_scores as (
    select rm.gym_id, sum(rm.member_score)::numeric as total_score
    from ranked_members rm
    group by rm.gym_id
  ),
  best_lifters as (
    select rm.gym_id, rm.user_id, rm.member_score,
      row_number() over(partition by rm.gym_id order by rm.member_score desc, rm.user_id asc) as best_position
    from ranked_members rm
  ),
  gym_member_counts as (
    select gm.gym_id, count(*)::bigint as members
    from gym_members gm
    group by gm.gym_id
  ),
  ranked_gyms as (
    select g.id as gym_id, g.name, g.city, g.country,
      coalesce(gmc.members, 0)::bigint as member_count,
      coalesce(gs.total_score, 0)::numeric as score,
      bl.user_id as best_user_id,
      bp.username as best_username,
      bp.avatar_url as best_avatar_url,
      bl.member_score as best_user_score,
      row_number() over(order by coalesce(gs.total_score, 0) desc, g.id asc) as position
    from public.gyms g
    join public.crews c on c.gym_id = g.id and c.is_public = true
    left join gym_member_counts gmc on gmc.gym_id = g.id
    left join gym_scores gs on gs.gym_id = g.id
    left join best_lifters bl on bl.gym_id = g.id and bl.best_position = 1
    left join public.profiles bp on bp.id = bl.user_id
    group by g.id, g.name, g.city, g.country, gmc.members, gs.total_score,
      bl.user_id, bp.username, bp.avatar_url, bl.member_score
  )
  select rg.position, rg.gym_id, rg.name, rg.city, rg.country,
    rg.member_count, rg.score, rg.best_user_id, rg.best_username,
    rg.best_avatar_url, rg.best_user_score
  from ranked_gyms rg
  order by rg.position
  limit greatest(1, least(coalesce(_limit, 100), 100));
end;
$$;

revoke all on function public.get_season_top_gyms(text, date, date, integer) from public, anon;
grant execute on function public.get_season_top_gyms(text, date, date, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
