# Phase 3 · Journal, weekly summaries, reminders and announcements

Verified locally on 15 December 2026 using fictional data. No external services, push providers, cloud deployments or billing changes were involved.

## Try it locally

Run `pnpm setup:local` and `pnpm dev`, then open [localhost:3100](http://localhost:3100).

1. Sign in as צוער and open עוד → השבוע שלי. Write in יומן אישי, add a personal event correction, then switch to סכמ״ש for the weekly summary. Drafts save automatically.
2. Open עוד → התזכורות שלי. Add a fixed-time reminder or one relative to an event, task or assignment deadline. Optional browser notifications are configured under הגדרות התראות.
3. Open עוד → לוח מודעות to read announcements addressed to your team, company or battalion. Important announcements also appear on בית.
4. Sign in as מנהל מערכת. Publish, edit or hide announcements under לוח מודעות → ניהול ופרסום. Grant or revoke publishing under מנהל מערכת → הרשאות פרסום.

| Journal                         | Weekly summary                  | Reminders                           |
| ------------------------------- | ------------------------------- | ----------------------------------- |
| ![Journal](screens/journal.png) | ![Summary](screens/summary.png) | ![Reminders](screens/reminders.png) |

| Dashboard notice                                  | Announcement board                      | Publishing and moderation                   |
| ------------------------------------------------- | --------------------------------------- | ------------------------------------------- |
| ![Dashboard](screens/announcements-dashboard.png) | ![Feed](screens/announcements-feed.png) | ![Manage](screens/announcements-manage.png) |

## Implementation

Three SQL migrations (`private_notes`, `reminders`, `announcements`) add the Phase 3 tables, RLS policies and security-definer functions. Generated SDK types, Route Handlers (`/api/week`, `/api/reminders`, `/api/notices`) and Hebrew UI were added. No new package dependency was required.

- **Private journal and weekly summaries.** Only the owner can read or write their entries. Managers and administrators have no access. Every save carries a version number, so a stale tab gets a conflict warning instead of overwriting newer text. Personal event corrections are stored privately and shown only to their owner.
- **Reminders.** Reminders are private. A reminder can fire at a fixed time or a set number of minutes before an accessible event or current team deadline. Relative reminders follow later changes to event times and deadlines. Delivery is in-app, with optional browser notifications while the app is open. Operating-system push notifications while the app is closed are not implemented.
- **Announcements.** Each announcement has a title, body, author, publication time, target audience (`team`, `company` or `battalion`) and importance flag. RLS limits readers to announcements for their current memberships. Publishing requires an explicit grant per person and audience. A management role alone doesn't allow publishing. Administrators can grant only an audience the person currently belongs to. Grants are removed automatically when a user is deactivated or changes team, or when a team moves company. Authors can edit and hide their own posts while their grant remains. Administrators can hide any post but cannot publish, edit or retarget without a grant. Every grant, revocation, publication and edit is recorded in `audit`. There are no comments or chat.

## Checks performed

| Suite                                  | Executed | Passed | Failed |
| -------------------------------------- | -------: | -----: | -----: |
| Vitest and component tests             |       14 |     14 |      0 |
| HTTP and integration tests             |       13 |     13 |      0 |
| Database policy and transaction checks |       55 |     55 |      0 |
| Playwright Chromium                    |       11 |     11 |      0 |

ESLint, formatting, TypeScript and the production build passed. Phase 3 was not separately load-tested. The new dashboard request makes one indexed, RLS-scoped query capped at three rows. Physical-device testing, including mobile browser notification behavior, remains outstanding.
