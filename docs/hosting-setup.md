# Hosted test environment

This creates one hosted **test** environment with fictional data. Production comes later, as a separate Supabase project and Vercel project, using the same steps.

Both providers' free plans are enough for testing. Don't enter payment details or upgrade plans without deciding on cost first.

## What you do (about 15 minutes)

1. **Supabase:** at [supabase.com/dashboard](https://supabase.com/dashboard), create a project named **matzpen-test** on the Free plan.
   - Choose a region near Israel, for example Frankfurt (eu-central-1).
   - Save the database password in a password manager.
   - Copy the project reference, the 20 letters in the project URL.
2. **Vercel:** at [vercel.com](https://vercel.com), sign up or sign in on the Hobby plan. Hobby is for personal, non-commercial use; check that it fits.
3. **Sign in the command-line tools on this laptop.** Each command opens a browser to approve:

   ```sh
   pnpm exec supabase login
   npx vercel login
   ```

4. Tell me the project reference and the site name you want, for example `matzpen-test`, which becomes `https://matzpen-test.vercel.app` if it's free. Keep the database password to yourself.
5. Run the provisioning yourself, so the password never leaves your terminal:

   ```sh
   SUPABASE_DB_PASSWORD='<database password>' pnpm provision --project-ref <ref> \
     --app-url https://matzpen-test.vercel.app --contact <your email> --apply
   ```

   Run it once without `--apply` first to preview the steps.

## What the script does

1. Links the Supabase project and applies all migrations. No seed data is added.
2. Deploys the `calendar-sync` and `maintenance` Edge Functions.
3. Generates a separate invitation key, cron secret and Web Push keys into `.env.hosted.<ref>`. This file is ignored by git, so back it up privately. Losing the invitation key makes unused codes unreadable. Changing the Web Push keys disconnects every device.
4. Stores the scheduled-job addresses and secrets in Supabase Vault, so all four Cron jobs start working.
5. Sets every environment variable on the Vercel project (`DEV_LOGIN=false`) and deploys it.
6. Runs a smoke test.

## After the script (dashboard steps)

- **Supabase → Authentication → URL Configuration:** set Site URL to the site address.
- **Supabase → Authentication → Sign In / Providers:**
  - Enable **Google** with the client from [Google setup](google-setup.md#3-add-the-hosted-test-address).
  - Turn off **Allow new users to sign up** for Email, because only Google sign-in is used.
- **Vercel → Settings → Deployment Protection:** keep Vercel Authentication on so only you can open the test site. For the load test, create a **Protection Bypass for Automation** secret and give it to me in a local file, not in the chat.
- **First administrator:**
  1. Sign in on the site with Google and register. To get the first invitation code, ask me to generate one with the hosted service key.
  2. Then run:

     ```sh
     SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_KEY=<service_role key> pnpm admin:bootstrap <your user id>
     ```

## What I check after that

- The database permission tests, run against the hosted database through a temporary link.
- That `cron.job_run_details` shows all four jobs succeeding, and that the calendar and Drive connections work end to end.
- A 300-user load test on the hosted site.
  - It needs about 300 fictional test accounts in the test project only. I'll add a script that creates and later removes them.
  - New Supabase projects may sign sessions with keys that can't be forged locally, so the test signs in real test accounts instead.

## Never

- Seed fictional data into production.
- Commit `.env.hosted.*`, database passwords or service keys.
- Enable usage-based billing without a cost decision.
