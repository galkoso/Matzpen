// Provisions a hosted Matzpen environment: Supabase database, functions and job secrets, then Vercel settings and a deployment.
// Dry run by default. Requires `pnpm exec supabase login` and `npx vercel login` first. See docs/hosting-setup.md.
//
//   SUPABASE_DB_PASSWORD=... node scripts/provision.mjs --project-ref <ref> --app-url https://<name>.vercel.app \
//     --contact you@example.com [--vercel-project matzpen-test] [--apply]
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { randomBytes } from "node:crypto"
import { formatInTimeZone } from "date-fns-tz"
import webpush from "web-push"
const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split("--")
    .filter(Boolean)
    .map((a) => {
      const [k, ...v] = a.trim().split(" ")
      return [k, v.join(" ") || true]
    }),
)
const ref = args["project-ref"],
  appUrl = args["app-url"],
  contact = args.contact,
  project = args["vercel-project"] || "matzpen-test",
  apply = args.apply === true
if (!/^[a-z]{20}$/.test(ref || "")) throw Error("--project-ref must be the 20-letter Supabase project reference")
if (!/^https:\/\/[a-z0-9.-]+$/.test(appUrl || "")) throw Error("--app-url must be the HTTPS origin, without a trailing slash")
if (!/^[^\s@]+@[^\s@]+$/.test(contact || "")) throw Error("--contact must be an email address for Web Push (VAPID)")
if (!/^[a-z0-9-]{1,52}$/.test(project)) throw Error("--vercel-project must use lowercase letters, digits and dashes")
const password = process.env.SUPABASE_DB_PASSWORD
if (apply && !password) throw Error("Set SUPABASE_DB_PASSWORD in the environment for this command only")

// Generated once per environment, kept in an ignored file, never printed.
const file = ".env.hosted." + ref
const read = (f) =>
  Object.fromEntries(
    readFileSync(f, "utf8")
      .split("\n")
      .map((l) => l.match(/^([A-Z_]+)=(.*)$/)?.slice(1))
      .filter(Boolean),
  )
if (!existsSync(file)) {
  const vapid = webpush.generateVAPIDKeys()
  const fresh = {
    INVITE_KEY: randomBytes(32).toString("hex"),
    CRON_SECRET: randomBytes(32).toString("hex"),
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: "mailto:" + contact,
    GOOGLE_CLIENT_ID: "",
    GOOGLE_CLIENT_SECRET: "",
  }
  if (apply)
    writeFileSync(
      file,
      "# Hosted secrets for " +
        ref +
        ". Keep private. Back up separately.\n" +
        Object.entries(fresh)
          .map(([k, v]) => k + "=" + v)
          .join("\n") +
        "\n",
      { mode: 0o600 },
    )
  else console.log("Would create " + file + " with new invitation, cron and VAPID keys")
}
const secrets = existsSync(file) ? read(file) : {}
const google = secrets.GOOGLE_CLIENT_ID && secrets.GOOGLE_CLIENT_SECRET

const steps = []
const step = (title, fn) => steps.push({ title, fn })
const run = (cmd, argv, opts = {}) => execFileSync(cmd, argv, { stdio: opts.input ? ["pipe", "inherit", "inherit"] : "inherit", ...opts })
const supa = (...a) => run("pnpm", ["exec", "supabase", ...a])
const vercel = (...a) => run("npx", ["-y", "vercel@latest", ...a])

step("Link the Supabase project", () => supa("link", "--project-ref", ref, "--password", password))
step("Apply all database migrations (no seed data)", () => supa("db", "push", "--password", password, "--yes"))
step("Deploy the calendar-sync and maintenance Edge Functions", () => {
  supa("functions", "deploy", "calendar-sync", "--project-ref", ref)
  supa("functions", "deploy", "maintenance", "--project-ref", ref)
})
if (google)
  step("Give the calendar worker the Google client", () =>
    supa("secrets", "set", "--project-ref", ref, "CALENDAR_CLIENT_ID=" + secrets.GOOGLE_CLIENT_ID, "CALENDAR_CLIENT_SECRET=" + secrets.GOOGLE_CLIENT_SECRET),
  )
