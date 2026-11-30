-- REPUNIT 0045: close public RPC access to trigger-only and authenticated-only operations.
-- Existing triggers continue to execute after EXECUTE is revoked (verified in a rollback-only smoke test).

begin;

-- These helpers enforce self-scoped checks and can run as the caller because their
-- underlying RLS policies already expose only the caller's own roles/friend requests
-- (crew_members has an authenticated read policy).
alter function public.has_role(uuid, public.app_role) security invoker;
alter function public.is_crew_member(uuid, uuid) security invoker;
alter function public.are_friends(uuid, uuid) security invoker;
alter function public.friendship_status(uuid) security invoker;

-- Trigger functions are not client RPCs. Existing triggers do not need client EXECUTE grants.
revoke all on function public.add_owner_member() from public, anon, authenticated;
revoke all on function public.award_lift_achievements() from public, anon, authenticated;
revoke all on function public.award_lift_xp() from public, anon, authenticated;
revoke all on function public.award_like_xp() from public, anon, authenticated;
revoke all on function public.award_streak_achievement() from public, anon, authenticated;
revoke all on function public.award_verified_pr_xp() from public, anon, authenticated;
revoke all on function public.create_friend_lift_callouts() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.notify_lifter_challenge() from public, anon, authenticated;
revoke all on function public.protect_lift_verification_fields() from public, anon, authenticated;
revoke all on function public.repunit_force_lift_ai_review() from public, anon, authenticated;
revoke all on function public.repunit_grant_achievement_cosmetics() from public, anon, authenticated;
revoke all on function public.repunit_notify_crew_rivalry() from public, anon, authenticated;
revoke all on function public.repunit_record_event_lift() from public, anon, authenticated;
revoke all on function public.require_lift_video_before_insert() from public, anon, authenticated;
revoke all on function public.require_pending_lift_submission() from public, anon, authenticated;
revoke all on function public.resolve_lifter_challenges() from public, anon, authenticated;

-- These operations require a signed-in user; anonymous clients must not reach them.
revoke all on function public.challenge_crew(uuid, uuid, text) from public, anon;
grant execute on function public.challenge_crew(uuid, uuid, text) to authenticated;
revoke all on function public.complete_crew_battle(uuid) from public, anon;
grant execute on function public.complete_crew_battle(uuid) to authenticated;
revoke all on function public.crew_invite_code(uuid) from public, anon;
grant execute on function public.crew_invite_code(uuid) to authenticated;
revoke all on function public.ensure_weekly_crew_battles(uuid) from public, anon;
grant execute on function public.ensure_weekly_crew_battles(uuid) to authenticated;
revoke all on function public.join_crew(text) from public, anon;
grant execute on function public.join_crew(text) to authenticated;
revoke all on function public.join_public_crew(uuid) from public, anon;
grant execute on function public.join_public_crew(uuid) to authenticated;
revoke all on function public.remove_crew_member(uuid, uuid) from public, anon;
grant execute on function public.remove_crew_member(uuid, uuid) to authenticated;
revoke all on function public.respond_crew_battle(uuid, boolean) from public, anon;
grant execute on function public.respond_crew_battle(uuid, boolean) to authenticated;
revoke all on function public.rotate_crew_invite(uuid) from public, anon;
grant execute on function public.rotate_crew_invite(uuid) to authenticated;
revoke all on function public.set_crew_visibility(uuid, boolean) from public, anon;
grant execute on function public.set_crew_visibility(uuid, boolean) to authenticated;
revoke all on function public.update_crew_capacity(uuid, integer) from public, anon;
grant execute on function public.update_crew_capacity(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
