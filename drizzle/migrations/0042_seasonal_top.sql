-- REPUNIT 0042: quarter-based seasonal TOP and champion awards.
-- Season boundaries are UTC calendar quarters. The end date is exclusive.
-- Existing migrations are intentionally left untouched.

begin;

create or replace function public.get_season_top_lifters(
  _lift text,
  _season_start date,
  _season_end date,
  _limit integer default 50,
  _cursor jsonb default null
)
returns table (
  rank_position bigint,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  weight_kg numeric,
  reps integer,
  lift_id uuid,
  lifted_on date,
  has_video boolean
)
language plpgsql
stable
security definer
set search_path = ''
set work_mem = '8MB'
as $$
begin
  if _lift not in ('bench','squat','deadlift','total') then
    raise exception 'Invalid lift category';
  end if;
  if _season_start is null or _season_end is null
     or _season_start <> date_trunc('quarter', _season_start)::date
     or _season_end <> (_season_start + interval '3 months')::date then
    raise exception 'Season dates must describe one UTC calendar quarter';
  end if;

  return query
  with eligible as (
    select l.user_id, l.exercise::text as exercise, l.weight_kg, l.reps,
      l.id as lift_id, l.lifted_on, (l.video_path is not null) as has_video
    from public.lifts l
    where l.status = 'VERIFIED'
      and l.exercise::text in ('bench','squat','deadlift')
      and l.lifted_on >= _season_start
      and l.lifted_on < _season_end
  ), best as (
    select distinct on (e.user_id, e.exercise)
      e.user_id, e.exercise, e.weight_kg, e.reps, e.lift_id, e.lifted_on, e.has_video
    from eligible e
    order by e.user_id, e.exercise, e.weight_kg desc, e.reps desc, e.lifted_on asc, e.lift_id asc
  ), values_by_user as (
    select b.user_id,
      case when _lift = 'total' then sum(b.weight_kg) else max(b.weight_kg) end as score,
      case when _lift = 'total' then 1::integer
           else (array_agg(b.reps order by b.weight_kg desc, b.reps desc, b.lifted_on asc))[1] end as score_reps,
      case when _lift = 'total' then max(b.lifted_on)
           else (array_agg(b.lifted_on order by b.weight_kg desc, b.reps desc, b.lifted_on asc))[1] end as achieved_on,
      case when _lift = 'total' then null::uuid
           else (array_agg(b.lift_id order by b.weight_kg desc, b.reps desc, b.lifted_on asc))[1] end as selected_lift_id,
      bool_or(b.has_video) as any_video
    from best b
    where _lift = 'total' or b.exercise = _lift
    group by b.user_id
    having _lift <> 'total' or count(*) = 3
  ), ranked as (
    select row_number() over(order by v.score desc, v.score_reps desc, v.achieved_on asc, v.user_id asc) as position,
      v.*
    from values_by_user v
    join public.profiles p on p.id = v.user_id
    where not p.top_opt_out
  )
  select r.position, r.user_id, p.username, p.display_name, p.avatar_url,
    r.score, r.score_reps, r.selected_lift_id, r.achieved_on, r.any_video
  from ranked r
  join public.profiles p on p.id = r.user_id
  where (_cursor is null)
     or r.score < (_cursor->>'weight_kg')::numeric
     or (r.score = (_cursor->>'weight_kg')::numeric and r.score_reps < (_cursor->>'reps')::integer)
     or (r.score = (_cursor->>'weight_kg')::numeric and r.score_reps = (_cursor->>'reps')::integer
         and r.achieved_on > (_cursor->>'lifted_on')::date)
     or (r.score = (_cursor->>'weight_kg')::numeric and r.score_reps = (_cursor->>'reps')::integer
         and r.achieved_on = (_cursor->>'lifted_on')::date and r.user_id > (_cursor->>'user_id')::uuid)
  order by r.position
  limit greatest(1, least(coalesce(_limit, 50), 100));
end;
$$;

create or replace function public.get_season_top_crews(
  _lift text,
  _season_start date,
  _season_end date,
  _limit integer default 50
)
returns table (
  rank_position bigint,
  crew_id uuid,
  name text,
  emblem text,
  accent_color text,
  member_count bigint,
  score numeric
)
language plpgsql
stable
security definer
set search_path = ''
set work_mem = '16MB'
as $$
begin
  if auth.uid() is null then raise exception 'Sign in to view Crew rankings'; end if;
  if _lift not in ('bench','squat','deadlift','total') then raise exception 'Invalid lift category'; end if;
  if _season_start is null or _season_end is null
     or _season_start <> date_trunc('quarter', _season_start)::date
     or _season_end <> (_season_start + interval '3 months')::date then
    raise exception 'Season dates must describe one UTC calendar quarter';
  end if;

  return query
  with user_best as materialized (
    select distinct on (l.user_id, l.exercise)
      l.user_id, l.exercise::text as exercise, l.weight_kg as best_weight,
      l.reps, l.lifted_on
    from public.lifts l
    where l.status = 'VERIFIED'
      and l.exercise::text in ('bench','squat','deadlift')
      and l.lifted_on >= _season_start
      and l.lifted_on < _season_end
    order by l.user_id, l.exercise, l.weight_kg desc, l.reps desc, l.lifted_on asc
  ), member_best as (
    select cm.crew_id, ub.user_id, ub.exercise, ub.best_weight
    from user_best ub
    join public.crew_members cm on cm.user_id = ub.user_id
    join public.profiles member_profile on member_profile.id = ub.user_id
    where not member_profile.top_opt_out or exists (
      select 1 from public.crew_members viewer_members
      where viewer_members.crew_id = cm.crew_id and viewer_members.user_id = auth.uid()
    )
  ), scored_members as (
    select mb.crew_id, mb.user_id,
      case when _lift = 'total' then sum(mb.best_weight)
           else max(mb.best_weight) end as member_score
    from member_best mb
    where _lift = 'total' or mb.exercise = _lift
    group by mb.crew_id, mb.user_id
    having _lift <> 'total' or count(*) = 3
  ), top_five as (
    select sm.crew_id, sm.user_id, sm.member_score,
      row_number() over(partition by sm.crew_id order by sm.member_score desc, sm.user_id) as member_position
    from scored_members sm
  ), crew_scores as (
    select tf.crew_id, sum(tf.member_score)::numeric as total_score
    from top_five tf where tf.member_position <= 5 group by tf.crew_id
  ), counts as (
    select cm.crew_id, count(*)::bigint as members from public.crew_members cm group by cm.crew_id
  ), visible as (
    select c.id, c.name, c.emblem, c.accent_color, coalesce(ct.members,0) as members,
      coalesce(cs.total_score,0) as score
    from public.crews c
    left join counts ct on ct.crew_id = c.id
    left join crew_scores cs on cs.crew_id = c.id
    where c.is_public = true or exists (
      select 1 from public.crew_members mine where mine.crew_id = c.id and mine.user_id = auth.uid()
    )
  )
  select row_number() over(order by v.score desc, v.id) as position,
    v.id, v.name, v.emblem, v.accent_color, v.members, v.score
  from visible v
  order by v.score desc, v.id
  limit greatest(1, least(coalesce(_limit,50),100));
