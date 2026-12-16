# REPUNIT database migrations

## One canonical backend

All app environments and database operations must use this single Supabase project:

- Project ref: `kqezgcwfqfntazucbbzt`
- Project URL: `https://kqezgcwfqfntazucbbzt.supabase.co`
- Supabase CLI link: `supabase link --project-ref kqezgcwfqfntazucbbzt`

Do not use the Lovable Cloud gateway as `SUPABASE_URL` or `VITE_SUPABASE_URL`. The committed `.env.example` points both variables to the canonical project. Real `.env` files are local-only and must never be committed.

## Historical migration catalog (0000–0040)

The numbered files below describe the historical schema evolution. **They are not a safe apply queue for the current live project.** The canonical database already contains the app tables, but its recorded migration history is incomplete. Missing entries in `supabase_migrations.schema_migrations` do not prove that a migration has not already been applied manually. Compare each file against the live schema before applying it.

## Exact historical order

The original development baseline was documented as migrations `0000`–`0011`. This is historical documentation only; do not assume the live project is at that baseline.

### Existing-project repairs: 0012–0023

1. `drizzle/migrations/0012_repair_training_splits.sql`
2. `drizzle/migrations/0013_repair_crew_battles.sql`
3. `drizzle/migrations/0014_friend_callouts.sql`
4. `drizzle/migrations/0015_notifications_center.sql`
5. `drizzle/migrations/0016_progression_reward_fixes.sql`
6. `drizzle/migrations/0017_leaderboard_audience_and_weight_classes.sql`
7. `drizzle/migrations/0018_pro_subscriptions.sql`
8. `drizzle/migrations/0019_throne_events.sql`
9. `drizzle/migrations/0020_lift_video_engagement.sql`
10. `drizzle/migrations/0021_volume_crew_battles.sql`
11. `drizzle/migrations/0022_streak_xp_bonus.sql`
12. `drizzle/migrations/0023_crew_achievement_awards.sql`

The onboarding/avatar migration was assigned a duplicate `0019` in an earlier version. Its unique filename is `0024_first_run_onboarding_and_avatars.sql`; apply it after all of 0012–0023.

### Subsequent historical migrations: 0024–0040

13. `drizzle/migrations/0024_first_run_onboarding_and_avatars.sql`
14. `drizzle/migrations/0025_admin_lift_review.sql`
15. `drizzle/migrations/0026_auto_verify_uploaded_lifts.sql`
16. `drizzle/migrations/0027_privacy_hardening.sql`
17. `drizzle/migrations/0028_optional_pr_video.sql`
18. `drizzle/migrations/0029_friend_challenge_copy.sql`
19. `drizzle/migrations/0030_crew_battle_score_rpc.sql`
20. `drizzle/migrations/0031_crew_leaderboard_rpc.sql`
21. `drizzle/migrations/0032_schedule_weekly_crew_battles.sql`
22. `drizzle/migrations/0033_friends_split_visibility.sql`
23. `drizzle/migrations/0034_competition_notifications.sql`
24. `drizzle/migrations/0035_friend_requests.sql`
25. `drizzle/migrations/0036_crew_total_include_overhead_press.sql`
26. `drizzle/migrations/0037_automatic_lift_proof_and_flags.sql`
27. `drizzle/migrations/0038_proof_transition_hardening.sql`
28. `drizzle/migrations/0039_pr_celebrations_always_fire.sql`
29. `drizzle/migrations/0040_weekly_winners_badge_trigger.sql`

The proof-transition hardening migration previously shared the `0038` number with the PR-celebration migration. The PR-celebration and Weekly Winners migrations are now numbered `0039` and `0040` so the sequence is unique. Their SQL behavior is unchanged.

## Current canonical project migration state (verified 2026-12-16)

The canonical project `kqezgcwfqfntazucbbzt` currently records these migrations:

