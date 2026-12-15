// Switches the local app between the fictional demo and real Google accounts (sign-in, Calendar, Drive).
// Usage: pnpm google:local on | off | admin <email>
import { readFileSync, writeFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
const [mode, email] = process.argv.slice(2)
const file = ".env.local"
const env = Object.fromEntries(
  readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z_]+)=(.*)$/)?.slice(1))
    .filter(Boolean),
)
if (env.SUPABASE_URL !== "http://127.0.0.1:56421") throw Error("Local Supabase only")
const save = (changes) => {
  const next = { ...env, ...changes }
  writeFileSync(
    file,
    Object.entries(next)
      .map(([k, v]) => k + "=" + v)
      .join("\n") + "\n",
    { mode: 0o600 },
  )
}
const restart = () => {
  execFileSync("pnpm", ["-s", "db:stop"], { stdio: "inherit" })
  execFileSync("pnpm", ["-s", "db:start"], { stdio: "inherit" })
}
if (mode === "on") {
  const id = env.GOOGLE_CLIENT_ID,
    secret = env.GOOGLE_CLIENT_SECRET
  if (!/^\d+-[\w]+\.apps\.googleusercontent\.com$/.test(id || "") || !secret)
    throw Error("Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local first (docs/google-setup.md)")
  // Supabase Auth must accept Google ID tokens issued for this client.
  writeFileSync("supabase/.env", `GOOGLE_CLIENT_ID=${id}\nGOOGLE_CLIENT_SECRET=${secret}\n`, { mode: 0o600 })
  save({
    DEV_LOGIN: "false",
    APP_URL: "http://localhost:3100",
    CALENDAR_ENABLED: "true",
    CALENDAR_CLIENT_ID: env.CALENDAR_CLIENT_ID || id,
    CALENDAR_CLIENT_SECRET: env.CALENDAR_CLIENT_SECRET || secret,
    DRIVE_ENABLED: "true",
    DRIVE_CLIENT_ID: env.DRIVE_CLIENT_ID || id,
    DRIVE_CLIENT_SECRET: env.DRIVE_CLIENT_SECRET || secret,
  })
  restart()
  console.log(`
Real Google mode is on.
1. Restart the app: stop pnpm dev (Ctrl+C) and run pnpm dev again.
2. Open http://localhost:3100 (not 127.0.0.1) and choose כניסה באמצעות Google.
3. Register with the invitation code MATZPEN-DEMO.
4. Run: pnpm google:local admin <your-google-email>   to make that account an administrator.`)
} else if (mode === "off") {
  writeFileSync("supabase/.env", "", { mode: 0o600 })
  save({ DEV_LOGIN: "true", CALENDAR_ENABLED: "false", DRIVE_ENABLED: "false" })
  restart()
  console.log("Fictional demo mode is back. Restart pnpm dev.")
} else if (mode === "admin" && /^[^\s@'"]+@[^\s@'"]+$/.test(email || "")) {
  const sql = `insert into public.user_roles select p.id,'admin' from auth.users u join public.profiles p on p.id=u.id where lower(u.email)=lower('${email}') on conflict do nothing returning user_id;`
  const out = execFileSync("docker", ["exec", "-i", "supabase_db_matzpen", "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], {
    input: sql,
    encoding: "utf8",
  })
  console.log(out.trim() ? "Administrator granted locally to " + email : "No registered profile for " + email + ". Sign in and register first.")
} else throw Error("Usage: pnpm google:local on | off | admin <email>")
