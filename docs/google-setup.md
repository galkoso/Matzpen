# Connecting real Google accounts

This guide is for the app owner. Google requires a real person, signed in to a Google account, to create the project and approve consent screens. Use a test Google account first, never the real battalion account. Everything below is free.

Google renames console menus from time to time. If a label differs, look for the closest match.

## 1. Create the Google Cloud project (about 10 minutes)

1. Open [console.cloud.google.com](https://console.cloud.google.com) with the test account. Create a project named **matzpen-test**. Choose **No organization** unless you have one.
2. **APIs & Services → Library:** enable **Google Calendar API** and **Google Drive API**.
3. **Google Auth Platform** (formerly "OAuth consent screen") → **Get started**:
   - **App information:** app name `Matzpen` (or `מצפן`), with your email as the support email.
   - **Audience:** **External**.
   - **Contact information:** your email.
4. **Branding:**
   - Home page: `http://localhost:3100`. Change it to the hosted address later.
   - Privacy policy: `http://localhost:3100/privacy`.
   - Terms: `http://localhost:3100/terms`.
   - Leave the logo empty for now. A logo triggers brand review.
5. **Data Access → Add or remove scopes:** add exactly these:
   - `openid`, `.../auth/userinfo.email` (sign-in)
   - `.../auth/calendar.calendarlist.readonly`, `.../auth/calendar.events.readonly` (team and company calendars)
   - `.../auth/drive.file` (gallery storage, only files the app creates)
6. **Audience → Test users:** add every Google account that will try the app. Up to 100 are allowed.
7. **Clients → Create client → Web application**, named `matzpen-local`:
   - Authorized JavaScript origins: `http://localhost:3100`
   - Authorized redirect URIs (all three):
     - `http://localhost:3100/api/google/callback`
     - `http://localhost:3100/api/calendar/callback`
     - `http://localhost:3100/api/drive/callback`
8. Copy the **Client ID** and **Client secret**.

## 2. Turn on real Google mode on your laptop

Don't paste the secret into the chat. Put it straight into the local, git-ignored settings file:

```sh
printf "\nGOOGLE_CLIENT_ID=<client id>\nGOOGLE_CLIENT_SECRET=<client secret>\n" >> .env.local
pnpm google:local on
```

Restart `pnpm dev`, then open **http://localhost:3100**. Use exactly `localhost`, not `127.0.0.1`.

1. Choose **כניסה באמצעות Google**, sign in with a test user, and register with code `MATZPEN-DEMO`.
2. Make yourself the administrator with `pnpm google:local admin <your-test-email>`, then reload the page.
3. **Drive:** open עוד → גלריה → ניהול מדיה → חיבור Google Drive and approve. A `Matzpen` folder should appear in Drive.
4. **Calendar:** open עוד → מנהל מערכת → יומנים, press חיבור Google Calendar on a team, and pick a calendar.
5. **Upload:** upload a photo and a video from the gallery, approve them, and play them back.

Then tell me. I'll check the server logs, database records, Drive folder layout, sync status and the scheduled jobs. To go back to the fictional demo, run `pnpm google:local off` and restart `pnpm dev`.

While the project is in **Testing** status, Google ends authorizations after **7 days**. Drive and calendar connections need reconnecting weekly during testing. This stops after you publish the app (section 4).

## 3. Add the hosted test address

After the hosted environment exists ([hosting setup](hosting-setup.md)):

- Add a second client named `matzpen-hosted`, or add these to the same client:
  - Authorized JavaScript origin: `https://<your-test-site>`
  - Redirect URIs: `https://<your-test-site>/api/google/callback`, `/api/calendar/callback` and `/api/drive/callback`
- Put the client values into `.env.hosted.<project-ref>` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) and re-run the provisioning script.
- In **Supabase dashboard → Authentication → Sign In / Providers → Google**, enable Google with the same client ID and secret.

## 4. Publishing and verification

- **Sign-in and Drive** use non-sensitive permissions, so they need no verification. You can publish the app (Audience → **Publish app**) to remove the 7-day limit and the test-user list.
- **Calendar** uses a sensitive permission. Until Google verifies the app, users see an "unverified app" warning, and the app is limited to 100 users granting that permission. Only managers and deputies connect calendars (at most 26 connections), so the course can run unverified if that warning is acceptable.
- Verification needs a home page on a **domain you own**, which a free `*.vercel.app` address can't provide. See [Google verification materials](google-verification.md).
- **Optional split:** to keep sign-in completely free of the warning and the cap, create a second Google Cloud project just for Calendar. Use it as `CALENDAR_CLIENT_ID` and `CALENDAR_CLIENT_SECRET`, and keep the first project for sign-in and Drive. The app already supports separate clients.
