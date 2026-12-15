# After the four phases · go-live checklist

All four phases run locally with fictional data. Nothing below has been done yet. Work through the sections roughly in order. Each item needs explicit approval where it connects real accounts, publishes anything or could cost money.

## 1. Verify Google integrations with a test account

Use a dedicated test Google account and a separate Google Cloud project, never the real battalion account first.

**Google Drive (gallery)**

- [ ] Enable the Google Drive API and configure the OAuth consent screen with only the `drive.file` scope.
- [ ] Create an OAuth web client with the redirect URI `<APP_URL>/api/drive/callback`. Set `DRIVE_ENABLED=true`, `DRIVE_CLIENT_ID` and `DRIVE_CLIENT_SECRET` in a non-production environment.
- [ ] As administrator, open גלריה → ניהול מדיה → חיבור Google Drive. Confirm the account label, and that a `Matzpen` folder was created.
- [ ] From a phone browser, upload a photo, a HEIC photo, a short video and a large video (more than 500 MB). Confirm the browser upload to Google succeeds (CORS) and progress is shown.
- [ ] Confirm the folder layout `Matzpen / Week NN / Company / Team`, and that files aren't shared publicly.
- [ ] Approve, play (including seeking in a video), download and remove files. Confirm removal deletes the file in Drive.
- [ ] Revoke the app's access in the Google account, then confirm the admin screen shows נדרש חיבור מחדש and reconnecting works.
- [ ] Check that the storage usage shown matches the Drive account, and that uploads stop near the limit.

**Google Calendar (Phase 2)**

- [ ] Same test project: enable the Calendar API, add the read-only calendar scopes and the `<APP_URL>/api/calendar/callback` redirect. Set `CALENDAR_ENABLED=true`.
- [ ] Calendar read scopes are sensitive. Until Google verifies the OAuth app, it is limited to 100 users, so submit the consent screen for verification before rollout. Sign-in and `drive.file` use non-sensitive scopes.
- [ ] Connect one team calendar and one company calendar. Check recurring events, cancellations, all-day events and the five-minute scheduled sync.

**Google sign-in**

- [ ] Configure the Google provider in the hosted Supabase project with the `<APP_URL>/api/google/callback` redirect. Sign in, register with an invitation code, sign out.

## 2. Prepare hosted environments (no public launch yet)

- [ ] Create separate Supabase projects for preview and production on the Free plan. Apply migrations with `supabase db push`. Don't run the seed.
- [ ] Deploy the Edge Functions (`calendar-sync`, `maintenance`). Create the Vault secrets they need (`maintenance_url`, `maintenance_token`), and confirm the Cron jobs run (`cron.job_run_details`).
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
- [ ] Check offline behavior and the offline page.

## 5. Load and cost check

- [ ] Run k6 with 300 simulated users against the preview environment only, including the gallery and learning center.
- [ ] Measure Vercel bandwidth and function time for video viewing. Video is the first thing likely to exceed free limits.
- [ ] Recheck current prices and quotas for Vercel, Supabase and Google Drive (a free Google account has 15 GB, shared with Gmail and Photos). Decide whether a Google One or Workspace storage plan is needed for the graduation film.

## 6. Open product decisions

These are known gaps, listed in the phase reports. Choose which to build before launch:

- [ ] Resume interrupted large uploads instead of restarting them.
- [ ] Image thumbnails and HEIC-to-JPEG conversion so the gallery loads fast and works in all browsers.
- [ ] Malware scanning for uploaded files.
- [ ] Automatic cleanup of abandoned uploads in Google Drive.
- [ ] Phone push notifications for reminders when the app is closed. This needs a Web Push service.

## 7. Launch

- [ ] Final approval from the course staff. Then connect the real battalion Drive and calendars, distribute invitation codes, and monitor errors, sync status and storage during the first week.
