-- REPUNIT 0076: flexible Crew Battles matchmaking without PR/bodyweight eligibility.
-- Matchmaking always accepts a non-empty Crew roster, prefers similar size and strength,
-- and progressively relaxes by ranking every available queued Crew instead of hard-rejecting.
-- Battle scoring uses verified Bench + Squat + Deadlift performed during the Battle window.

begin;

-- Preserve historical roster weights and legacy scoring. New roster rows may leave
-- bodyweight empty, and new Battles opt in to bodyweight-free scoring explicitly.
alter table public.crew_battle_roster
  alter column bodyweight_kg drop not null,
  alter column pre_battle_rating drop not null;

alter table public.crew_battle_matchmaking_queue
  alter column battle_rating drop not null,
  drop constraint if exists crew_battle_matchmaking_queue_battle_rating_check;

alter table public.crew_battles
  add column if not exists competitive_scoring boolean not null default false;

-- Keep the original scorer available for every Battle created before this migration.
alter function public.crew_battle_competitive_score(uuid)
  rename to crew_battle_competitive_score_v1;
revoke all on function public.crew_battle_competitive_score_v1(uuid)
  from public, anon, authenticated;

create or replace function public.crew_battle_roster_snapshot(_crew uuid)
returns table(user_id uuid, bodyweight_kg numeric, relative_rating numeric)
language sql
stable
security definer
set search_path = public
as $$
  with member_strength as (
    select
      cm.user_id,
      cm.joined_at,
      case when count(l.weight_kg) = 0 then null::numeric else
        (
          coalesce(max(l.weight_kg) filter (where l.exercise::text = 'bench'), 0)
          + coalesce(max(l.weight_kg) filter (where l.exercise::text = 'squat'), 0)
          + coalesce(max(l.weight_kg) filter (where l.exercise::text = 'deadlift'), 0)
        )::numeric
      end as strength_rating
    from public.crew_members cm
    left join public.lifts l
      on l.user_id = cm.user_id
      and l.status = 'VERIFIED'
      and l.exercise::text in ('bench', 'squat', 'deadlift')
    where cm.crew_id = _crew
    group by cm.user_id, cm.joined_at
  )
  select
    ms.user_id,
    null::numeric as bodyweight_kg,
    ms.strength_rating as relative_rating
  from member_strength ms
  order by ms.strength_rating desc nulls last, ms.joined_at asc, ms.user_id
  limit 10;
$$;