let keys = {}
step("Read the project API keys", () => {
  const out = execFileSync("pnpm", ["exec", "supabase", "projects", "api-keys", "--project-ref", ref, "-o", "json"], { encoding: "utf8" })
  for (const k of JSON.parse(out)) keys[k.name] = k.api_key
  if (!keys.anon || !keys.service_role) throw Error("Could not read the anon and service_role keys")
})
step("Store scheduled-job secrets in Vault", async () => {
  const { createClient } = await import("@supabase/supabase-js")
  const db = createClient("https://" + ref + ".supabase.co", keys.service_role)
  const { error } = await db.rpc("provision_jobs", {
    app_url: appUrl,
    cron_secret: secrets.CRON_SECRET,
    functions_url: "https://" + ref + ".supabase.co",
    service_token: keys.service_role,
  })
  if (error) throw Error("provision_jobs failed: " + error.message)
})
step("Set Vercel environment variables (production target of the " + project + " project)", () => {
  vercel("link", "--yes", "--project", project)
  const vars = {
    SUPABASE_URL: "https://" + ref + ".supabase.co",
    SUPABASE_ANON_KEY: keys.anon,
    SUPABASE_SERVICE_KEY: keys.service_role,
    APP_URL: appUrl,
    DEV_LOGIN: "false",
    CONTACT_EMAIL: contact,
    INVITE_KEY: secrets.INVITE_KEY,
    CRON_SECRET: secrets.CRON_SECRET,
    VAPID_PUBLIC_KEY: secrets.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: secrets.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: secrets.VAPID_SUBJECT,
    ...(google
      ? {
          GOOGLE_CLIENT_ID: secrets.GOOGLE_CLIENT_ID,
          GOOGLE_CLIENT_SECRET: secrets.GOOGLE_CLIENT_SECRET,
          CALENDAR_ENABLED: "true",
          CALENDAR_CLIENT_ID: secrets.GOOGLE_CLIENT_ID,
          CALENDAR_CLIENT_SECRET: secrets.GOOGLE_CLIENT_SECRET,
          DRIVE_ENABLED: "true",
          DRIVE_CLIENT_ID: secrets.GOOGLE_CLIENT_ID,
          DRIVE_CLIENT_SECRET: secrets.GOOGLE_CLIENT_SECRET,
        }
      : { CALENDAR_ENABLED: "false", DRIVE_ENABLED: "false" }),
  }
  // Values go through stdin so they never appear in process listings or shell history.
  for (const [name, value] of Object.entries(vars)) vercel("env", "add", name, "production", "--force", { input: value })
})
step("Deploy to Vercel", () => vercel("deploy", "--prod", "--yes"))
step("Smoke test", async () => {
  const week = formatInTimeZone(new Date(), "Asia/Jerusalem", "yyyy-MM-dd")
  const res = await fetch(appUrl + "/api/data?week=" + week)
  const body = await res.json().catch(() => ({}))
  if (res.status === 401 || res.status === 403) console.log("The site answered " + res.status + ". Vercel Deployment Protection may be on (expected).")
  else if (body.state !== "login" || body.demo !== false) throw Error("Unexpected response: " + res.status)
  else console.log("The app is up, signed-out users see the Google sign-in, and the demo login is off.")
})

console.log((apply ? "Provisioning " : "Dry run for ") + ref + " → " + appUrl + "\n")
for (const [i, s] of steps.entries()) {
  console.log(`${i + 1}. ${s.title}`)
  if (apply) await s.fn()
}
if (!apply)
  console.log(
    "\nNothing was changed. Re-run with --apply to execute." +
      (google ? "" : "\nGoogle values are empty, so Calendar and Drive stay off. Add them to " + file + " later and re-run."),
  )
else
  console.log(`
Done. Remaining manual steps (docs/hosting-setup.md):
- Supabase dashboard → Authentication: set Site URL to ${appUrl}, enable Google with the same client, disable email sign-ups.
- Register in the app, then: SUPABASE_URL=https://${ref}.supabase.co SUPABASE_SERVICE_KEY=<service key> pnpm admin:bootstrap <user-uuid>`)
