# Phase 2 · Organizational calendars

Verified locally on 15 December 2026 using fictional data. No Google accounts, external calendars, cloud deployments or billing changes were involved.

## Try it locally

Use the [setup and account guide](../README.md). Run `pnpm setup:local`, then `pnpm dev` in one terminal and `pnpm jobs:serve` in another. The application is available at [localhost:3100](http://localhost:3100). The interactive connection and manual sync paths run inside Next.js. The scheduled path uses the local Supabase Edge runtime.

1. Sign in as ממ״ש. Open עוד → ממ״ש → יומנים. Choose חיבור יומן הדגמה, select a fictional calendar and press אישור וסנכרון.
2. Return to בית. Switch between יומי and שבועי. Tomorrow includes an all-day team event.
3. Sign out through עוד and enter as סמ״פ. Open the company area and connect a second calendar. The cadet account now sees both sources.
4. Use מנהל מערכת → יומנים to filter the 26 slots, inspect ownership, retry, replace or disconnect. Disconnecting removes that source's cached events. It does not delete provider events.

| Selection                                             | Team connection                                   | Daily schedule                   | Admin filter                         |
| ----------------------------------------------------- | ------------------------------------------------- | -------------------------------- | ------------------------------------ |
| ![Calendar selection](screens/calendar-selection.png) | ![Connected team](screens/calendar-connected.png) | ![Day](screens/calendar-day.png) | ![Admin](screens/calendar-admin.png) |

## Implementation and operations

Three new SQL migrations add scoped calendar slots, temporary authorizations, encrypted credentials, event identity, status, scheduling and the dashboard summary. New companies and teams receive slots automatically. The generated SDK types, Hebrew UI, API routes, tests and environment example were updated. No new package dependency was required.

- The user signs in separately from calendar authorization. Managers control their current team, deputies their current company and administrators all scopes. The server and database independently validate current grants. Ordinary cadets see schedule data and freshness only. A revoked owner requires a new authorization before later synchronizations can publish.
- Calendar OAuth uses PKCE, an actor-bound single-use state and separate read-only calendar-list and events scopes. Ten-minute pending selections and per-connection OAuth credentials are encrypted in PostgreSQL using a Supabase Vault key. The browser receives labels and selection indexes. Protect the Vault key during backup and recovery. Disconnect discards local credentials. Provider-side grants can be revoked separately in Google.
- The shared provider imports paginated Google instances, including exceptions, cancellations and all-day dates. The initial window spans the previous 180 days and next 365 days. Incremental requests use sync tokens. HTTP 410 triggers a full reload. A weekly full refresh advances the window. Requests are bounded to 50 pages per sync. The local provider supplies a shorter demonstration window and never contacts Google.
- Only complete snapshots are published. A three-minute lease prevents overlapping writers and rejects stale results. A failed replacement preserves the previous source. Event updates use source and remote ID. Cross-calendar display combines matching invitation identities and occurrence times. Similar titles alone never merge events. Both sources retain their own stored copies so disconnecting one preserves the other.
- Supabase Cron invokes the Edge Function every five minutes. Four workers claim due sources, with a time budget and exponential retry delays plus jitter. HTTP 401 triggers one token refresh. Invalid grants require reconnection. Last good data remains available on errors. The dashboard indicates stale data after 15 minutes or a failed sync. Inspect the admin area, audit rows, cron.job_run_details and net._http_response for operational health.

## Checks performed

| Suite                                        | Executed | Passed | Failed |
| -------------------------------------------- | -------: | -----: | -----: |
| Vitest and component tests                   |       13 |     13 |      0 |
| HTTP and integration tests                   |       10 |     10 |      0 |
| Database policy and transaction checks       |       34 |     34 |      0 |
| Playwright Chromium                          |        8 |      8 |      0 |
| Local scheduler and Edge Function smoke test |        1 |      1 |      0 |
| k6 dashboard checks                          |      920 |    920 |      0 |

The first test-first runs failed before the corresponding database and provider interfaces existed. The completed suites passed. ESLint, formatting, TypeScript and the production build passed locally. Run the commands in the README sequentially. The additional `node scripts/check-calendar.mjs` smoke test requires a free local team 21 slot and both servers. It executes the registered Cron SQL, verifies an incremental refresh through the Edge Function, checks event counts and disconnects the test source.

The last k6 run used a local production build on 3101, synthetic signed sessions, Docker Desktop and no external Google traffic. Each stage performed twice as many dashboard requests as simulated clients. These short runs measure the database-backed dashboard. They do not measure provider response times or guarantee production capacity.

| Clients | Average |    p95 | Requests/s | Failures |
| ------: | ------: | -----: | ---------: | -------: |
|      10 |   33 ms |  72 ms |       18.2 |        0 |
|      50 |   49 ms | 146 ms |       83.9 |        0 |
|     100 |  112 ms | 290 ms |      143.8 |        0 |
|     300 |  138 ms | 396 ms |      351.0 |        0 |

## Outside local verification

Live Google consent, token issuance, real recurring calendar behavior and quota handling require a separately approved test tenant. The provider tests use simulated HTTP responses. Production requires a dedicated OAuth client with the exact callback `APP_URL/api/calendar/callback`, calendar API enablement, separate server-only CALENDAR_CLIENT_ID and CALENDAR_CLIENT_SECRET in Next.js and Edge Functions, CALENDAR_ENABLED=true on the app server, and trusted Vault entries for the scheduled endpoint and bearer credential. Keep development login disabled outside local testing. Verify backups, permissions, grant revocation, provider limits and physical-device behavior before rollout. No Phase 3 functionality is included.
