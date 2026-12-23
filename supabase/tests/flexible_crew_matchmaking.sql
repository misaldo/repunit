begin;

select plan(15);

select ok(
  exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crew_battle_roster'
      and column_name='bodyweight_kg' and is_nullable='YES'
  ),
  'legacy bodyweight snapshots remain stored while new rosters may omit bodyweight'
);

select ok(
  exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crew_battle_roster'
      and column_name='pre_battle_rating' and is_nullable='YES'
  ),
  'members without verified lifts can have unknown pre-battle strength'
);

select ok(
  exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crew_battle_matchmaking_queue'
      and column_name='battle_rating' and is_nullable='YES'
  ),
  'queued Crews without verified strength can retain an unknown rating'
);

select ok(
  exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crew_battles'
      and column_name='competitive_scoring'
      and column_default like '%false%'
  ),
  'historical Battles default to their legacy scoring mode'
);

select ok(
  to_regprocedure('public.crew_battle_competitive_score_v1(uuid)') is not null,
  'the original scorer remains available for historical Battles'
);

select ok(
  not has_function_privilege('authenticated','public.crew_battle_roster_snapshot(uuid)','EXECUTE'),
  'authenticated users cannot directly execute the internal roster helper'
);

select ok(
  not has_function_privilege('authenticated','public.crew_battle_team_rating(uuid)','EXECUTE'),
  'authenticated users cannot directly execute the internal rating helper'
);

select ok(
  has_function_privilege('authenticated','public.join_crew_battle_matchmaking(uuid)','EXECUTE'),
  'signed-in users can enter matchmaking through the guarded RPC'
);

select ok(
  position('bodyweight_kg' in pg_get_functiondef('public.crew_battle_competitive_score(uuid)'::regprocedure)) = 0,
  'new competitive scoring does not use bodyweight'
);

select ok(
  position('crew_battle_competitive_score_v1' in pg_get_functiondef('public.crew_battle_competitive_score(uuid)'::regprocedure)) > 0,
  'new scorer delegates historical Battles to the original scorer'
);

select ok(
  position('left join public.lifts' in lower(pg_get_functiondef('public.crew_battle_roster_snapshot(uuid)'::regprocedure))) > 0
  and position('count(l.weight_kg) = 0 then null' in lower(pg_get_functiondef('public.crew_battle_roster_snapshot(uuid)'::regprocedure))) > 0,
  'roster snapshot includes members without PRs and marks their strength unknown'
);

select ok(
  position('cardinality(q.roster_user_ids) = own_size' in pg_get_functiondef('public.join_crew_battle_matchmaking(uuid)'::regprocedure)) = 0,
  'matchmaking does not require equal Crew sizes'
);

select ok(
  position('cardinality(challenger_roster) <> cardinality(opponent_roster)' in pg_get_functiondef('public.challenge_crew_competitive(uuid,uuid)'::regprocedure)) = 0,
  'direct challenges allow unequal Crew sizes'
);

select ok(
  position('then 0.25' in lower(pg_get_functiondef('public.join_crew_battle_matchmaking(uuid)'::regprocedure))) > 0,
  'unknown strength is treated neutrally during matchmaking'
);

select ok(
  position('crew_battle_team_rating(q.crew_id)' in pg_get_functiondef('public.join_crew_battle_matchmaking(uuid)'::regprocedure)) > 0
  and position('rival_metrics.crew_size' in pg_get_functiondef('public.join_crew_battle_matchmaking(uuid)'::regprocedure)) > 0,
  'matchmaking ranks queued Crews using their current size and current strength'
);

select * from finish();
rollback;
