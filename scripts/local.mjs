import { execFileSync } from "node:child_process"
import { existsSync, writeFileSync, readFileSync, appendFileSync } from "node:fs"
import { randomBytes } from "node:crypto"
import { createClient } from "@supabase/supabase-js"
import { seal } from "./crypto.mjs"
import webpush from "web-push"
const env = Object.fromEntries(
  execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], { encoding: "utf8" })
    .split("\n")
    .map((l) => l.match(/^(\w+)="(.*)"$/)?.slice(1))
    .filter(Boolean),
)
if (env.API_URL !== "http://127.0.0.1:56421") throw Error("Local Supabase only")
if (!existsSync(".env.local"))
  writeFileSync(
    ".env.local",
    Object.entries({
      SUPABASE_URL: env.API_URL,
      SUPABASE_ANON_KEY: env.ANON_KEY,
      SUPABASE_SERVICE_KEY: env.SERVICE_ROLE_KEY,
      INVITE_KEY: randomBytes(32).toString("hex"),
      DEV_LOGIN: "true",
      APP_URL: "http://localhost:3100",
    })
      .map(([k, v]) => k + "=" + v)
      .join("\n"),
    { mode: 0o600 },
  )
// Added after first setup: shared secret for scheduled jobs that call the Next.js API.
if (!readFileSync(".env.local", "utf8").includes("CRON_SECRET=")) appendFileSync(".env.local", "\nCRON_SECRET=" + randomBytes(32).toString("hex"))
// Web Push keys for reminder notifications. Generated locally and never committed.
if (!readFileSync(".env.local", "utf8").includes("VAPID_PRIVATE_KEY=")) {
  const { publicKey, privateKey } = webpush.generateVAPIDKeys()
  appendFileSync(".env.local", "\nVAPID_PUBLIC_KEY=" + publicKey + "\nVAPID_PRIVATE_KEY=" + privateKey + "\nVAPID_SUBJECT=mailto:matzpen@example.test")
}
process.loadEnvFile(".env.local")
if (process.env.SUPABASE_URL !== env.API_URL || process.env.SUPABASE_SERVICE_KEY !== env.SERVICE_ROLE_KEY) throw Error("Check local env")
const db = createClient(env.API_URL, env.SERVICE_ROLE_KEY)
const { data, error } = await db.from("profiles").select("id").limit(1)
if (error || !data.length) throw error || Error("Missing local seed. Run pnpm db:reset on an empty local database.")
for (const [team_id, code] of [
  [1, "MATZPEN-DEMO"],
  [2, "MATZPEN-SECOND"],
]) {
  const { hash: digest, cipher } = seal(code)
  const { error } = await db.from("invitations").upsert({ digest, cipher, team_id }, { onConflict: "digest", ignoreDuplicates: true })
  if (error) throw error
}
console.log("Local Matzpen ready. Run pnpm dev.")
// Inject only the disposable local service credential, using stdin to keep it out of command arguments.
if (!/^[\w.-]+$/.test(env.SERVICE_ROLE_KEY) || !/^[a-f0-9]{64}$/.test(process.env.CRON_SECRET)) throw Error("Unexpected local key")
execFileSync("docker", ["exec", "-i", "supabase_db_matzpen", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1"], {
  input: `
select vault.create_secret('http://supabase_kong_matzpen:8000','maintenance_url') where not exists(select from vault.secrets where name='maintenance_url');
select vault.create_secret('${env.SERVICE_ROLE_KEY}','maintenance_token') where not exists(select from vault.secrets where name='maintenance_token');
select vault.create_secret('http://host.docker.internal:3100','app_url') where not exists(select from vault.secrets where name='app_url');
select vault.create_secret('${process.env.CRON_SECRET}','cron_secret') where not exists(select from vault.secrets where name='cron_secret');
`,
})
