-- REPUNIT 0075: competitive Crew Battles with locked rosters and matchmaking.
-- Existing direct challenges and battle history remain available.

begin;

alter table public.crew_battles
  add column if not exists challenger_accepted_at timestamptz,
  add column if not exists opponent_accepted_at timestamptz,
  add column if not exists matchmaking boolean not null default false,
  add column if not exists accept_by timestamptz not null default (now() + interval '24 hours');

create table if not exists public.profile_competition_metrics (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  bodyweight_kg numeric(5,2) not null check (bodyweight_kg between 25 and 350),
  updated_at timestamptz not null default now()
);
alter table public.profile_competition_metrics enable row level security;
revoke all on public.profile_competition_metrics from anon, authenticated;
grant select, insert, update, delete on public.profile_competition_metrics to authenticated;
drop policy if exists "users manage own competition metrics" on public.profile_competition_metrics;
create policy "users manage own competition metrics"
  on public.profile_competition_metrics for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.crew_battle_matchmaking_queue (
  crew_id uuid primary key references public.crews(id) on delete cascade,
  queued_by uuid not null references public.profiles(id) on delete cascade,
  battle_rating numeric(12,4) not null check (battle_rating >= 0),
  roster_user_ids uuid[] not null check (cardinality(roster_user_ids) between 1 and 10),
  queued_at timestamptz not null default now()
);
create index if not exists crew_battle_matchmaking_rating_idx
  on public.crew_battle_matchmaking_queue (battle_rating, queued_at);

