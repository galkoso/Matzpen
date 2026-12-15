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
const content = process.argv.includes("--content")
const fixtures = Array.from({ length: 48 }, () => crypto.randomUUID())
if (content) {
  // 48 approved gallery items with real thumbnail objects, removed afterwards.
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(2000).fill(7)])
  const rows = fixtures.map((fid, i) => ({
    id: fid,
    uploader: "00000000-0000-4000-8000-000000000004",
    uploader_name: "בדיקת עומס",
    team_id: 1,
    company_id: 1,
    week: 1,
    taken_on: week,
    name: "load-" + i + ".jpg",
    mime: "image/jpeg",
    size: jpeg.length,
    fingerprint: fid.replace(/-/g, "").repeat(2),
    provider: "mock",
    remote_id: "uploads/load-" + fid,
    upload: "stored",
    status: "approved",
    thumb: true,
  }))
  for (const fid of fixtures) await db.storage.from("thumbs").upload("t/" + fid + ".jpg", jpeg, { contentType: "image/jpeg", upsert: true })
  const { error } = await db.from("media_files").insert(rows)
  if (error) throw error
}
if (writes) {
  const { error } = await db.from("work_items").insert({ id, kind: "task", title: "בדיקת עומס זמנית", description: "בדיקה", instructions: "בדיקה" })
  if (error) throw error
}
try {
  const source = readFileSync("tests/load.js", "utf8")
  for (const n of process.argv.includes("--quick") ? [10] : [10, 50, 100, 300]) {
    console.log("Concurrent clients", n)
    execFileSync("docker", ["run", "--rm", "-i", "grafana/k6:1.3.0", "run", "-q", "--vus", String(n), "--iterations", String(n * 2), "-"], {
      input:
        "const content=" +
        content +
        ";const writeId=" +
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
  if (content) {
    // The pool can still be saturated right after a heavy stage. Retry, and say so if fixtures remain.
    for (let attempt = 0; attempt < 5; attempt++) {
      const left = await db.from("media_files").delete().in("id", fixtures)
      const { count } = await db.from("media_files").select("id", { count: "exact", head: true }).in("id", fixtures)
      if (!left.error && count === 0) break
      if (attempt === 4) console.error("Fixture cleanup incomplete. Remove media_files rows named load-*.jpg manually.")
      await new Promise((r) => setTimeout(r, 2000))
    }
    await db.storage.from("thumbs").remove(fixtures.map((fid) => "t/" + fid + ".jpg"))
  }
  if (writes) {
    await db.from("completions").delete().eq("item_id", id)
    await db.from("work_items").delete().eq("id", id)
  }
}
