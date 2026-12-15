import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
process.loadEnvFile(".env.local")
assert.equal(process.env.SUPABASE_URL, "http://127.0.0.1:56421")
const origin = "http://localhost:3100"
function sql(query) {
  return execFileSync("docker", ["exec", "-i", "supabase_db_matzpen", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq"], {
    input: query,
    encoding: "utf8",
  }).trim()
}
const scope = "team:21"
const login = await fetch(origin + "/api/action", {
  method: "POST",
  headers: { origin, "content-type": "application/json" },
  body: JSON.stringify({ op: "login", n: 4 }),
})
assert.equal(login.status, 200)
const cookie = login.headers
  .getSetCookie()
  .map((c) => c.split(";")[0])
  .join("; ")
async function call(op, args = {}) {
  const res = await fetch(origin + "/api/calendar", {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({ op, scope, ...args }),
  })
  assert.equal(res.status, 200)
  return res.json()
}
assert.equal(
  sql("select count(*) from app_private.calendars where scope='team:21' and remote_id is null and lease is null"),
  "1",
  "Requires an unused local team 21 slot",
)
const { id } = await call("start")
await call("connect", { id, index: 0 })
try {
  const before = sql("select synced_at from app_private.calendars where scope='team:21'")
  const count = sql("select count(*) from events where source='team:21'")
  assert(Number(count) > 0)
  const job = sql("select command from cron.job where jobname='matzpen-calendar-sync'")
  assert(job.includes("/functions/v1/calendar-sync"))
  const request = sql("update app_private.calendars set next_at=now() where scope='team:21';" + job)
  assert.match(request, /^\d+$/)
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, 500))
    const status = sql("select status_code from net._http_response where id=" + request)
    if (!status) continue
    assert.equal(status, "200")
    break
  }
  assert.notEqual(sql("select synced_at from app_private.calendars where scope='team:21'"), before)
  assert.equal(sql("select count(*) from events where source='team:21'"), count)
  console.log("Cron command, Edge Function, incremental sync and duplicate check passed.")
} finally {
  await call("disconnect")
}