create table if not exists public.crew_battle_roster (
  battle_id uuid not null references public.crew_battles(id) on delete cascade,
  crew_id uuid not null references public.crews(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  bodyweight_kg numeric(5,2) not null check (bodyweight_kg between 25 and 350),
  pre_battle_rating numeric(12,4) not null check (pre_battle_rating >= 0),
  created_at timestamptz not null default now(),
  primary key (battle_id, user_id),
  unique (battle_id, crew_id, user_id)
);
create index if not exists crew_battle_roster_crew_idx
  on public.crew_battle_roster (crew_id, battle_id);

alter table public.crew_battle_matchmaking_queue enable row level security;
alter table public.crew_battle_roster enable row level security;
revoke all on public.crew_battle_matchmaking_queue from anon, authenticated;
revoke all on public.crew_battle_roster from anon, authenticated;
grant select on public.crew_battle_matchmaking_queue, public.crew_battle_roster to authenticated;

drop policy if exists "crew members read own battle queue" on public.crew_battle_matchmaking_queue;
create policy "crew members read own battle queue"
  on public.crew_battle_matchmaking_queue for select to authenticated
  using (public.is_crew_member(crew_id, auth.uid()));

drop policy if exists "crew members read battle rosters" on public.crew_battle_roster;
create policy "crew members read battle rosters"
  on public.crew_battle_roster for select to authenticated
  using (
    public.is_crew_member(crew_id, auth.uid())
    and exists (
      select 1 from public.crew_battles b
      where b.id = battle_id
        and (public.is_crew_member(b.challenger_crew_id, auth.uid())
          or public.is_crew_member(b.opponent_crew_id, auth.uid()))
    )
  );

-- Relative strength is used for matchmaking and scoring. Each lifter must have
-- verified best lifts in all three competition lifts and a recorded bodyweight.
-- The bodyweight exponent (0.67) reduces the raw-size advantage without
-- requiring sex-specific coefficients that REPUNIT does not currently collect.
create or replace function public.crew_battle_roster_snapshot(_crew uuid)
returns table(user_id uuid, bodyweight_kg numeric, relative_rating numeric)
language sql stable security definer
set search_path = public
as $$
  with best as (
    select l.user_id,
      max(l.weight_kg) filter (where l.exercise::text = 'bench') as bench,
      max(l.weight_kg) filter (where l.exercise::text = 'squat') as squat,
      max(l.weight_kg) filter (where l.exercise::text = 'deadlift') as deadlift
    from public.lifts l
    join public.crew_members cm on cm.user_id = l.user_id and cm.crew_id = _crew
    where l.status = 'VERIFIED'
      and l.exercise::text in ('bench','squat','deadlift')
    group by l.user_id
  )
  select p.id, m.bodyweight_kg,
    round(((best.bench + best.squat + best.deadlift) / power(m.bodyweight_kg, 0.67))::numeric, 4)
  from best
  join public.profiles p on p.id = best.user_id
  join public.profile_competition_metrics m on m.user_id = p.id
  where m.bodyweight_kg between 25 and 350
    and best.bench is not null and best.squat is not null and best.deadlift is not null
  order by relative_rating desc, p.id
  limit 10;
$$;

create or replace function public.crew_battle_team_rating(_crew uuid)
returns numeric
language sql stable security definer
set search_path = public
as $$
  select coalesce(round(avg(s.relative_rating)::numeric, 4), 0)
  from public.crew_battle_roster_snapshot(_crew) s;
$$;

create or replace function public.repunit_store_battle_roster(
  _battle uuid,
  _crew uuid,
  _user_ids uuid[]
)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if cardinality(_user_ids) < 1 or cardinality(_user_ids) > 10 then
    raise exception 'A Battle roster must contain between 1 and 10 lifters';
  end if;
  if (select count(distinct x) from unnest(_user_ids) as x) <> cardinality(_user_ids) then
    raise exception 'Duplicate roster members are not allowed';
  end if;

  insert into public.crew_battle_roster (battle_id, crew_id, user_id, bodyweight_kg, pre_battle_rating)
  select _battle, _crew, s.user_id, s.bodyweight_kg, s.relative_rating
  from public.crew_battle_roster_snapshot(_crew) s
  where s.user_id = any(_user_ids);

  if (select count(*) from public.crew_battle_roster where battle_id = _battle and crew_id = _crew) <> cardinality(_user_ids) then
    raise exception 'Every selected lifter must have verified Bench, Squat and Deadlift results and a bodyweight';
  end if;
end;
$$;

create or replace function public.challenge_crew_competitive(_challenger uuid, _opponent uuid)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  battle_id uuid;
  challenger_roster uuid[];
  opponent_roster uuid[];
  challenger_rating numeric;
  opponent_rating numeric;
  member record;
begin
  if auth.uid() is null then raise exception 'Sign in to challenge a Crew'; end if;
  if _challenger = _opponent then raise exception 'Choose a different Crew'; end if;
  perform pg_advisory_xact_lock(hashtext('repunit-crew-battle-matchmaking'));
  if not exists (
    select 1 from public.crew_members
    where crew_id = _challenger and user_id = auth.uid() and role = 'admin'
  ) then raise exception 'Only Crew admins can send challenges'; end if;
  if exists (
    select 1 from public.crew_battles
    where status in ('pending','active','scheduled')
      and (_challenger in (challenger_crew_id, opponent_crew_id)
        or _opponent in (challenger_crew_id, opponent_crew_id))
  ) then raise exception 'One of these Crews already has a pending or active Battle'; end if;

  select array_agg(user_id order by relative_rating desc), avg(relative_rating)
    into challenger_roster, challenger_rating
  from public.crew_battle_roster_snapshot(_challenger);
  select array_agg(user_id order by relative_rating desc), avg(relative_rating)
    into opponent_roster, opponent_rating
  from public.crew_battle_roster_snapshot(_opponent);

  if coalesce(cardinality(challenger_roster),0) = 0 or coalesce(cardinality(opponent_roster),0) = 0 then
    raise exception 'Both Crews need at least one eligible lifter with verified Bench, Squat and Deadlift results and bodyweight';
  end if;
  if cardinality(challenger_roster) <> cardinality(opponent_roster) then
    raise exception 'Both Crews must have the same number of eligible Battle lifters';
  end if;

  insert into public.crew_battles (
    challenger_crew_id, opponent_crew_id, category, starts_at, ends_at,
    status, created_by, is_weekly, challenger_accepted_at, matchmaking
  ) values (
    _challenger, _opponent, 'volume', now(), now() + interval '7 days',
    'pending', auth.uid(), false, now(), false
  ) returning id into battle_id;

  perform public.repunit_store_battle_roster(battle_id, _challenger, challenger_roster);
  perform public.repunit_store_battle_roster(battle_id, _opponent, opponent_roster);

  insert into public.notifications (user_id, actor_id, kind, title, body, href)
  select cm.user_id, auth.uid(), 'battle', 'Crew challenge received',
    'Your Crew has been challenged. Open BATTLES to accept or decline.',
    '/battles/' || battle_id::text
  from public.crew_members cm where cm.crew_id = _opponent;
  return battle_id;
end;
$$;

create or replace function public.join_crew_battle_matchmaking(_crew uuid)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  own_roster uuid[];
  own_rating numeric;
  own_size integer;
  rival public.crew_battle_matchmaking_queue%rowtype;
  battle_id uuid;
  left_crew uuid;
  right_crew uuid;
  left_roster uuid[];
  right_roster uuid[];
  member record;
begin
  if auth.uid() is null then raise exception 'Sign in to find a Battle'; end if;
  if not exists (
    select 1 from public.crew_members
    where crew_id = _crew and user_id = auth.uid() and role = 'admin'
  ) then raise exception 'Only Crew admins can start matchmaking'; end if;

  perform pg_advisory_xact_lock(hashtext('repunit-crew-battle-matchmaking'));
  if exists (
    select 1 from public.crew_battles
    where status in ('pending','active','scheduled')
      and (_crew in (challenger_crew_id, opponent_crew_id))
  ) then raise exception 'Your Crew already has a pending or active Battle'; end if;

  select array_agg(user_id order by relative_rating desc), avg(relative_rating)
    into own_roster, own_rating
  from public.crew_battle_roster_snapshot(_crew);
  own_size := coalesce(cardinality(own_roster),0);
  if own_size = 0 then
    raise exception 'Your Crew needs at least one eligible lifter with verified Bench, Squat and Deadlift results and bodyweight';
  end if;

  select * into rival
  from public.crew_battle_matchmaking_queue q
  where q.crew_id <> _crew
    and cardinality(q.roster_user_ids) = own_size
    and abs(q.battle_rating - own_rating) <= greatest(own_rating * 0.25, 2)
  order by abs(q.battle_rating - own_rating), q.queued_at
  limit 1
  for update skip locked;

  if not found then
    insert into public.crew_battle_matchmaking_queue (crew_id, queued_by, battle_rating, roster_user_ids)
    values (_crew, auth.uid(), own_rating, own_roster)
    on conflict (crew_id) do update
      set queued_by = excluded.queued_by,
          battle_rating = excluded.battle_rating,
          roster_user_ids = excluded.roster_user_ids,
          queued_at = now();
    return jsonb_build_object('status','searching','rating',own_rating,'roster_size',own_size);
  end if;

  left_crew := rival.crew_id;
  right_crew := _crew;
  left_roster := rival.roster_user_ids;
  right_roster := own_roster;

  if exists (
    select 1 from public.crew_battles
    where status in ('pending','active','scheduled')
      and (left_crew in (challenger_crew_id, opponent_crew_id)
        or right_crew in (challenger_crew_id, opponent_crew_id))
  ) then
    delete from public.crew_battle_matchmaking_queue where crew_id = rival.crew_id;
    return jsonb_build_object('status','searching','rating',own_rating,'roster_size',own_size);
  end if;

  insert into public.crew_battles (
    challenger_crew_id, opponent_crew_id, category, starts_at, ends_at,
    status, created_by, is_weekly, opponent_accepted_at, matchmaking
  ) values (
    left_crew, right_crew, 'volume', now(), now() + interval '7 days',
    'pending', auth.uid(), false, now(), true
  ) returning id into battle_id;

  perform public.repunit_store_battle_roster(battle_id, left_crew, left_roster);
  perform public.repunit_store_battle_roster(battle_id, right_crew, right_roster);
  delete from public.crew_battle_matchmaking_queue where crew_id in (left_crew,right_crew);

  insert into public.notifications (user_id, actor_id, kind, title, body, href)
  select cm.user_id, auth.uid(), 'battle', 'Match found',
    'A Crew with similar strength is ready to Battle. Open BATTLES to confirm.',
    '/battles/' || battle_id::text
  from public.crew_members cm where cm.crew_id = left_crew;
  return jsonb_build_object('status','matched','battle_id',battle_id,'opponent_crew_id',left_crew);
end;
$$;

create or replace function public.cancel_crew_battle_matchmaking(_crew uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('repunit-crew-battle-matchmaking'));
  if auth.uid() is null or not exists (
    select 1 from public.crew_members
    where crew_id = _crew and user_id = auth.uid() and role = 'admin'
  ) then raise exception 'Only Crew admins can cancel matchmaking'; end if;
  delete from public.crew_battle_matchmaking_queue where crew_id = _crew;
end;
$$;

create or replace function public.respond_competitive_crew_battle(_battle uuid, _accept boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  b public.crew_battles%rowtype;
  my_side text;
begin
  if auth.uid() is null then raise exception 'Sign in to respond'; end if;
  select * into b from public.crew_battles where id = _battle for update;
  if not found or b.status <> 'pending' then raise exception 'This Battle is no longer waiting for confirmation'; end if;
  if now() > b.accept_by then
    update public.crew_battles set status = 'cancelled' where id = _battle;
    return;
  end if;

  if exists (select 1 from public.crew_members where crew_id = b.challenger_crew_id and user_id = auth.uid() and role = 'admin') then
    my_side := 'challenger';
  elsif exists (select 1 from public.crew_members where crew_id = b.opponent_crew_id and user_id = auth.uid() and role = 'admin') then
    my_side := 'opponent';
  else
    raise exception 'Only an admin of either Crew can respond';
  end if;

  if not _accept then
    update public.crew_battles set status = 'cancelled' where id = _battle;
    return;
  end if;

  if my_side = 'challenger' then
    update public.crew_battles set challenger_accepted_at = coalesce(challenger_accepted_at, now()) where id = _battle;
  else
    update public.crew_battles set opponent_accepted_at = coalesce(opponent_accepted_at, now()) where id = _battle;
  end if;

  select * into b from public.crew_battles where id = _battle;
  if b.challenger_accepted_at is not null and b.opponent_accepted_at is not null then
    update public.crew_battles
      set status = 'active', starts_at = now(), ends_at = now() + interval '7 days'
      where id = _battle;
  end if;
end;
$$;

create or replace function public.crew_battle_competitive_score(_battle uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  b public.crew_battles%rowtype;
  left_total numeric := 0;
  right_total numeric := 0;
  left_contributors jsonb := '[]'::jsonb;
  right_contributors jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to view this Battle'; end if;
  select * into b from public.crew_battles where id = _battle;
  if not found then raise exception 'Battle not found'; end if;
  if not (
    public.is_crew_member(b.challenger_crew_id, auth.uid())
    or public.is_crew_member(b.opponent_crew_id, auth.uid())
  ) then raise exception 'Join one of the Crews to view this Battle'; end if;

  -- Preserve score display for historical battles created before roster snapshots.
  if not exists (select 1 from public.crew_battle_roster where battle_id = _battle) then
    return public.crew_battle_score(_battle);
  end if;

  with member_scores as (
    select r.crew_id, r.user_id, r.bodyweight_kg,
      coalesce(max(l.weight_kg) filter (where l.exercise::text = 'bench'),0)
      + coalesce(max(l.weight_kg) filter (where l.exercise::text = 'squat'),0)
      + coalesce(max(l.weight_kg) filter (where l.exercise::text = 'deadlift'),0) as total_kg
    from public.crew_battle_roster r
    left join public.lifts l
      on l.user_id = r.user_id
      and l.status = 'VERIFIED'
      and l.lifted_on >= b.starts_at::date
      and l.lifted_on < b.ends_at::date
      and l.exercise::text in ('bench','squat','deadlift')
    where r.battle_id = _battle
    group by r.crew_id, r.user_id, r.bodyweight_kg
  ), normalized as (
    select ms.crew_id, ms.user_id,
      round((ms.total_kg / power(ms.bodyweight_kg,0.67))::numeric,4) as score
    from member_scores ms
  )
  select coalesce(sum(score),0) into left_total from normalized where crew_id = b.challenger_crew_id;
  with member_scores as (
    select r.crew_id, r.user_id, r.bodyweight_kg,
      coalesce(max(l.weight_kg) filter (where l.exercise::text = 'bench'),0)
      + coalesce(max(l.weight_kg) filter (where l.exercise::text = 'squat'),0)
      + coalesce(max(l.weight_kg) filter (where l.exercise::text = 'deadlift'),0) as total_kg
    from public.crew_battle_roster r
    left join public.lifts l
      on l.user_id = r.user_id
      and l.status = 'VERIFIED'
      and l.lifted_on >= b.starts_at::date
      and l.lifted_on < b.ends_at::date
      and l.exercise::text in ('bench','squat','deadlift')
    where r.battle_id = _battle
    group by r.crew_id, r.user_id, r.bodyweight_kg
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', ranked.user_id, 'username', ranked.username,
    'display_name', ranked.display_name, 'weight', ranked.score
  ) order by ranked.score desc), '[]'::jsonb)
  into left_contributors
  from (
    select n.user_id, p.username, p.display_name, n.score
    from (
      select ms.user_id, round((ms.total_kg / power(ms.bodyweight_kg,0.67))::numeric,4) as score
      from (
        select r.user_id, r.bodyweight_kg,
          coalesce(max(l.weight_kg) filter (where l.exercise::text='bench'),0)
          + coalesce(max(l.weight_kg) filter (where l.exercise::text='squat'),0)
          + coalesce(max(l.weight_kg) filter (where l.exercise::text='deadlift'),0) as total_kg
        from public.crew_battle_roster r
        left join public.lifts l on l.user_id=r.user_id and l.status='VERIFIED'
          and l.lifted_on>=b.starts_at::date and l.lifted_on<b.ends_at::date
          and l.exercise::text in ('bench','squat','deadlift')
        where r.battle_id=_battle and r.crew_id=b.challenger_crew_id
        group by r.user_id,r.bodyweight_kg
      ) ms
    ) n join public.profiles p on p.id=n.user_id
    order by n.score desc limit 10
  ) ranked;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', ranked.user_id, 'username', ranked.username,
    'display_name', ranked.display_name, 'weight', ranked.score
  ) order by ranked.score desc), '[]'::jsonb)
  into right_contributors
  from (
    select n.user_id, p.username, p.display_name, n.score
    from (
      select r.user_id, round((
        (coalesce(max(l.weight_kg) filter (where l.exercise::text='bench'),0)
        + coalesce(max(l.weight_kg) filter (where l.exercise::text='squat'),0)
        + coalesce(max(l.weight_kg) filter (where l.exercise::text='deadlift'),0))
        / power(r.bodyweight_kg,0.67)
      )::numeric,4) as score
      from public.crew_battle_roster r
      left join public.lifts l on l.user_id=r.user_id and l.status='VERIFIED'
        and l.lifted_on>=b.starts_at::date and l.lifted_on<b.ends_at::date
        and l.exercise::text in ('bench','squat','deadlift')
      where r.battle_id=_battle and r.crew_id=b.opponent_crew_id
      group by r.user_id,r.bodyweight_kg
    ) n join public.profiles p on p.id=n.user_id
    order by n.score desc limit 10
  ) ranked;

  select coalesce(sum(score),0) into right_total
  from (
    select round((
      (coalesce(max(l.weight_kg) filter (where l.exercise::text='bench'),0)
      + coalesce(max(l.weight_kg) filter (where l.exercise::text='squat'),0)
      + coalesce(max(l.weight_kg) filter (where l.exercise::text='deadlift'),0))
      / power(r.bodyweight_kg,0.67)
    )::numeric,4) as score
    from public.crew_battle_roster r
    left join public.lifts l on l.user_id=r.user_id and l.status='VERIFIED'
      and l.lifted_on>=b.starts_at::date and l.lifted_on<b.ends_at::date
      and l.exercise::text in ('bench','squat','deadlift')
    where r.battle_id=_battle and r.crew_id=b.opponent_crew_id
    group by r.user_id,r.bodyweight_kg
  ) scores;

  return jsonb_build_object(
    'left',jsonb_build_object('total',left_total,'contributors',left_contributors),
    'right',jsonb_build_object('total',right_total,'contributors',right_contributors)
  );
end;
$$;

revoke all on function public.crew_battle_roster_snapshot(uuid) from public, anon;
revoke all on function public.crew_battle_team_rating(uuid) from public, anon;
revoke all on function public.repunit_store_battle_roster(uuid,uuid,uuid[]) from public, anon, authenticated;
revoke all on function public.challenge_crew_competitive(uuid,uuid) from public, anon;
revoke all on function public.join_crew_battle_matchmaking(uuid) from public, anon;
revoke all on function public.cancel_crew_battle_matchmaking(uuid) from public, anon;
revoke all on function public.respond_competitive_crew_battle(uuid,boolean) from public, anon;
revoke all on function public.crew_battle_competitive_score(uuid) from public, anon;
grant execute on function public.challenge_crew_competitive(uuid,uuid) to authenticated;
grant execute on function public.join_crew_battle_matchmaking(uuid) to authenticated;
grant execute on function public.cancel_crew_battle_matchmaking(uuid) to authenticated;
grant execute on function public.respond_competitive_crew_battle(uuid,boolean) to authenticated;
grant execute on function public.crew_battle_competitive_score(uuid) to authenticated;

commit;
notify pgrst, 'reload schema';
