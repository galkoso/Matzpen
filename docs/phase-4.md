# Phase 4 · Gallery and learning center

Verified locally on 15 December 2026 using fictional data. No Google account, Drive, cloud deployment or billing change was involved. Google Drive was exercised only through a mocked HTTP layer. Locally, media is stored in a private Supabase Storage bucket behind the same provider interface.

## Try it locally

Run `pnpm db:stop && pnpm setup:local`, then `pnpm dev`, and open [localhost:3100](http://localhost:3100).

1. Sign in as צוער. Open עוד → גלריה → העלאה, select several photos or videos, optionally pick a category and mark them as graduation-film candidates, then press העלאת הקבצים. Each file shows its own progress and status. A failed file can be retried. Track your files under ההעלאות שלי.
2. Sign in as מנהל מערכת. Open גלריה → ניהול מדיה to see storage usage and pending uploads. Approve, reject or remove files. Mark or unmark graduation-film candidates, and download selected material. Filter by status, week, company, team, category and candidate. Add categories in the same screen.
3. Approved media appears for everyone under גלריה. Unapproved media remains visible only to its uploader and administrators.
4. Open עוד → מרכז למידה to browse weekly knowledge packages, open links, download files and mark items as read or unread. Administrators, and users granted מנהל תוכן under מנהל מערכת → חברים, see ניהול תוכן for creating, editing, publishing and deleting packages and materials.

| Upload                                | Moderation                                | Gallery                         |
| ------------------------------------- | ----------------------------------------- | ------------------------------- |
| ![Upload](screens/gallery-upload.png) | ![Moderation](screens/gallery-review.png) | ![Gallery](screens/gallery.png) |

| Learning center                   | Content editing                                 |
| --------------------------------- | ----------------------------------------------- |
| ![Learning](screens/learning.png) | ![Content editing](screens/learning-editor.png) |

## Implementation

Three migrations (`media`, `learning`, `upload_cleanup`) add the Phase 4 tables, RLS policies, RPCs, Storage buckets and the `content` role. New modules include `src/modules/media` (provider interface, Google Drive adapter, local adapter and service layer), and `/api/media`, `/api/media/file`, `/api/drive/callback` and `/api/learning`. The Hebrew gallery and learning screens are also new. No new package dependency was required. See [architecture](architecture.md#phase-4--media-and-learning) for the data model and upload flow.

- **Google Drive.** An administrator connects one battalion account through OAuth with PKCE and the minimal `drive.file` scope. The refresh token is encrypted in PostgreSQL with a Vault key and is never sent to the browser. Files are filed automatically under `Matzpen / Week NN / Company / Team`. Folder identifiers are cached. A failed refresh marks the connection as needing reconnection.
- **Uploads.** Each file is validated by type (JPEG, PNG, WebP, HEIC/HEIF, MP4, MOV, WebM) and size (images up to 25 MB, video up to 2 GB) in the browser, the API and the database. The browser uploads directly to Drive or Storage, at most two files at a time. Before accepting a file, the server finds it by its own upload id, then checks size, type and leading bytes. A mismatched file is deleted and marked failed.
- **Duplicates and capacity.** A content fingerprint (SHA-256 of the size plus samples from the start, middle and end) prevents the same file from being stored twice while it is pending or approved. A retry by the same uploader reopens the existing record. Before each upload, the server checks provider capacity, keeping 512 MB in reserve. Each user can start at most 200 uploads per day.
- **Week, team and company** are assigned from the uploader's profile and the photo date, using the same Sunday-based course week as the dashboard.
- **Moderation.** Only administrators approve, reject, remove and change candidate flags. Moderation and candidate changes are audited. Removal deletes the Drive file as well. Media is served only through a permission-checked route in byte ranges of up to 4 MB, so video can seek. No public links are created.
- **Learning center.** Packages and resources have a week, title, description, type, file or URL, and publication status. Resources in a draft package stay hidden. Read status is stored per user and visible only to its owner. Files (PDF, PowerPoint or Word, up to 25 MB) are content-checked and moved out of the upload area before saving. Downloads keep their Hebrew filename.
- **Cleanup.** The nightly maintenance function also removes learning uploads that were never saved and demo media objects without a record. Unfinished media records expire after a day.

This phase also fixed Phase 1 PDF attachments, which downloaded with percent-encoded Hebrew filenames.

## Checks performed

| Suite                                  | Executed | Passed | Failed |
| -------------------------------------- | -------: | -----: | -----: |
| Vitest unit and component tests        |       18 |     18 |      0 |
| HTTP and integration tests             |       15 |     15 |      0 |
| Database policy and transaction checks |       85 |     85 |      0 |
| Playwright Chromium                    |       13 |     13 |      0 |
| Local maintenance Edge Function        |        1 |      1 |      0 |

ESLint, formatting, TypeScript and the production build passed. The Drive adapter tests cover folder creation and caching, origin-bound resumable sessions, confirmation by upload id, token refresh after HTTP 401, missing files and quota reads.

## Limits and follow-ups

- **Real Google Drive is not verified.** Before enabling `DRIVE_ENABLED`, connect a test account in an approved tenant and verify a browser upload to a resumable session URL, including CORS, a large video and the folder layout.
- **Retries restart from zero.** Drive resumable sessions support resuming partial uploads, but the app currently restarts a failed file. Abandoned resumable uploads in Drive aren't cleaned automatically.
- **No thumbnails or transcoding.** The gallery loads full images lazily. HEIC photos display only in browsers that support HEIC, mainly Safari. Converting to JPEG or adding thumbnails would need image processing.
- **No malware scanning.** File checks confirm type and size only.
- **Bandwidth.** Every view streams through the app. On Vercel Hobby, the monthly bandwidth allowance is the first limit a busy video gallery will reach. If usage grows, add thumbnails, cache-friendly signed delivery, or a paid plan.
- **Storage.** A free Google account has 15 GB shared with Gmail and Photos. Graduation-film video can exceed that quickly. The moderation screen shows usage, and uploads stop 512 MB before the limit. Google enforces a [750 GB per-user daily upload cap and per-minute API quotas](https://developers.google.com/workspace/drive/api/guides/limits), far above this course's expected volume. Rate-limit responses (HTTP 403) surface as a temporary error.
- Physical-device testing remains outstanding.
