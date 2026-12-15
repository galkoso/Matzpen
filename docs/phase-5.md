# Phase 5 · Hardening and push reminders

Verified locally on 15 December 2026 using fictional data. No Google account, push service account, cloud deployment or billing change was involved. This phase builds the items from the [go-live checklist](next-steps.md) that can be done and tested locally.

## What changed

| Area                | Change                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resumable uploads   | Uploads use Google Drive's resumable protocol in 8 MB chunks. After a dropped connection, retry or a page reload asks the server how much arrived and continues from there. Sessions are kept on the device for up to six days. Locally, the protocol is emulated by `/api/media/session`, which exists only in the demo environment.                                                                                                    |
| Thumbnails and HEIC | The uploading device makes a 640 px JPEG thumbnail for every photo and video, plus a 2048 px JPEG preview for HEIC/HEIF. They are stored in a private `thumbs` bucket after server validation, and served through one-hour signed links. Gallery browsing no longer streams originals. Videos load only on play. Moderators still review the original, or the preview for HEIC.                                                          |
| Drive cleanup       | A daily, secret-protected job (`/api/jobs/drive-cleanup`) deletes app-created Drive files older than two days that no live gallery record uses. The nightly Storage cleanup also removes orphaned thumbnails.                                                                                                                                                                                                                            |
| Push reminders      | Users can turn on notifications per device under התזכורות שלי → הגדרות התראות. A Cron job checks every minute and calls the app only when a reminder is due. Each reminder is sent once, with generic lock-screen text. Revoked devices are removed. Signing out removes the device. Pushes go only to the known Google, Mozilla, Apple and Microsoft push services, which prevents the server from being pointed at internal addresses. |
| Performance fix     | Load testing found failures at 100–300 users. Details are below. Gallery, learning, notices and reminder reads now resolve the member inside PostgreSQL and load in one database call.                                                                                                                                                                                                                                                   |

| Interrupted upload                    | Push settings                      | Gallery with thumbnails         |
| ------------------------------------- | ---------------------------------- | ------------------------------- |
| ![Resume](screens/gallery-resume.png) | ![Push](screens/push-settings.png) | ![Gallery](screens/gallery.png) |

New dependency: `web-push` (MIT) for RFC 8291 encryption and VAPID signing. Delivery itself uses `fetch`. Local setup generates VAPID keys and a cron secret in the ignored `.env.local`, and the Vault values Cron needs.

## Load test

`node scripts/load.mjs --production-build --content` against a local production build, with 48 approved gallery items and real thumbnail objects. Each iteration requests the gallery page, the learning center and the important notices.

| Users | Before the fix | After the fix (2 runs) |       p95 after |
| ----: | -------------: | ---------------------: | --------------: |
|    10 |           100% |            100% · 100% |  109 ms · 51 ms |
|    50 |           100% |            100% · 100% | 251 ms · 183 ms |
|   100 |          91.3% |            100% · 100% | 401 ms · 317 ms |
|   300 |          52.2% |           100% · 99.4% | 987 ms · 952 ms |

The first run's failures came from two causes. Each API call asked the Supabase Auth server to validate the session, and that server ran out of database connections ("too many clients already"). The gallery also made three separate PostgREST calls on a 10-connection pool. After the fix, the remaining 10 of 1,800 failures in one run were pool timeouts (HTTP 503), within the 1% target. The existing dashboard and completion-write tests at 300 users still passed 600/600, with p95 of 313 ms and 412 ms.

Registration, privileged changes and file actions still verify the session with the Auth server. Read paths now trust the JWT that PostgREST verifies, which is the same trust that row-level security already relies on. A signed-out session's access token stays valid for reads until it expires (one hour by default).

## Checks performed

| Suite                                            | Executed | Passed | Failed |
| ------------------------------------------------ | -------: | -----: | -----: |
| Vitest unit and component tests                  |       24 |     24 |      0 |
| HTTP and integration tests                       |       17 |     17 |      0 |
| Database policy and transaction checks           |      109 |    109 |      0 |
| Playwright Chromium                              |       15 |     15 |      0 |
| Cron-triggered push delivery to a local receiver |        1 |      1 |      0 |
| Local maintenance Edge Function                  |        1 |      1 |      0 |

ESLint, formatting, TypeScript and the production build passed. The browser tests cut a 20 MB upload mid-way and confirm the retry starts at byte 8,388,608. The integration test sends a real encrypted Web Push to a local receiver and confirms it is sent once and that revoked devices are dropped. Headless Chromium has no push service, so the browser test stubs only `PushManager` and the notification permission.

## Limits

- Push delivery to real browsers, and the iPhone Home Screen requirement, are verified only on real devices. See [next steps](next-steps.md#4-real-device-testing).
- Google's resumable upload CORS behavior (the `Range` header on 308 responses) is verified only against the local emulation.
- Thumbnails depend on the uploading browser. HEIC uploaded from Chrome or Firefox has no preview, and the gallery shows a download tile instead.
- Reminder delivery can arrive up to about a minute late and is skipped if more than 10 minutes late, for example after an outage.
- Malware scanning is still not implemented.
