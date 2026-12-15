# Matzpen Phase 1 local verification

Tested on 15 December 2026 with Node 22.22.3, pnpm 10.13.1, local Docker Supabase, Chromium and fictional identities. See the [runbook and accounts](../README.md) and [database diagram and recovery procedures](architecture.md).

## Delivered

- Hebrew mobile layout, company themes, Sunday-first schedule, current/next events, course dates and upcoming deadlines.
- Local Supabase Auth, Google adapter, invitations, registration, positions, team and company management, role approval and revocation.
- Shared task and assignment content, personal completion, independent deadlines, history, experiences, links and private PDFs.
- Administrator, team manager and deputy interfaces. Demo events are database fixtures. No live calendar, Drive, journal or reminder integration.
- Next.js and React application, six SQL migrations, local fixtures, generated SDK types, a cleanup Edge Function, PWA assets, setup scripts, CI workflow, automated tests and the pnpm lockfile. The previous planning README is now the development guide.

## Verification

| Suite                      | Executed | Passed | Failed | Notes                                                                                  |
| -------------------------- | -------: | -----: | -----: | -------------------------------------------------------------------------------------- |
| Vitest and Testing Library |        4 |      4 |      0 | Calendar boundaries, DST and form validation                                           |
| API and integration        |        8 |      8 |      0 | Scoped access, concurrent redemption, deadlines, roles, PDFs, work items and positions |
| pgTAP                      |       15 |     15 |      0 | Restricted database access and ownership                                               |
| Playwright                 |        6 |      6 |      0 | Registration, navigation, completion, management and responsive layout                 |
| Final k6 dashboard checks  |      920 |    920 |      0 | Local production build                                                                 |
| Final k6 completion checks |      920 |    920 |      0 | Local production build                                                                 |

ESLint, TypeScript, formatting, production compilation and local setup were run. The production build hid local login and rendered the Hebrew offline page after Chromium went offline. The scheduled SQL command was executed manually and returned HTTP 200 with zero orphans. Automatic daily execution and deletion of a stale file were not observed. The GitHub workflow was authored locally. Hosted CI and the deployment pipeline have not run.

## Load measurements

For the production-mode benchmark run `pnpm build`, then `pnpm exec next start -H 127.0.0.1 -p 3101`. In another terminal run `pnpm test:load --production-build` and then `pnpm test:load --production-build --writes`. Use Docker Desktop with host.docker.internal available. The scripts generate short-lived local-only signed sessions for seeded identities. Each stage uses twice as many total iterations as virtual users, with a 500 ms pause per iteration. The write test creates a temporary task and removes it afterwards. This measures authenticated dashboard and completion endpoints, excluding Google sign-in.

| Clients | Dashboard mean / p95 | Reads/s | Completion mean / p95 | Writes/s | Final error rate |
| ------: | -------------------: | ------: | --------------------: | -------: | ---------------: |
|      10 |         138 / 219 ms |    15.1 |           96 / 189 ms |     16.0 |               0% |
|      50 |          91 / 156 ms |    79.9 |          141 / 198 ms |     74.1 |               0% |
|     100 |     1,000 / 2,140 ms |    57.8 |          634 / 810 ms |     80.9 |               0% |
|     300 |     1,540 / 4,660 ms |    72.8 |        915 / 2,800 ms |    160.7 |               0% |

The original multi-query dashboard failed 23 of 200 checks at 100 clients and 160 of 600 at 300. The initial 300-client write burst failed 370 of 600. Single PostgREST RPCs removed these failures. An earlier production-mode dashboard run achieved 255 ms p95 at 300 clients. The repeat on a busy shared development machine missed both the one-second dashboard and 1.5-second mutation targets. PostgreSQL statement statistics showed roughly 5.4 ms mean dashboard query time and 0.8 ms for completion in the observed sample. Docker reported about 138 MiB database memory and 19% CPU in one sample, not a peak measurement. Retest sustained traffic and resource saturation on dedicated staging before any real rollout. The local results cannot establish free-tier capacity.

## Visual verification

Chromium emulation covered widths 320, 360, 390, 430, 768 and 1440. The dashboard was checked for RTL, horizontal overflow and automated accessibility violations. These tests do not replace physical iOS and Android testing or a full manual accessibility review.

| Dashboard                           | Tasks                       | Assignments                             | Experiences                             |
| ----------------------------------- | --------------------------- | --------------------------------------- | --------------------------------------- |
| ![Dashboard](screens/dashboard.png) | ![Tasks](screens/tasks.png) | ![Assignments](screens/assignments.png) | ![Experiences](screens/experiences.png) |

| Registration                              | Team manager                    | Deputy                        | Administrator                       |
| ----------------------------------------- | ------------------------------- | ----------------------------- | ----------------------------------- |
| ![Registration](screens/registration.png) | ![Manager](screens/manager.png) | ![Deputy](screens/deputy.png) | ![Administrator](screens/admin.png) |

## Remaining checks

Google identity was deliberately disconnected. Real OAuth, browser installation on physical devices, disaster recovery, security review and provider eligibility remain unverified. The dashboard and management queries are intended for the initial course size. The default Supabase row cap requires server pagination before histories or other lists exceed 1,000 records. PDF format checks are limited to MIME, size and file markers. No malware scanner is configured. Local seed credentials are for isolated development only. No public deployment or billing changes occurred.