end;
$$;

create or replace function public.get_my_season_rank(
  _lift text,
  _season_start date,
  _season_end date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set work_mem = '8MB'
as $$
declare result_payload jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to view your rank'; end if;

  with ranking as materialized (
    select * from public.get_season_top_lifters(_lift, _season_start, _season_end, 10000, null)
  )
  select coalesce((
    select jsonb_build_object(
      'rank', me.rank_position,
      'value', me.weight_kg,
      'gap_kg', (
        select greatest(0, above.weight_kg - me.weight_kg)
        from ranking above where above.rank_position = me.rank_position - 1
      )
    )
    from ranking me where me.user_id = auth.uid()
  ), jsonb_build_object('rank', null, 'value', null, 'gap_kg', null))
  into result_payload;
  return result_payload;
end;
$$;

create table if not exists public.repunit_season_awards (
  id bigint generated always as identity primary key,
  season_start date not null,
  season_end date not null,
  category text not null check (category in ('lifter','crew')),
  winner_user_id uuid references public.profiles(id) on delete cascade,
  winner_crew_id uuid references public.crews(id) on delete cascade,
  score_kg numeric not null,
  award_title text not null default 'REPUNIT SEASON CHAMPION',
  awarded_at timestamptz not null default now(),
  unique (season_start, category),
  check (season_end = (season_start + interval '3 months')::date),
  check (
    (category = 'lifter' and winner_user_id is not null and winner_crew_id is null)
    or (category = 'crew' and winner_crew_id is not null and winner_user_id is null)
  )
);

alter table public.repunit_season_awards enable row level security;
revoke all on table public.repunit_season_awards from anon, authenticated;

create or replace function public.finalize_repunit_previous_season()
returns integer
language plpgsql
security definer
set search_path = ''
set work_mem = '8MB'
as $$
declare
  season_end date := date_trunc('quarter', now() at time zone 'UTC')::date;
  season_start date := (date_trunc('quarter', now() at time zone 'UTC') - interval '3 months')::date;
  inserted_count integer := 0;
  affected integer := 0;
begin
  insert into public.repunit_season_awards
    (season_start, season_end, category, winner_user_id, score_kg)
  select season_start, season_end, 'lifter', t.user_id, t.weight_kg
  from public.get_season_top_lifters('total', season_start, season_end, 1, null) t
  on conflict (season_start, category) do nothing;
  get diagnostics affected = row_count;
  inserted_count := inserted_count + affected;

  insert into public.repunit_season_awards
    (season_start, season_end, category, winner_crew_id, score_kg)
  select season_start, season_end, 'crew', t.crew_id, t.score
  from public.get_season_top_crews('total', season_start, season_end, 1) t
  on conflict (season_start, category) do nothing;
  get diagnostics affected = row_count;
  inserted_count := inserted_count + affected;

  return inserted_count;
end;
$$;

revoke all on function public.get_season_top_lifters(text,date,date,integer,jsonb) from public;
revoke all on function public.get_season_top_crews(text,date,date,integer) from public, anon;
revoke all on function public.get_my_season_rank(text,date,date) from public, anon;
revoke all on function public.finalize_repunit_previous_season() from public, anon, authenticated;
grant execute on function public.get_season_top_lifters(text,date,date,integer,jsonb) to anon, authenticated;
grant execute on function public.get_season_top_crews(text,date,date,integer) to authenticated;
grant execute on function public.get_my_season_rank(text,date,date) to authenticated;
grant execute on function public.finalize_repunit_previous_season() to service_role;

do $schedule$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    execute 'select cron.unschedule(jobid) from cron.job where jobname = ''repunit-season-awards-quarterly''';
    execute $job$select cron.schedule(
      'repunit-season-awards-quarterly',
      '15 0 1 1,4,7,10 *',
      'select public.finalize_repunit_previous_season();'
    )$job$;
  end if;
exception when undefined_table or undefined_function then
  raise notice 'pg_cron is not enabled; schedule finalize_repunit_previous_season() at each UTC quarter boundary.';
end;
$schedule$;

notify pgrst, 'reload schema';
commit;
