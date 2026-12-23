begin;
select plan(12);

select ok(
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'crew_battle_roster'
      and column_name = 'bodyweight_kg'
  ),
  'legacy bodyweight snapshot column is preserved'
);

select ok(
  (
    select is_nullable = 'YES'
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'crew_battle_roster'
      and column_name = 'bodyweight_kg'
  ),
  'new roster entries do not require bodyweight'
);

select ok(
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'crew_battles'
      and column_name = 'competitive_scoring'
  ),
  'new scoring mode is stored per Battle'
);

select ok(
  (
    select column_default like '%false%'
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'crew_battles'
      and column_name = 'competitive_scoring'
  ),
  'historical Battles default to their legacy scoring mode'
);

select ok(
  to_regprocedure('public.crew_battle_competitive_score_v1(uuid)') is not null,
  'legacy competitive scorer is retained'
);

select ok(
  not has_function_privilege('authenticated', 'public.crew_battle_roster_snapshot(uuid)', 'EXECUTE'),
  'authenticated users cannot directly execute the internal roster helper'
);

select ok(
  not has_function_privilege('authenticated', 'public.crew_battle_team_rating(uuid)', 'EXECUTE'),
  'authenticated users cannot directly execute the internal rating helper'
);

select ok(
  has_function_privilege('authenticated', 'public.join_crew_battle_matchmaking(uuid)', 'EXECUTE'),
  'authenticated users can enter matchmaking through the guarded RPC'
);

select ok(
  position('bodyweight_kg' in pg_get_functiondef('public.crew_battle_competitive_score(uuid)'::regprocedure)) = 0,
  'new competitive scorer does not use bodyweight'
);

select ok(
  position('crew_battle_competitive_score_v1' in pg_get_functiondef('public.crew_battle_competitive_score(uuid)'::regprocedure)) > 0,
  'new scorer delegates historical Battles to the legacy scorer'
);

select ok(
  position('left join public.lifts' in lower(pg_get_functiondef('public.crew_battle_roster_snapshot(uuid)'::regprocedure))) > 0,
  'roster snapshot includes Crew members without verified lifts'
);

select ok(
  position('cardinality(q.roster_user_ids) = own_size' in pg_get_functiondef('public.join_crew_battle_matchmaking(uuid)'::regprocedure)) = 0,
  'matchmaking does not require equal roster sizes'
);

select * from finish();
rollback;
