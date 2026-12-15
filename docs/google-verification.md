# Google verification materials

Needed only to remove the "unverified app" warning and the 100-user limit for **Calendar**, the one sensitive permission. Sign-in (`openid`, `email`) and Drive (`drive.file`) are non-sensitive. The app owner submits this in **Google Auth Platform → Verification Center**. Google says sensitive-scope review usually takes 3–5 business days.

## Before submitting

- [ ] A domain you own, for example `matzpen.example`, connected to the Vercel production site. Google requires the home page on a verified domain, which `*.vercel.app` can't be. Buying a domain costs money, so decide first.
- [ ] Verify that domain in [Google Search Console](https://search.google.com/search-console) with the same Google account that owns the Cloud project.
- [ ] Branding: home page `https://<domain>`, privacy `https://<domain>/privacy`, terms `https://<domain>/terms`, and the authorized domain `<domain>`. The privacy page already includes the Limited Use statement and lists each Google permission separately.
- [ ] Set `CONTACT_EMAIL` so the privacy page shows a real contact address.
- [ ] Optional logo: `public/512.png`, at 120×120 px or larger.

## Scope justifications (paste into the form)

**`https://www.googleapis.com/auth/calendar.calendarlist.readonly`**

> Matzpen is an internal schedule app for a training course. A team or company manager connects the one calendar that holds their unit's official schedule. We read the calendar list only so the manager can choose that calendar from a list. We never modify calendars.

**`https://www.googleapis.com/auth/calendar.events.readonly`**

> After a manager selects their unit's calendar, Matzpen reads its events, including recurring events and cancellations, and shows them to members of that team or company on their daily and weekly schedule. Access is read-only, limited to the selected calendar, synchronized incrementally every five minutes, and revoked when the manager disconnects. Event data is shown only to members of that unit and is never shared or used for any other purpose.

Narrower scope considered: `calendar.readonly` gives more access than needed. The two scopes above are the narrowest that let a manager choose a calendar and read its events.

## Demo video (unlisted YouTube link, about 2–3 minutes, English captions)

1. Show the browser address bar with the production domain and the sign-in page with privacy and terms links.
2. Sign in with Google. Show the consent screen with only email requested.
3. As a team manager, open עוד → ממ״ש → יומנים → חיבור Google Calendar. Show the Google consent screen listing the two Calendar permissions, with the OAuth client ID visible in the address bar.
4. Choose a calendar from the list (the calendar-list permission in use).
5. Open the home screen and show the synced events (the events permission in use). Show that a cadet in the same team sees them, and that a cadet in another team does not.
6. Disconnect the calendar and show that the events disappear.

## Answers to common reviewer questions

- **Who uses the app?** Invited participants and staff of one training course, about 300 people. Not open to the public.
- **Is data shared?** No. Infrastructure providers only (Supabase, Vercel, Google). There is no advertising, sale or AI training.
- **Where are tokens stored?** Encrypted in PostgreSQL with a key held in Supabase Vault, and never sent to browsers.
