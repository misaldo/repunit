# REPUNIT local development and deployment

## Run REPUNIT locally

1. Install Node.js 22 LTS and Git.
2. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/misaldo/repunit.git
   cd repunit
   npm ci
   ```

3. Copy `.env.example` to `.env` and set the Supabase values:

   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_SUPABASE_PROJECT_ID`

   Do not commit `.env`. Never put a Supabase service-role key or Stripe secret in a `VITE_` variable.

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open the exact local URL printed by Vite (the configured port is normally 8080). Keep the terminal open while using the app.

5. Run quality checks and a production build:

   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Supabase database

The single canonical backend is `https://kqezgcwfqfntazucbbzt.supabase.co` (project ref `kqezgcwfqfntazucbbzt`). Browser and server clients, Supabase CLI, migrations and Edge Functions must all target this exact project.

**Do not replay the historical migrations 0000–0040 against this project automatically.** The live database already contains the application tables, but its recorded migration history is incomplete. As of 2026-11-30, the recorded history includes the three lift-worker migrations plus the audit migrations 0041, 0042 and 0043. Compare the actual schema with each historical SQL file before deciding whether it is pending. See [MIGRATIONS.md](./MIGRATIONS.md).

The following audit migrations are applied to the canonical project:

- `0041_top_database_ranking.sql`: creates the database-backed TOP ranking functions and indexes.
- `0042_security_definer_helper_privileges.sql`: prevents anonymous users from probing another user's role or Crew membership.
- `0043_avatar_storage_policies.sql`: allows authenticated users to upload and replace only avatar files inside their own user-ID folder.
- `0044_friend_requests_and_challenges_live_schema.sql`: repairs friend requests, challenge source lifts and challenge response timestamps on the live schema.
- `0045_restrict_security_definer_api.sql`: closes direct API execution of trigger functions and restricts auth-only RPCs.
- `0046_private_crew_access_hardening.sql`: enforces private Crew visibility in RLS and the legacy leaderboard.
- `0047_verified_lift_and_video_privacy.sql`: makes only verified lifts public and scopes private proof-video reads to owners, verified lifts and moderators/admins.
- `0048_single_lift_read_policy.sql`: consolidates lift SELECT access into one policy.
- `0049_push_settings_tables.sql`: creates the per-user push preferences and subscription tables used by Settings.
- `0050_restore_missing_app_rpcs.sql`: restores the Crew leaderboard and streak-maintenance RPCs.
- `0051_pause_ai_verifier_and_fix_lift_upload.sql`: disables stale AI-worker callbacks, keeps new lifts pending, and repairs owner video replacement.

### Required Storage buckets

- `lift-videos`: private bucket. Keep the existing authenticated-user upload and signed-playback policies.
- `avatars`: **create this bucket in Supabase Dashboard → Storage → New bucket**. Set the name to `avatars`, enable **Public bucket**, set a 5 MB upload limit, and allow JPEG, PNG and WebP images. The 0043 migration already installs owner-scoped INSERT, SELECT and UPDATE policies required by the app's `upsert` avatar uploads. Public read access is intentional for profile photos.

Do not create or modify Storage bucket metadata by writing directly to the `storage` tables; use the Supabase Storage Dashboard or Storage API.

## Stripe billing (optional until Stripe is configured)

The Stripe integration runs as a Supabase Edge Function; Stripe secrets never go to the browser.

1. Create a Stripe product with recurring prices:
   - Monthly: USD 4.99
   - Yearly: USD 39.99
2. Copy both Stripe Price IDs.
3. Install the Supabase CLI, log in, and link this project:

   ```bash
   supabase login
   supabase link --project-ref kqezgcwfqfntazucbbzt
   ```

4. Set the Edge Function secrets (use your real values; do not commit them):

   ```bash
   supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_PRICE_MONTHLY=price_... STRIPE_PRICE_YEARLY=price_... STRIPE_WEBHOOK_SECRET=whsec_... APP_URL=https://your-domain.example
   ```

   Use Stripe test-mode keys and test prices until the whole payment flow has been verified. Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed Edge Functions.

5. Deploy the function:

   ```bash
   supabase functions deploy stripe
   ```

6. In Stripe Dashboard, add a webhook endpoint:

   `https://kqezgcwfqfntazucbbzt.supabase.co/functions/v1/stripe`

   Subscribe to:
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`

   Copy the webhook signing secret into `STRIPE_WEBHOOK_SECRET`. Enable the Stripe Customer Portal in Stripe settings before testing subscription management.

7. Run a test checkout and verify that the webhook writes the matching row to `public.user_subscriptions`. The app grants PRO status only for `active` or `trialing` subscriptions.

## Web Push notifications

1. Generate a VAPID key pair (for example with `npx web-push generate-vapid-keys`). Keep the private key secret.
2. Add `VITE_VAPID_PUBLIC_KEY` to the web app's Vercel environment variables and rebuild.
3. Set the following Supabase Edge Function secrets:

   ```bash
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:admin@your-domain.example PUSH_WEBHOOK_SECRET=...
   ```

4. Deploy the push sender:

   ```bash
   supabase functions deploy send-push
   ```

5. In Supabase Dashboard, create a Database Webhook for `public.notifications`, event `INSERT`, method `POST`, URL:

   `https://kqezgcwfqfntazucbbzt.supabase.co/functions/v1/send-push`

   Add the header `x-repunit-webhook-secret` with the exact `PUSH_WEBHOOK_SECRET` value. The webhook body must include the inserted row in `record`. The function sends only to registered subscriptions and removes endpoints that return 404/410.

6. Open REPUNIT in a supported browser, go to Settings, and choose **Enable push**. Test with a real notification after the database webhook is enabled.

## Deploy the web app to Vercel

1. Push the repository to GitHub and import `misaldo/repunit` into Vercel.
2. Set the Vercel project environment variables for Production and Preview:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_SUPABASE_PROJECT_ID`
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` only if a server-side admin operation is explicitly enabled; never expose it to the browser.
3. Set the Nitro deployment preset to `vercel` in the Vercel build environment if the default Cloudflare preset is selected by the build config. Also add `VITE_VAPID_PUBLIC_KEY` if Web Push is enabled.
4. Use `npm ci` as the install command and `npm run build` as the build command.
5. After deployment, verify authentication redirects, video upload/playback, PWA installation, database-backed routes, and the Stripe webhook against the production domain.

## Automated checks

GitHub Actions runs lint, unit tests, and the production build on pushes and pull requests to `main`. A green CI run is required before treating a change as release-ready.