create or replace function public.crew_battle_team_rating(_crew uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select round(avg(s.relative_rating)::numeric, 4)
  from public.crew_battle_roster_snapshot(_crew) s;
$$;

-- Refresh queued ratings against the new partial-lift model. Crews with no
-- verified strength data remain NULL (unknown), not artificially rated zero.
update public.crew_battle_matchmaking_queue q
set battle_rating = (
  select avg(s.relative_rating)
  from public.crew_battle_roster_snapshot(q.crew_id) s
);

create or replace function public.repunit_store_battle_roster(
  _battle uuid,
  _crew uuid,
  _user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(cardinality(_user_ids), 0) < 1 or cardinality(_user_ids) > 10 then
    raise exception 'A Battle roster must contain between 1 and 10 Crew members';
  end if;

  if (select count(distinct x) from unnest(_user_ids) as x) <> cardinality(_user_ids) then
    raise exception 'Duplicate roster members are not allowed';
  end if;

  insert into public.crew_battle_roster (
    battle_id, crew_id, user_id, pre_battle_rating
  )
  select _battle, _crew, s.user_id, s.relative_rating
  from public.crew_battle_roster_snapshot(_crew) s
  where s.user_id = any(_user_ids);

  if (
    select count(*)
    from public.crew_battle_roster
    where battle_id = _battle and crew_id = _crew
  ) <> cardinality(_user_ids) then
    raise exception 'Every Battle member must belong to this Crew';
  end if;
end;
$$;

create or replace function public.challenge_crew_competitive(_challenger uuid, _opponent uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  battle_id uuid;
  challenger_roster uuid[];
  opponent_roster uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in to challenge a Crew'; end if;
  if _challenger = _opponent then raise exception 'Choose a different Crew'; end if;

  perform pg_advisory_xact_lock(hashtext('repunit-crew-battle-matchmaking'));

  update public.crew_battles
  set status = 'cancelled'
  where status = 'pending' and accept_by <= now();

  if not exists (select 1 from public.crews where id = _opponent) then
    raise exception 'Opponent Crew not found';
  end if;

  if exists (
    select 1 from public.crew_battle_matchmaking_queue
    where crew_id in (_challenger, _opponent)
  ) then
    raise exception 'A Crew is already searching for a Battle';
  end if;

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

  select array_agg(user_id order by relative_rating desc nulls last, user_id)
    into challenger_roster
  from public.crew_battle_roster_snapshot(_challenger);

  select array_agg(user_id order by relative_rating desc nulls last, user_id)
    into opponent_roster
  from public.crew_battle_roster_snapshot(_opponent);

  if coalesce(cardinality(challenger_roster), 0) = 0
    or coalesce(cardinality(opponent_roster), 0) = 0 then
    raise exception 'Both Crews must have at least one member';
  end if;

  insert into public.crew_battles (
    challenger_crew_id, opponent_crew_id, category, starts_at, ends_at,
    status, created_by, is_weekly, challenger_accepted_at, matchmaking, competitive_scoring
  ) values (
    _challenger, _opponent, 'volume', now(), now() + interval '7 days',
    'pending', auth.uid(), false, now(), false, true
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
language plpgsql
security definer
set search_path = public
as $$
declare
  own_roster uuid[];
  own_rating numeric;
  own_size integer;
  rival public.crew_battle_matchmaking_queue%rowtype;
  rival_roster uuid[];
  battle_id uuid;
  left_crew uuid;
  right_crew uuid;
  left_roster uuid[];
  right_roster uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in to find a Battle'; end if;

  if not exists (
    select 1 from public.crew_members
    where crew_id = _crew and user_id = auth.uid() and role = 'admin'
  ) then raise exception 'Only Crew admins can start matchmaking'; end if;

  perform pg_advisory_xact_lock(hashtext('repunit-crew-battle-matchmaking'));

  update public.crew_battles
  set status = 'cancelled'
  where status = 'pending' and accept_by < now();

  if exists (
    select 1 from public.crew_battle_matchmaking_queue
    where queued_by = auth.uid() and crew_id <> _crew
  ) then
    raise exception 'Your account already has an active Crew search';
  end if;

  if exists (
    select 1 from public.crew_battles
    where status in ('pending','active','scheduled')
      and (_crew in (challenger_crew_id, opponent_crew_id))
  ) then
    raise exception 'Your Crew already has a pending or active Battle';
  end if;

  select array_agg(user_id order by relative_rating desc nulls last, user_id),
         avg(relative_rating)
    into own_roster, own_rating
  from public.crew_battle_roster_snapshot(_crew);

  select count(*)::integer into own_size
  from public.crew_members
  where crew_id = _crew;

  if coalesce(cardinality(own_roster), 0) = 0 or own_size = 0 then
    raise exception 'Your Crew must have at least one member';
  end if;

  -- There is deliberately no maximum size/strength difference threshold:
  -- candidates are ranked by a combined size + strength distance, so the
  -- search widens automatically to the best available opponent.
  select q.*
    into rival
  from public.crew_battle_matchmaking_queue q
  cross join lateral (
    select
      (select count(*)::integer from public.crew_members cm where cm.crew_id = q.crew_id) as crew_size,
      public.crew_battle_team_rating(q.crew_id) as battle_rating
  ) rival_metrics
  where q.crew_id <> _crew
    and rival_metrics.crew_size > 0
    and not exists (
      select 1 from public.crew_battles b
      where b.status in ('pending','active','scheduled')
        and q.crew_id in (b.challenger_crew_id, b.opponent_crew_id)
    )
  order by
    (
      0.5 * abs(rival_metrics.crew_size - own_size)::numeric
        / greatest(rival_metrics.crew_size, own_size, 1)
      +
      case
        when rival_metrics.battle_rating is null or own_rating is null then 0.25
        else 0.5 * abs(rival_metrics.battle_rating - own_rating)
          / greatest(abs(rival_metrics.battle_rating), abs(own_rating), 1)
      end
    ) asc,
    q.queued_at asc
  limit 1
  for update skip locked;

  if not found then
    insert into public.crew_battle_matchmaking_queue (
      crew_id, queued_by, battle_rating, roster_user_ids
    ) values (
      _crew, auth.uid(), own_rating, own_roster
    )
    on conflict (crew_id) do update
      set queued_by = excluded.queued_by,
          battle_rating = excluded.battle_rating,
          roster_user_ids = excluded.roster_user_ids,
          queued_at = now();

    return jsonb_build_object(
      'status', 'searching',
      'rating', own_rating,
      'roster_size', cardinality(own_roster),
      'crew_size', own_size
    );
  end if;

  left_crew := rival.crew_id;
  right_crew := _crew;

  select array_agg(user_id order by relative_rating desc nulls last, user_id)
    into rival_roster
  from public.crew_battle_roster_snapshot(left_crew);

  left_roster := rival_roster;
  right_roster := own_roster;

  if coalesce(cardinality(left_roster), 0) = 0 then
    delete from public.crew_battle_matchmaking_queue where crew_id = left_crew;
    return jsonb_build_object('status', 'searching', 'rating', own_rating, 'roster_size', cardinality(own_roster));
  end if;

  if exists (
    select 1 from public.crew_battles
    where status in ('pending','active','scheduled')
      and (left_crew in (challenger_crew_id, opponent_crew_id)
        or right_crew in (challenger_crew_id, opponent_crew_id))
  ) then
    delete from public.crew_battle_matchmaking_queue where crew_id = left_crew;
    return jsonb_build_object('status', 'searching', 'rating', own_rating, 'roster_size', cardinality(own_roster));
  end if;

  insert into public.crew_battles (
    challenger_crew_id, opponent_crew_id, category, starts_at, ends_at,
    status, created_by, is_weekly, opponent_accepted_at, matchmaking, competitive_scoring
  ) values (
    left_crew, right_crew, 'volume', now(), now() + interval '7 days',
    'pending', auth.uid(), false, now(), true, true
  ) returning id into battle_id;

  perform public.repunit_store_battle_roster(battle_id, left_crew, left_roster);
  perform public.repunit_store_battle_roster(battle_id, right_crew, right_roster);

  delete from public.crew_battle_matchmaking_queue
  where crew_id in (left_crew, right_crew);

  insert into public.notifications (user_id, actor_id, kind, title, body, href)
  select cm.user_id, auth.uid(), 'battle', 'Match found',
    'A Crew is ready to Battle. Open BATTLES to confirm.',
    '/battles/' || battle_id::text
  from public.crew_members cm where cm.crew_id = left_crew;

  return jsonb_build_object(
    'status', 'matched',
    'battle_id', battle_id,
    'opponent_crew_id', left_crew
  );
end;
$$;

create or replace function public.crew_battle_competitive_score(_battle uuid)
returns jsonb
language plpgsql
stable
security definer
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
  ) then
    raise exception 'Join one of the Crews to view this Battle';
  end if;

  -- Historical Battles keep their exact original bodyweight-normalized scorer.
  if not b.competitive_scoring then
    return public.crew_battle_competitive_score_v1(_battle);
  end if;

  if not exists (
    select 1 from public.crew_battle_roster where battle_id = _battle
  ) then
    raise exception 'Competitive Battle roster is missing';
  end if;

  with member_scores as (
    select
      r.crew_id,
      r.user_id,
      (
        coalesce(max(l.weight_kg) filter (where l.exercise::text = 'bench'), 0)
        + coalesce(max(l.weight_kg) filter (where l.exercise::text = 'squat'), 0)
        + coalesce(max(l.weight_kg) filter (where l.exercise::text = 'deadlift'), 0)
      )::numeric as score
    from public.crew_battle_roster r
    left join public.lifts l
      on l.user_id = r.user_id
      and l.status = 'VERIFIED'
      and l.lifted_on >= b.starts_at::date
      and l.lifted_on < b.ends_at::date
      and l.exercise::text in ('bench', 'squat', 'deadlift')
    where r.battle_id = _battle
    group by r.crew_id, r.user_id
  ), named_scores as (
    select
      ms.crew_id,
      ms.user_id,
      p.username,
      p.display_name,
      ms.score
    from member_scores ms
    join public.profiles p on p.id = ms.user_id
  )
  select
    coalesce(sum(ns.score) filter (where ns.crew_id = b.challenger_crew_id), 0),
    coalesce(jsonb_agg(
      jsonb_build_object(
        'user_id', ns.user_id,
        'username', ns.username,
        'display_name', ns.display_name,
        'weight', ns.score
      ) order by ns.score desc, ns.user_id
    ) filter (where ns.crew_id = b.challenger_crew_id and ns.score > 0), '[]'::jsonb),
    coalesce(sum(ns.score) filter (where ns.crew_id = b.opponent_crew_id), 0),
    coalesce(jsonb_agg(
      jsonb_build_object(
        'user_id', ns.user_id,
        'username', ns.username,
        'display_name', ns.display_name,
        'weight', ns.score
      ) order by ns.score desc, ns.user_id
    ) filter (where ns.crew_id = b.opponent_crew_id and ns.score > 0), '[]'::jsonb)
  into left_total, left_contributors, right_total, right_contributors
  from named_scores ns;

  return jsonb_build_object(
    'left', jsonb_build_object('total', left_total, 'contributors', left_contributors),
    'right', jsonb_build_object('total', right_total, 'contributors', right_contributors)
  );
end;
$$;

-- Internal helpers are callable only through the guarded SECURITY DEFINER RPCs.
revoke all on function public.crew_battle_roster_snapshot(uuid)
  from public, anon, authenticated;
revoke all on function public.crew_battle_team_rating(uuid)
  from public, anon, authenticated;
revoke all on function public.repunit_store_battle_roster(uuid, uuid, uuid[])
  from public, anon, authenticated;
revoke all on function public.crew_battle_competitive_score_v1(uuid)
  from public, anon, authenticated;
revoke all on function public.crew_battle_competitive_score(uuid)
  from public, anon;
grant execute on function public.challenge_crew_competitive(uuid, uuid)
  to authenticated;
grant execute on function public.join_crew_battle_matchmaking(uuid)
  to authenticated;
grant execute on function public.crew_battle_competitive_score(uuid)
  to authenticated;

notify pgrst, 'reload schema';
commit;
