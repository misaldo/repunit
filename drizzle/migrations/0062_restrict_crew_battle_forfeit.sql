-- REPUNIT 0062: keep Crew Battle forfeit RPC restricted to signed-in users.
begin;
revoke all on function public.forfeit_crew_battle(uuid) from public, anon;
grant execute on function public.forfeit_crew_battle(uuid) to authenticated;
commit;
notify pgrst, 'reload schema';
