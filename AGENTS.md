<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep shared browser-safe auth destination sanitization in a dedicated utility so password and OAuth flows apply the same same-origin rule.
- Use compensating storage cleanup when lift creation fails after video upload so abandoned evidence does not accumulate.

# REPUNIT agent operating rules

## Product direction
- REPUNIT is a social strength-training app: people compete in Crews, log PRs, participate in weekly Crew Battles, and compare verified strength on TOP.
- Keep all user-facing product UI in English.
- Preserve the existing REPUNIT visual identity: red and black, restrained gold for rank and wins, minimal and deliberate UI.
- Do not introduce generic AI styling, purple/blue gradients, emoji icons, or broad redesigns without a specific task.
- Preserve existing working product behavior. Prefer the smallest complete change.

## Repository safety
- Never edit, delete, rename, reorder, or regenerate existing database migration files.
- Never read, print, commit, or modify `.env` or secrets. Never expose service-role keys, OAuth secrets, VAPID private keys, access tokens, or user data in logs or pull requests.
- The canonical Supabase project is `kqezgcwfqfntazucbbzt`. Do not point the app or tooling at another project.
- Do not change authentication providers, database policies, billing, production configuration, or deployment settings unless the task explicitly asks for it.
- Do not force-push, rewrite published history, or commit directly to `main`.
- Do not merge pull requests or deploy to production autonomously.

## Development workflow
1. Inspect relevant routes, components, hooks, types, tests, and existing backend contracts before editing.
2. Write a short implementation plan and identify risks before making changes.
3. Work on a dedicated feature branch. Keep each change focused.
4. Reuse existing patterns and dependencies. Do not add a dependency for a trivial task.
5. Add or update tests for behavior changes.
6. Run the available checks before requesting review: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.
7. Report exactly which checks ran and their actual results. Never claim a check passed if it was not run.
8. Open a pull request with a concise summary, screenshots for UI changes when possible, test results, and any manual setup required. Leave the PR unmerged for owner review.
9. If credentials, external account access, or a product decision are required, stop at that boundary and clearly ask the owner. Never guess or fabricate access.

## Marketing and social content
- Treat marketing as a separate workstream from application code.
- You may research and draft campaign ideas, scripts, captions, creative briefs, and a publishing calendar.
- Do not log into, connect, or publish to a social account without the owner's explicit authorization through the platform's official connection flow.
- Do not make misleading fitness, health, performance, or product claims. Never fabricate testimonials, users, results, or analytics.
- Keep public-facing REPUNIT copy in English unless the owner requests another language.
