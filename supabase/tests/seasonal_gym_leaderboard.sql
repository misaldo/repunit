begin;
select plan(6);

select ok(
  to_regprocedure('public.get_season_top_gyms(text,date,date,integer)') is not null,
  'seasonal gym leaderboard RPC exists'
);
select ok(
  not has_function_privilege('anon', 'public.get_season_top_gyms(text,date,date,integer)', 'EXECUTE'),
  'anonymous users cannot execute the gym leaderboard RPC'
);
select ok(
  has_function_privilege('authenticated', 'public.get_season_top_gyms(text,date,date,integer)', 'EXECUTE'),
  'authenticated users can execute the gym leaderboard RPC'
);
select ok(
  position('l.status = ''VERIFIED''' in pg_get_functiondef('public.get_season_top_gyms(text,date,date,integer)'::regprocedure)) > 0,
  'gym rankings use verified lifts only'
);
select ok(
  position('not p.top_opt_out' in pg_get_functiondef('public.get_season_top_gyms(text,date,date,integer)'::regprocedure)) > 0,
  'public gym scores respect TOP privacy opt-outs'
);
select ok(
  position('c.is_public = true' in pg_get_functiondef('public.get_season_top_gyms(text,date,date,integer)'::regprocedure)) > 0,
  'only public Crews contribute to public gym rankings'
);

select * from finish();
rollback;