- `20261111155657` — `repunit_lift_worker_replacement_trigger`
- `20261111155729` — `repunit_lift_worker_requeue_and_replacements`
- `20261111165548` — `allow_retrying_unverified_video_fingerprints`
- `20261130172127` — `repunit_top_database_ranking_0041`
- `20261130172635` — `repunit_security_definer_helper_privileges_0042`
- `20261130172722` — `repunit_avatar_storage_policies_0043`
- `20261130173051` — `repunit_friend_requests_and_challenges_live_schema_0044`
- `20261130173418` — `repunit_restrict_security_definer_api_0045`
- `20261130173527` — `repunit_private_crew_access_hardening_0046`
- `20261130173644` — `repunit_verified_lift_and_video_privacy_0047`
- `20261130173745` — `repunit_single_lift_read_policy_0048`
- `20261130173903` — `repunit_push_settings_tables_0049`
- `20261130174042` — `repunit_restore_missing_app_rpcs_0050`
- `20261130174207` — `repunit_pause_ai_verifier_and_fix_lift_upload_0051`
- `20261201173219` — `repunit_safe_crew_departure_0052`
- `20261201174501` — `repunit_crew_admin_management_0053`
- `20261201175928` — `repunit_crew_gym_catalog_0054`
- `20261201180119` — `repunit_osm_gym_search_cache_0055`
- `20261201181420` — `repunit_gym_city_only_0056`
- `20261206165316` — `repunit_crew_member_identity_settings_0057`
- `20261206165334` — `repunit_crew_member_identity_rls_0058`
- `20261206165359` — `repunit_crew_member_identity_column_grants_0059`
- `20261206181503` — `repunit_manual_crew_battle_invitations_0060`
- `20261206181504` — `repunit_crew_battle_forfeit_0061`
- `20261206181523` — `repunit_restrict_crew_battle_forfeit_0062`
- `20261206183311` — `repunit_crew_battle_total_volume_0063`
- `20261212225620` — `repunit_restore_self_reported_pr_logging_0064`
- `20261213191354` — `seasonal_leaderboard_rpcs_0065`
- `20261214171235` — `partial_season_total_0066`
- `20261214174151` — `season_top_country_flags_0067`
- `20261214175012` — `profile_country_selection_0068`
- `20261216124050` — `friend_shared_tasks_0069`
- `20261216185202` — `repunit_friend_contacts_and_qr_invites_0070`
- `20261216193218` — `repunit_seasonal_gym_leaderboard_0071`

The 0041–0043 files below are tracked in `drizzle/migrations/` and are already applied to the canonical project:

- `drizzle/migrations/0041_top_database_ranking.sql`
- `drizzle/migrations/0042_security_definer_helper_privileges.sql`
- `drizzle/migrations/0043_avatar_storage_policies.sql`
- `drizzle/migrations/0044_friend_requests_and_challenges_live_schema.sql`
- `drizzle/migrations/0045_restrict_security_definer_api.sql`
- `drizzle/migrations/0046_private_crew_access_hardening.sql`
- `drizzle/migrations/0047_verified_lift_and_video_privacy.sql`
- `drizzle/migrations/0048_single_lift_read_policy.sql`
- `drizzle/migrations/0049_push_settings_tables.sql`
- `drizzle/migrations/0050_restore_missing_app_rpcs.sql`
- `drizzle/migrations/0051_pause_ai_verifier_and_fix_lift_upload.sql`

### Migration 0071 — applied and verified on 2026-12-16

- `drizzle/migrations/0071_seasonal_gym_leaderboard.sql`

This additive migration creates `get_season_top_gyms`. It ranks gyms by the sum of all eligible members' best verified seasonal Bench + Squat + Deadlift total (or the selected individual lift). Contributions are deduplicated per user per gym and come only from public Crews linked to that gym. Profiles opted out of public TOP are excluded from public gym scores. Each gym also returns its strongest eligible lifter's username, avatar and score for the BEST label. The function requires authentication; execution is revoked from PUBLIC and anon and granted only to authenticated. Applied to the canonical project as version `20261216193218`. Verified the RPC returns gym rows, and checked that anon cannot execute it while authenticated can.

### Migration 0070 — applied and verified on 2026-12-16

- `drizzle/migrations/0070_friend_contacts_and_qr_invites.sql`

