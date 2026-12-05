# Production operations

## Current release state

The app has passed local production build, lint, unit, and database ownership checks. It is not connected to a production host or hosted Supabase project. Before going live, choose those projects, set their secrets, and run the staging checks below.

## Environments and deployment

Keep local, staging, and production separate. Do not use the local Supabase project as production. This app needs a Node.js Next.js deployment because authentication uses `proxy.ts` and server actions; do not use static export. The installed Next.js version supports Node.js 20.9 and newer.

Configure these values in the app host’s production environment before building:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | The canonical HTTPS origin, with no path, for example `https://app.example.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | The HTTPS URL of the production Supabase project |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | That project’s publishable key |

The publishable key is intended for browser use; Row Level Security is the data boundary. Never add a Supabase secret or service-role key to app environment variables or client code. These `NEXT_PUBLIC_` values are included in the app build, so changing them requires a new deployment.

Release checks:

```powershell
npm ci
npm run check
npx supabase start
npx supabase db reset
npm run test:db
npm audit --omit=dev
```

Deploy to a staging app and Supabase project first. Set the Supabase Auth Site URL to the canonical production origin and add the exact production callback `https://app.example.com/auth/confirm`. Add local and staging callbacks only to the non-production project. Avoid broad production redirect wildcards. The app builds its confirmation URL from `NEXT_PUBLIC_SITE_URL`.

For production, enable email confirmations and configure a verified custom SMTP sender. Configure an appropriate Auth email rate limit and CAPTCHA before opening public sign-ups. Enable MFA for Supabase organization and project administrators. Follow Supabase’s [production checklist](https://supabase.com/docs/guides/deployment/going-into-prod), [security checklist](https://supabase.com/docs/guides/security/production-checklist), and [Auth redirect URL guide](https://supabase.com/docs/guides/auth/redirect-urls).

Apply database changes only from committed migration files. Test every change with `supabase db reset` locally and the database suite. Then apply the reviewed migrations to staging and smoke-test sign-up, confirmation, sign-in, library privacy, review, and restore flows with two separate accounts. Deploy the app only after staging passes. For production, use the Supabase GitHub integration or a protected CI deployment. If applying with the CLI, inspect the remote migration list and target carefully before `supabase db push --remote`; never run `db reset` against a remote project. See Supabase’s [migration deployment guide](https://supabase.com/docs/guides/deployment/database-migrations).

## Multi-user and security verification

`npm run test:db` runs pgTAP checks with two simulated authenticated users. The suite verifies owner isolation for profiles, subjects, topics, links, flashcards, analytics, and review operations. It does not replace a staging smoke test through Supabase Auth and the deployed app.

Before launch, confirm in Supabase that every exposed table has RLS enabled, the Data API only exposes intended schemas, SSL enforcement is enabled, and database network restrictions fit the deployment and admin workflow. Run Security, Health, and Performance Advisors after migrations and resolve unexpected findings. Review administrator access and remove unused credentials. See Supabase’s [advisors guide](https://supabase.com/docs/guides/observability/advisors).

## Backups and recovery

Choose a Supabase plan and recovery target that cover both Backroom’s public data and Supabase Auth users. Confirm the backup schedule and retention in the project dashboard. Consider PITR if the acceptable data-loss window is shorter than the plan’s daily backups. Test a restore into a separate project before launch and after material schema changes; check sign-in, profiles, cards, and review history before directing traffic to a restored project.

Do not treat `supabase db dump` alone as a complete Backroom account backup: its logical dump excludes Supabase-managed schemas such as `auth`, so it does not preserve the Auth user records required to sign in. Use it only as a supplemental public-schema export unless the restore plan separately and safely covers Auth. Supabase-managed backups and CLI dumps have different coverage; see the current [backup guide](https://supabase.com/docs/guides/platform/backups) and [CLI backup/restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

For an in-place restore, schedule downtime and capture the current state first. Restoring to an earlier point replaces newer database changes. If you need to preserve the current state while investigating, restore into a separate project and validate it there before any cutover.

## Monitoring and maintenance

- Check the app host’s deployment status, runtime errors, and request logs after each release. Keep a rollback deployment available.
- Review Supabase Auth, API Gateway, and Postgres logs when sign-in, data access, or review actions fail. Check Health, Security, and Performance Advisors after schema changes and on a regular schedule. Log retention depends on the selected plan; export logs if longer retention is required. See [Supabase Logs](https://supabase.com/docs/guides/observability/logs) and [observability](https://supabase.com/docs/guides/observability).
- Run `npm audit --omit=dev` before releases and update dependencies in a reviewed change. Rerun `npm run check` and `npm run test:db` after changes.
- Keep migrations forward-only and compatible with the currently deployed app during rollout. Correct a bad migration with a new migration; do not edit an already-applied migration or reset production.
- Store app credentials in the host’s secret manager and database passwords or management tokens in an approved password manager. Rotate them if exposed, then redeploy any affected app environment.

During an incident, pause further releases, use host logs and Supabase logs to identify whether the issue is the app, Auth, API, or database, and roll back the app deployment if the failure is app-only. For data corruption, stop writes and follow the tested restore procedure. Apply a database restore only after the recovery point, data loss, and downtime are understood.
