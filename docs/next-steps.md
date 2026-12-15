# After the four phases · go-live checklist

Phases 1–5 run locally with fictional data. Items marked done were built and tested locally. Everything else is still open. Work through the sections roughly in order. Each item needs explicit approval where it connects real accounts, publishes anything or could cost money.

## 1. Verify Google integrations with a test account

Use a dedicated test Google account and a separate Google Cloud project, never the real battalion account first. Follow the click-by-click [Google setup guide](google-setup.md). `pnpm google:local on` switches this laptop to real Google mode, and `pnpm google:local off` switches back.

**Google Drive (gallery)**

- [ ] Enable the Google Drive API and configure the OAuth consent screen with only the `drive.file` scope.
- [ ] Create an OAuth web client with the redirect URI `<APP_URL>/api/drive/callback`. Set `DRIVE_ENABLED=true`, `DRIVE_CLIENT_ID` and `DRIVE_CLIENT_SECRET` in a non-production environment.
- [ ] As administrator, open גלריה → ניהול מדיה → חיבור Google Drive. Confirm the account label, and that a `Matzpen` folder was created.
- [ ] From a phone browser, upload a photo, a HEIC photo, a short video and a large video (more than 500 MB). Confirm the browser upload to Google succeeds (CORS), progress is shown and Google's 308 responses expose the `Range` header.
- [ ] Interrupt a large upload (airplane mode), then press המשך העלאה. Confirm it continues from the confirmed byte rather than restarting. Also close the tab mid-upload, reopen it, select the same file and confirm it resumes.
- [ ] Upload a HEIC photo from iPhone Safari and confirm its thumbnail and JPEG preview appear in Chrome on another device.
- [ ] Leave an upload unconfirmed for two days, then run the Drive cleanup job (`POST <APP_URL>/api/jobs/drive-cleanup` with the cron secret). Confirm only the orphaned file is deleted.
- [ ] Confirm the folder layout `Matzpen / Week NN / Company / Team`, and that files aren't shared publicly.
- [ ] Approve, play (including seeking in a video), download and remove files. Confirm removal deletes the file in Drive.
- [ ] Revoke the app's access in the Google account, then confirm the admin screen shows נדרש חיבור מחדש and reconnecting works.
- [ ] Check that the storage usage shown matches the Drive account, and that uploads stop near the limit.

**Google Calendar (Phase 2)**

- [ ] Same test project: enable the Calendar API, add the read-only calendar scopes and the `<APP_URL>/api/calendar/callback` redirect. Set `CALENDAR_ENABLED=true`.
- [ ] Calendar read scopes are sensitive. Until Google verifies the app, users see an "unverified app" warning and the app is limited to 100 users granting those scopes. Only about 26 managers connect calendars. Decide between verification (needs an owned domain; materials are in [google-verification.md](google-verification.md)) and running unverified, optionally with a separate Calendar-only project.
- [ ] While the Google project is in Testing status, authorizations expire after 7 days. Publish the app before real use.
- [ ] Connect one team calendar and one company calendar. Check recurring events, cancellations, all-day events and the five-minute scheduled sync.

**Google sign-in**

- [ ] Configure the Google provider in the hosted Supabase project with the `<APP_URL>/api/google/callback` redirect. Sign in, register with an invitation code, sign out.

## 2. Prepare hosted environments (no public launch yet)

The [hosting setup guide](hosting-setup.md) lists what the owner does. `pnpm provision` (dry run by default) handles migrations, functions, secrets, Vault, Vercel variables, deployment and a smoke test.

- [x] Provisioning script, Vault job-secret function, privacy and terms pages, and the setup and verification guides are ready.

- [ ] Create separate Supabase projects for preview and production on the Free plan. Apply migrations with `supabase db push`. Don't run the seed.
- [ ] Deploy the Edge Functions (`calendar-sync`, `maintenance`). Create the Vault secrets they need (`maintenance_url`, `maintenance_token`, `app_url` and `cron_secret`), and confirm all four Cron jobs run (`cron.job_run_details`).
- [ ] Generate a separate VAPID key pair and cron secret for each environment (`npx web-push generate-vapid-keys`, `openssl rand -hex 32`). Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (a `mailto:` or `https:` contact) and `CRON_SECRET` in Vercel. Changing VAPID keys later invalidates every device subscription.
- [ ] Create the Vercel project and set environment variables per environment. Make sure `DEV_LOGIN` is unset, `APP_URL` is the exact HTTPS origin, and the service key, invitation key and Google secrets are server-only.
- [ ] Check that Vercel Hobby's terms fit this use (Hobby is for non-commercial use). Otherwise plan for Pro.
- [ ] Create the first administrator with `pnpm admin:bootstrap <user-uuid>`, then enter the real course dates, companies, teams and media categories.
- [ ] Confirm GitHub Actions passes on the pull request. Keep automatic production deployments off until approved.

## 3. Security and data protection

- [ ] Run the database permission tests against the preview project.
- [ ] Do a security review of the full branch. Confirm no secrets are in the repository and the logs contain no tokens or signed links.
- [ ] Turn on daily backups. Back up Google Drive media and the `pdf` and `learning` Storage buckets separately. Do one full restore test into a disposable project.
- [ ] Decide on retention: how long media, journals and audit records are kept after the course ends.

## 4. Real-device testing

- [ ] iPhone (Safari) and Android (Chrome), small and large screens: install as a PWA, sign in, use every section in Hebrew RTL.
- [ ] Upload directly from the phone camera, including HEIC/MOV from iPhone, on mobile data.
- [ ] Browser notifications for reminders, with the app open and in the background.
- [ ] Push notifications with the app closed: Android Chrome, desktop Chrome and Firefox, and iPhone after Add to Home Screen (iOS 16.4 or later). Tap a notification and confirm it opens התזכורות שלי. Sign out and confirm the device stops receiving them.
- [ ] Check offline behavior and the offline page.

## 5. Load and cost check

- [x] Run k6 locally with 300 simulated users, including the gallery and learning center (`node scripts/load.mjs --production-build --content`). See [Phase 5](phase-5.md#load-test).
- [ ] Repeat the same load test against the preview environment. Watch for PostgREST pool and Auth-server limits, which caused the local failures fixed in Phase 5.
- [ ] Measure Vercel bandwidth and function time for video viewing. Video is the first thing likely to exceed free limits.
- [ ] Recheck current prices and quotas for Vercel, Supabase and Google Drive (a free Google account has 15 GB, shared with Gmail and Photos). Decide whether a Google One or Workspace storage plan is needed for the graduation film.

## 6. Open product decisions

These are known gaps, listed in the phase reports. Choose which to build before launch:

- [x] Resume interrupted large uploads instead of restarting them. (Phase 5)
- [x] Image thumbnails and HEIC-to-JPEG previews so the gallery loads fast and works in all browsers. Made on the uploading device. HEIC previews need a browser that decodes HEIC, in practice Safari. (Phase 5)
- [ ] Malware scanning for uploaded files.
- [x] Automatic cleanup of abandoned uploads in Google Drive. (Phase 5)
- [x] Phone push notifications for reminders when the app is closed, using standard Web Push without a third-party service. (Phase 5)
- [ ] Server-side thumbnails for files whose uploader's browser could not make one, such as HEIC uploaded from Chrome.

## 7. Launch

- [ ] Final approval from the course staff. Then connect the real battalion Drive and calendars, distribute invitation codes, and monitor errors, sync status and storage during the first week.