This additive migration creates one-time, 24-hour QR friend invites (only SHA-256 token hashes are stored) and a private contact-matching RPC. Contact matching compares only user-selected phone numbers against confirmed Supabase Auth phone numbers inside a SECURITY DEFINER function; raw contact numbers are not stored or returned; the RPC is limited to five lookups per account per day and 500 selected numbers per lookup. The live schema and required `pgcrypto` extension and `auth.users.phone` / `phone_confirmed_at` columns were checked before applying this migration. It was applied to the canonical project as version `20261216185202`. The QR create/accept flow and contact RPC were exercised inside a transaction and rolled back, so no test friendship, invite or usage row was retained.

Migration `0044` repairs the live `friend_requests` table, challenge timestamps/source-lift reference, authenticated friend RPCs and challenge triggers. It deliberately leaves SPLIT visibility unchanged and does not modify the postponed AI verifier.

Migration `0045` revokes direct client execution from trigger-only functions and limits authentication-required RPCs to signed-in users. Migration `0046` applies private-Crew row-level security and makes the legacy leaderboard RPC use caller privileges. Migration `0047` limits public lift reads to verified lifts and private video reads to owners, verified lifts, and moderators/admins. Migration `0048` consolidates lift read access into one policy. Migration `0049` restores the notification-preference and push-subscription tables used by Settings. Migration `0050` restores the Crew leaderboard and streak-maintenance RPCs used by the current app. Migration `0051` pauses the external AI worker triggers, forces new lifts to remain `PENDING`, and repairs the owner video-replacement workflow. New lifts are therefore NOT VERIFIED and cannot enter rankings until verification is re-enabled. The global TOP and invite-preview RPCs remain public by design.

The recorded history does not contain the full historical 0000–0040 sequence even though the corresponding app schema is present. Never replay that sequence wholesale.

## Applying migrations safely

The SQL files live under `drizzle/migrations/`; do not assume Supabase CLI migration commands discover them automatically.

1. Back up the target database.
2. Link the intended project: `supabase link --project-ref kqezgcwfqfntazucbbzt`.
3. Inspect `supabase_migrations.schema_migrations` and the actual schema before deciding what is pending. A manually pasted SQL Editor migration may not be registered in that table.
4. Apply each missing SQL file in the exact order above using the Supabase SQL Editor, one file at a time.
5. Wait for success before moving to the next file. If any statement fails, stop and resolve it before continuing.
6. Record the applied filename and date. Never blindly replay a migration solely because it is absent from CLI history.

To inspect recorded history:

```sql
select version, name
from supabase_migrations.schema_migrations
order by version;
```

This history is not conclusive if SQL was previously pasted manually into the SQL Editor. Compare the database objects/policies with the migration SQL before replaying anything.

## Privacy requirements

The live `profiles` table does not currently contain `profile_theme`; the public profile query has been corrected to request only columns that exist. Do not replay `0027_privacy_hardening.sql` without first reconciling its column-level grants with the live profile schema. The `lift-videos` bucket is private. The `avatars` bucket must be created as public through Supabase Storage; migration `0043_avatar_storage_policies.sql` already scopes uploads and replacements to each user's own folder.

The corresponding checks are in `supabase/tests/privacy_hardening.sql`.

## Lift proof and ranking behavior

The live `lift_status` enum currently contains `PENDING`, `AI_ANALYZING`, `AI_CHECKED`, `NEEDS_REVIEW`, `VERIFIED` and `REJECTED`. The AI verifier is intentionally postponed; do not change these statuses or replay older proof migrations during the current UI repair pass. Verified-only ranking behavior is enforced by the TOP database migration.

This is rule-based validation, not computer vision and not an AI assessment of lifting technique. A video being attached does not prove that the lift was performed correctly.

The historical proof-transition migrations remain documented above but require a separate schema and behavior audit before any replay.

## Database tests

Run these against a local Supabase test database, not production:

```bash
supabase test db
```

The repository includes:

- `supabase/tests/privacy_hardening.sql`
- `supabase/tests/automatic_lift_proof_and_flags.sql`
- `supabase/tests/home_retention_features.sql`

The local test database must first have the complete migration sequence applied. A passing local pgTAP run does not by itself prove the remote production database has been migrated.
