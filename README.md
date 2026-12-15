# מצפן · Matzpen

A Hebrew, mobile-first course management PWA. Phases 1–5 run locally with fictional accounts, a real local Supabase database and demonstration events. The UI uses right-to-left Hebrew and Israel time.

## Run locally

Install Node 22.22 or compatible Node 22, pnpm 10.13.1 and Docker Desktop. Start Docker, then run these commands from this directory.

```sh
pnpm install --frozen-lockfile
pnpm setup:local
pnpm dev
```

Open [localhost:3100](http://localhost:3100). Port 3000 was already occupied on the development machine. The setup command downloads Docker images on first use, applies SQL migrations, seeds fictional data, writes an ignored local environment file if missing, sets up local Vault values and generates TypeScript types. No Google account, paid infrastructure or manual environment configuration is needed. Keep the local Supabase ports on a trusted machine and network. Docker may publish local API and database ports on all interfaces.

For later sessions run `pnpm db:start` and `pnpm dev`. Run `pnpm jobs:serve` in a separate terminal for scheduled orphan-file cleanup. Stop Next.js with Ctrl+C and use `pnpm db:stop` to stop the local stack while keeping its data.

| Choose on the sign-in screen | Local identity       | Try                                                                 |
| ---------------------------- | -------------------- | ------------------------------------------------------------------- |
| צוער                         | demo1@example.test   | Browse the week, complete and undo a task, select profile positions |
| ממ״ש                         | demo2@example.test   | Open עוד → ממ״ש for team members, invitations and deadlines         |
| סמ״פ                         | demo3@example.test   | Open עוד → סמ״פ for the current company                             |
| מנהל מערכת                   | demo4@example.test   | Open עוד → מנהל מערכת for configuration, access and content         |
| הרשמה חדשה                   | demo301@example.test | Enter two names and the one-time code MATZPEN-DEMO                  |

Use עוד → התנתקות to switch identities. The registration identity becomes a returning user after redemption. The local login buttons are disabled in production builds. The schedule is generated relative to the initial seed date, from ten days before through twenty days after it.

## Calendar management

After pulling the Phase 2 changes, run `pnpm setup:local` to apply pending migrations. Keep `pnpm dev` and `pnpm jobs:serve` running in separate terminals. Sign in as ממ״ש, choose עוד → ממ״ש → יומנים and use חיבור יומן הדגמה. Select a calendar and confirm with אישור וסנכרון. Open בית to see events. Sign in as סמ״פ to add a company calendar, or מנהל מערכת to inspect all 26 slots. The dashboard offers the original sample schedule separately when neither source is connected.

See the [Phase 2 verification report](docs/phase-2.md) for screenshots, architecture, synchronization behavior and Google integration limits.

## Journal, reminders and announcements

After pulling the Phase 3 changes, run `pnpm setup:local` to apply the new migrations. Open עוד → השבוע שלי for the private journal and weekly summary, עוד → התזכורות שלי for reminders and עוד → לוח מודעות for announcements. A fresh database (`pnpm db:reset`) includes two sample announcements. The administrator holds the only seeded publishing grants. Grant publishing to other users under מנהל מערכת → הרשאות פרסום.

See the [Phase 3 verification report](docs/phase-3.md).

## Gallery and learning center

After pulling the Phase 4 changes, run `pnpm db:stop && pnpm setup:local` so the larger local upload limit and the new migrations apply. Open עוד → גלריה to upload photos and videos, follow their status and browse approved media. Administrators moderate under גלריה → ניהול מדיה. Open עוד → מרכז למידה for weekly knowledge packages and reading status. Administrators can grant the מנהל תוכן permission to any user under מנהל מערכת → חברים. Locally, media is stored in a private Supabase Storage bucket instead of Google Drive.

See the [Phase 4 verification report](docs/phase-4.md).

## Hardening and push reminders

After pulling the Phase 5 changes, run `pnpm setup:local` again. It adds a cron secret and VAPID keys to `.env.local`, so restart `pnpm dev` afterwards. Turn on device notifications under עוד → התזכורות שלי → הגדרות התראות. See the [Phase 5 report](docs/phase-5.md) for resumable uploads, thumbnails, Drive cleanup, push delivery and load results. Run the content load test with `node scripts/load.mjs --production-build --content` against `pnpm build && pnpm exec next start -H 127.0.0.1 -p 3101`.

## Next steps

All phases run locally only. Before real use, follow the [go-live checklist](docs/next-steps.md): verify Google Drive, Calendar and sign-in with a test account, prepare hosted environments, test on real phones, and run load and cost checks.

## Commands

| Command                                            | Purpose                                                                                            |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm db:migrate`                                  | Apply pending local SQL migrations                                                                 |
| `pnpm db:types`                                    | Regenerate SDK types from the local schema                                                         |
| `pnpm db:seed`                                     | Ensure initial local codes and maintenance settings exist after SQL seed                           |
| `pnpm db:reset`                                    | **Destructive.** Rebuild only the local database, restore fictional SQL seed and local invitations |
| `pnpm format:check && pnpm lint && pnpm typecheck` | Static checks                                                                                      |
| `pnpm test`                                        | Vitest and React Testing Library                                                                   |
| `pnpm test:db`                                     | pgTAP against local Supabase                                                                       |
| `pnpm test:integration`                            | API tests with the dev server running                                                              |
| `pnpm test:auth`                                   | Database and API suites                                                                            |
| `pnpm exec playwright install chromium`            | Install the browser for testing                                                                    |
| `pnpm test:e2e`                                    | Playwright with screenshots under test-results/screens                                             |
| `pnpm test:load`                                   | k6 dashboard workload using Docker Desktop                                                         |
| `pnpm test:load --writes`                          | k6 completion workload using a temporary item                                                      |
| `pnpm build`                                       | Compile a production build                                                                         |
| `pnpm start`                                       | Start production mode on port 3100 after stopping the dev server                                   |

Use a disposable, freshly seeded environment for test suites. They modify fictional records and can leave history and unused codes. Run browser, integration and load tests sequentially. Keep .env.local private. The initial Google integration is intentionally disconnected.

See [architecture and recovery](docs/architecture.md) and the [Phase 1 report](docs/phase-1.md).
