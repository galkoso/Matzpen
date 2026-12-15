# Phase 1 architecture and operations

The Next.js App Router serves an RTL React application and same-origin JSON routes. Tailwind and the shadcn/ui controls use a company palette with a contrasting accent. React Hook Form and shared Zod schemas validate registration. Server handlers validate all mutations. TanStack Query keeps a short-lived, in-memory snapshot per visible section and schedule week. A login, registration or logout clears the cache and signals other tabs. A server action signs out. Private HTTP responses use no-store. The production service worker caches only a fixed static allowlist and an offline page.

## Data and identity

```mermaid
erDiagram
  courses ||--o{ battalions : contains
  battalions ||--o{ companies : contains
  companies ||--o{ teams : contains
  teams ||--o{ profiles : includes
  auth_users ||--o| profiles : registers
  profiles ||--o{ user_roles : grants
  profiles ||--o{ user_positions : selects
  positions ||--o{ user_positions : defines
  teams ||--o{ invitations : assigns
  profiles o|--o| invitations : redeems
  work_items ||--o{ deadlines : schedules
  teams ||--o{ deadlines : sets
  deadlines ||--o{ history : records
  work_items ||--o{ completions : tracks
  profiles ||--o{ completions : owns
  work_items o|--o{ attachments : includes
  experiences o|--o{ attachments : includes
  companies o|--o{ events : hosts
  teams o|--o{ events : hosts
  profiles ||--o{ audit : performs
```

A single course row holds local dates. Each profile belongs to one team and inherits its company. An active profile grants baseline access. The three management grants are constrained text values. The current organization defines scope and transfers invalidate affected grants. Positions are purely informational. Profiles are disabled in place. Historical deadline and audit records survive reassignment. Dates are formatted in Asia/Jerusalem. Timed records use timestamptz. Weeks start on Sunday and the partial first week counts.

The SDK talks to PostgREST. The dashboard RPC runs with invoker permissions. RLS evaluates the authenticated user, active profile and current grants. A separate completion RPC derives identity exclusively from auth.uid(). All remaining writes pass through a server-only RPC after Supabase Auth verifies the session. The server supplies the actor. The database checks authorization inside the transaction. Exclusive locks protect grant changes while ordinary operations share that lock and serialize per actor. Deadlines check the version shown to the editor before updating history. Audit records omit secrets and invitation plaintext.

Unused codes use 96 random bits, HMAC-SHA256 lookup and AES-256-GCM recovery with a server-only 32-byte key. Recovery stops after redemption or revocation. A forwarded code can be claimed by its first holder. The database limits failed registrations per identity. Keep the encryption key backed up separately. Use only local fictitious codes in development.

Private uploads use server-authorized direct signed uploads, a PDF-only bucket, a 10 MB limit and server-side signature checks before attaching metadata. These checks do not scan for malware. The cleanup function uses a five-minute lease and removes up to 100 unreferenced objects older than 24 hours per run. A daily Cron job invokes it at 02:20 UTC using Vault values. The local setup provisions only local credentials. Serve the function with `pnpm jobs:serve`. Check cron.job_run_details, net._http_response and app_private.jobs for scheduling, delivery and completion respectively.

## Environment boundaries

Use the local setup for development. Preview and production require distinct Supabase projects, secrets and exact origins. Keep preview builds and GitHub-to-Vercel deployments disabled until approved. Never seed a hosted environment. The service role, invitation key and Google secret are server-only. Do not log request bodies, signed links, cookies or OAuth query strings. Use HTTPS. The Google adapter requests openid and email with PKCE, state and nonce, rejects a picture claim and passes the ID token to Supabase Auth. It requires the matching Google provider configuration and the exact callback path /api/google/callback. Verify provider metadata and redirects in an approved test tenant before enabling real accounts. Production must disable the local email provider.

For a future clean installation, the operator must initialize the organizational rows and first invitation through a controlled provisioning process. For a confirmed, registered account run `pnpm admin:bootstrap <user-uuid>` with the appropriate isolated environment. The database rejects a second bootstrap. Development already has demo4. No hosting or paid resources are provisioned by the repository.

## Backup and recovery

Before any live use, configure daily encrypted, access-controlled database backups with seven daily and four weekly copies. Include auth identities and application rows in a consistent snapshot. Separately copy the private PDF bucket with checksums and retain encryption keys in a secret manager. Database backups alone cannot restore object bytes. Monitor storage, egress, auth errors, function failures and age of the latest successful backup.

Test restoration quarterly in a disposable isolated project. Restore compatible Supabase services and schema, restore users and application records preserving UUIDs, restore object bytes, reconfigure local secrets and disable external jobs. Compare record counts and file hashes. Run the policy tests, verify a sample signed download, check invitation state and verify cross-team isolation. Record recovery time before authorizing a cutover. No live backup or restore was performed here.

## Phase 4 · Media and learning

```mermaid
erDiagram
  profiles ||--o{ media_files : uploads
  teams ||--o{ media_files : "assigned to"
  companies ||--o{ media_files : "assigned to"
  media_categories o|--o{ media_files : classifies
  knowledge_packages o|--o{ learning_resources : groups
  learning_resources ||--o{ learning_resource_reads : tracks
  profiles ||--o{ learning_resource_reads : owns
```

`media_files` stores metadata and the provider identifier only. Bytes live in Google Drive in production, or in a private `media` Storage bucket locally. `app_private.drive`, `drive_folders` and `drive_pending` hold the single battalion Drive connection, its folder cache and ten-minute OAuth verifiers. Refresh tokens are encrypted with a Vault key, exactly like calendar credentials. All media writes go through the service-only `media_job` RPC, which takes the actor from Supabase Auth. Learning writes use invoker RPCs that check the `content` or `admin` role. The `content` role is not organizational, so it survives team moves.

Browsers upload directly to the provider. The server opens a Drive resumable session bound to the app origin, or a signed Storage upload, so large videos never pass through a serverless function. The server never trusts a client file id. It finds the object by the upload id it assigned (`appProperties.matzpen` in Drive), compares size and type, and checks leading bytes before marking it stored. Playback and downloads stream through `/api/media/file` after an RLS check, in byte ranges of at most 4 MB so responses stay within serverless limits. Drive links and tokens never reach the browser. No public sharing links are created.

Back up Drive media separately. Database backups contain only metadata and Drive identifiers. Include the `learning` Storage bucket in object backups.
