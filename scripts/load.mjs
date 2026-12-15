import { execFileSync } from "node:child_process"
import { createHmac } from "node:crypto"
import { readFileSync } from "node:fs"
import { formatInTimeZone } from "date-fns-tz"
const env = Object.fromEntries(
  execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], { encoding: "utf8" })
    .split("\n")
    .map((l) => l.match(/^(\w+)="(.*)"$/)?.slice(1))
    .filter(Boolean),
)
if (env.API_URL !== "http://127.0.0.1:56421" || !env.JWT_SECRET) throw Error("Local only")
const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url")
const now = Math.floor(Date.now() / 1000)
const tokens = Array.from({ length: 300 }, (_, i) => {
  const user = { id: "00000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"), aud: "authenticated", role: "authenticated" }
  const raw = encode({ alg: "HS256", typ: "JWT" }) + "." + encode({ ...user, sub: user.id, iat: now, exp: now + 900, iss: env.API_URL + "/auth/v1" })
  const access_token = raw + "." + createHmac("sha256", env.JWT_SECRET).update(raw).digest("base64url")
  return "sb-127-auth-token=base64-" + encode({ access_token, token_type: "bearer", expires_in: 900, expires_at: now + 900, refresh_token: "local", user })
})
const week = formatInTimeZone(new Date(), "Asia/Jerusalem", "yyyy-MM-dd")
const url = "http://127.0.0.1:" + (process.argv.includes("--production-build") ? "3101" : "3100") + "/api/data?week=" + week
const check = await fetch(url, { headers: { cookie: tokens[0] } })
if ((await check.json()).state !== "ready") throw Error("Local benchmark credentials rejected")
const { createClient } = await import("@supabase/supabase-js")
const db = createClient(env.API_URL, env.SERVICE_ROLE_KEY)
const writes = process.argv.includes("--writes")
const id = crypto.randomUUID()
if (writes) {
  const { error } = await db.from("work_items").insert({ id, kind: "task", title: "בדיקת עומס זמנית", description: "בדיקה", instructions: "בדיקה" })
  if (error) throw error
}
try {
  const source = readFileSync("tests/load.js", "utf8")
  for (const n of [10, 50, 100, 300]) {
    console.log("Concurrent clients", n)
    execFileSync("docker", ["run", "--rm", "-i", "grafana/k6:1.3.0", "run", "-q", "--vus", String(n), "--iterations", String(n * 2), "-"], {
      input:
        "const writeId=" +
        JSON.stringify(writes ? id : null) +
        ";const tokens=" +
        JSON.stringify(tokens.slice(0, n)) +
        ';const endpoint="' +
        url.replace("127.0.0.1", "host.docker.internal") +
        '";\n' +
        source,
      stdio: ["pipe", "inherit", "inherit"],
    })
  }
} finally {
  if (writes) {
    await db.from("completions").delete().eq("item_id", id)
    await db.from("work_items").delete().eq("id", id)
  }
}
