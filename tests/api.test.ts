import { beforeAll, it, expect } from "vitest"
import { createClient } from "@supabase/supabase-js"
import { local, sunday } from "../src/lib/time"
import { seal } from "../scripts/crypto.mjs"
process.loadEnvFile(".env.local")
const origin = "http://localhost:3100"
if (process.env.SUPABASE_URL !== "http://127.0.0.1:56421") throw Error("Only local tests")
const root = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY!)
async function post(body: unknown, cookie = "", route = "action") {
  return fetch(origin + "/api/" + route, { method: "POST", headers: { origin, cookie, "content-type": "application/json" }, body: JSON.stringify(body) })
}
async function login(n: number) {
  const r = await post({ op: "login", n })
  expect(r.status).toBe(200)
  return r.headers
    .getSetCookie()
    .map((x) => x.split(";")[0])
    .join("; ")
}
async function data(cookie: string, view = "main") {
  return (await fetch(origin + "/api/data?week=" + sunday(local(new Date())) + "&view=" + view, { headers: { cookie } })).json()
}
let a: string, m: string, c: string
beforeAll(async () => {
  a = await login(4)
  m = await login(2)
  c = await login(1)
}, 30000)
it("denies unregistered access and CSRF", async () => {
  expect((await data("")).state).toBe("login")
  expect((await fetch(origin + "/api/action", { method: "POST", body: "{}" })).status).toBe(403)
})
it("rejects self-promotion, cross-team deadlines and code disclosure", async () => {
  const cadet = await data(c),
    admin = await data(a, "admin")
  expect((await post({ op: "role", user: cadet.uid, role: "admin", grant: true }, c)).status).toBe(403)
  expect(
    (await post({ op: "deadline", previous: admin.deadlines[0].due, due: new Date().toISOString(), team: 2, id: admin.deadlines[0].item_id }, m)).status,
  ).toBe(403)
  const foreign = admin.extra.codes.find((v: { team_id: number }) => v.team_id === 2)
  expect((await post({ op: "reveal", id: foreign.id }, m)).status).toBe(403)
  expect((await data(m, "manager")).extra.codes.every((v: { team_id: number }) => v.team_id === 1)).toBe(true)
})
it("applies grants and revocations in an existing session", async () => {
  const { uid } = await data(c)
  const role = { op: "role", user: uid, role: "deputy" }
  try {
    expect((await post({ ...role, grant: true }, a)).ok).toBe(true)
    expect((await data(c)).roles).toContain("deputy")
  } finally {
    await post({ ...role, grant: false }, a)
  }
  expect((await data(c)).roles).not.toContain("deputy")
})
it("records deadline changes atomically without losing completion and rejects stale edits", async () => {
  const original = (await data(m)).deadlines[0]
  const action = { op: "deadline", team: 1, id: original.item_id, previous: original.due, due: new Date(Date.parse(original.due) + 3600000).toISOString() }
  const done = { op: "complete", id: action.id }
  try {
    expect((await post({ ...done, done: true }, c)).ok).toBe(true)
    expect((await post(action, m)).ok).toBe(true)
    expect((await post(action, m)).status).toBe(409)
    expect((await data(c)).done).toContainEqual(expect.objectContaining({ item_id: action.id }))
    expect((await data(m, "manager")).extra.history[0].item_id).toBe(action.id)
  } finally {
    await post({ ...action, due: action.previous, previous: action.due }, m)
    await post({ ...done, done: false }, c)
  }
})
it("allows exactly one redemption for two simultaneous identities", async () => {
  const code = crypto.randomUUID(),
    { hash, cipher } = seal(code)
  const { data: invite } = await root.from("invitations").insert({ digest: hash, cipher, team_id: 1 }).select().single()
  const ids: string[] = []
  try {
    for (let n = 0; n < 2; n++) {
      const {
        data: { user },
      } = await root.auth.admin.createUser({ email: crypto.randomUUID() + "@example.test", email_confirm: true })
      ids.push(user!.id)
    }
    const results = await Promise.all(
      ids.map((actor_id) => root.rpc("mutate", { actor_id, op: "register", payload: { hash, first: "בדיקה", last: "מקומית" } })),
    )
    expect(results.map((x) => x.data)).toEqual(expect.arrayContaining([true, "invalid"]))
  } finally {
    await root.from("audit").delete().in("actor", ids)
    await root.from("invitations").delete().eq("id", invite.id)
    await root.from("profiles").delete().in("id", ids)
    await root.from("attempts").delete().in("actor", ids)
    for (const id of ids) await root.auth.admin.deleteUser(id)
  }
})
it("accepts direct private PDF uploads and denies non-admin uploads", async () => {
  expect((await post({ op: "upload" }, c, "files")).status).toBe(403)
  const { path, url } = await (await post({ op: "upload" }, a, "files")).json()
  const id = (await data(a)).work[0].id
  try {
    expect((await fetch(url, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: "%PDF-1.4\n%%EOF" })).ok).toBe(true)
    expect((await post({ op: "attach", path, name: "sample.pdf", id, kind: "work" }, a, "files")).ok).toBe(true)
    const download = await (await post({ op: "download", path }, c, "files")).json()
    expect((await fetch(download)).ok).toBe(true)
  } finally {
    await post({ op: "detach", path }, a, "files")
  }
})
it("creates tasks and assignments with one deadline per team and blocks cadet edits", async () => {
  for (const kind of ["task", "assignment"]) {
    const title = crypto.randomUUID(),
      draft = { op: "work", kind, title, description: "דוגמה", instructions: "הנחיות", url: "", due: new Date().toISOString() }
    expect((await post(draft, c)).status).toBe(403)
    expect((await post(draft, a)).ok).toBe(true)
    const admin = await data(a)
    const id = admin.work.find((x: { title: string }) => x.title === title).id
    try {
      expect(admin.deadlines.filter((x: { item_id: string }) => x.item_id === id)).toHaveLength(admin.teams.length)
      expect((await post({ ...draft, id, url: "javascript:alert(1)" }, a)).status).toBe(400)
    } finally {
      await root.from("history").delete().eq("item_id", id)
      await root.from("deadlines").delete().eq("item_id", id)
      await root.from("work_items").delete().eq("id", id)
    }
  }
})
it("course positions are informational and cannot change another cadet", async () => {
  const p = await data(c, "profile"),
    other = await data(m)
  const before = p.extra.selected.map((x: { position_id: number; scope: string }) => ({ position: x.position_id, scope: x.scope }))
  const edit = { op: "positions", values: [{ position: 2, scope: "company" }] }
  try {
    expect((await post({ ...edit, user: other.uid }, c)).status).toBe(403)
    expect((await post({ ...edit, user: p.uid }, c)).ok).toBe(true)
    expect((await data(c)).roles).toEqual([])
  } finally {
    await post({ ...edit, user: p.uid, values: before }, c)
  }
})
const calendar = (cookie: string, scope: string, op: string, fields: Record<string, unknown> = {}) => post({ op, scope, ...fields }, cookie, "calendar")
const connections = async (cookie: string) => (await fetch(origin + "/api/calendar", { headers: { cookie } })).json()
it("restricts calendar connections by role, organization and pending identity", async () => {
  const deputy = await login(3)
  expect((await connections(a)).connections).toHaveLength(26)
  expect((await connections(c)).connections).toEqual([])
  expect((await connections(m)).connections.map((x: { scope: string }) => x.scope)).toEqual(["team:1"])
  expect((await connections(deputy)).connections.map((x: { scope: string }) => x.scope)).toEqual(["company:1"])
  for (const [cookie, scope] of [
    [m, "team:2"],
    [deputy, "company:2"],
    [c, "team:1"],
    [m, "company:1"],
    [deputy, "team:1"],
  ]) {
    expect((await calendar(cookie, scope, "start")).status).toBe(403)
  }
  const options = await (await calendar(m, "team:1", "start")).json()
  expect(options.labels).toHaveLength(2)
  expect((await calendar(a, "team:1", "connect", { id: options.id, index: 0 })).ok).toBe(false)
})
it("syncs both scopes, replaces safely, rejects replay and disconnects independently", async (ctx) => {
  const deputy = await login(3)
  const slots = [
    [m, "team:1"],
    [deputy, "company:1"],
  ]
  for (const [cookie] of slots) if ((await connections(cookie)).connections[0].provider) ctx.skip()
  try {
    for (const [cookie, scope] of slots) {
      const { id } = await (await calendar(cookie, scope, "start")).json()
      const result = await calendar(cookie, scope, "connect", { id, index: 0 })
      expect(await result.json()).toBe(true)
      expect((await calendar(cookie, scope, "connect", { id, index: 0 })).ok).toBe(false)
    }
    const snapshot = await data(c)
    expect(new Set(snapshot.events.map((e: { source: string }) => e.source))).toEqual(new Set(["team:1", "company:1"]))
    expect((await calendar(m, "team:1", "sync")).ok).toBe(true)
    expect((await data(c)).events).toHaveLength(snapshot.events.length)
    const { id } = await (await calendar(m, "team:1", "start")).json()
    expect((await calendar(m, "team:1", "connect", { id, index: 1 })).ok).toBe(true)
    expect((await data(c)).events.some((e: { title: string }) => e.title === "למידה משותפת")).toBe(true)
    expect((await calendar(m, "team:1", "disconnect")).ok).toBe(true)
    expect((await data(c)).events.every((e: { source: string }) => e.source === "company:1")).toBe(true)
  } finally {
    for (const [cookie, scope] of slots) await calendar(cookie, scope, "disconnect")
  }
}, 30000)
it("keeps private week records inaccessible through privileged application sessions", async () => {
  const { uid } = await data(c)
  const entry = { owner: uid, date: "2098-05-02", revision: 0, kind: "day", body: crypto.randomUUID(), changes: [] }
  const read = async (cookie: string) => (await fetch(origin + "/api/week?date=" + entry.date, { headers: { cookie } })).json()
  expect((await post(entry, a, "week")).status).toBe(403)
  expect((await post(entry, c, "week")).ok).toBe(true)
  try {
    expect((await post({ ...entry, body: "outdated" }, c, "week")).status).toBe(409)
    expect((await read(c)).notes.some((r: { body: string }) => r.body === entry.body)).toBe(true)
    for (const cookie of [a, m, await login(3)]) expect(JSON.stringify(await read(cookie))).not.toContain(entry.body)
  } finally {
    await root.from("notes").delete().eq("owner_id", uid).eq("body", entry.body)
  }
})
it("follows current team deadlines and rejects edits to another member’s reminders", async () => {
  const snapshot = await data(c)
  const item = snapshot.work.find((w: { kind: string }) => w.kind === "assignment")
  const create = { op: "save", id: null, kind: "assignment", target: item.id, minutes: 20, instant: null }
  const id = await (await post(create, c, "reminders")).json()
  expect(typeof id).toBe("string")
  try {
    const list = async (cookie: string) => (await fetch(origin + "/api/reminders", { headers: { cookie } })).json()
    const own = (await list(c)).find((x: { id: string }) => x.id === id)
    expect(Date.parse(own.target_at) - Date.parse(own.fire_at)).toBe(1200000)
    expect(JSON.stringify(await list(a))).not.toContain(id)
    expect((await post({ ...create, id }, a, "reminders")).status).toBe(403)
    expect((await post({ op: "remove", id }, m, "reminders")).ok).toBe(false)
    const foreign = await root.from("events").select("id").eq("team_id", 2).limit(1).single()
    expect((await post({ ...create, kind: "event", target: foreign.data!.id }, c, "reminders")).ok).toBe(false)
  } finally {
    await root.from("reminders").delete().eq("id", id)
  }
})
it("enforces explicit visibility, targeting and revocation on the notice API", async (ctx) => {
  const { uid } = await data(m),
    destination = "team:1"
  const grant = { op: "grant", person: uid, destination, enabled: true }
  const existing = await root.from("publishers").select().eq("user_id", uid).eq("audience", destination)
  if (existing.data?.length) ctx.skip()
  const notice = { op: "publish", id: null, destination, title: crypto.randomUUID(), body: "בדיקה", important: true, visible: true }
  const feed = async () => (await fetch(origin + "/api/notices?mode=important", { headers: { cookie: c } })).text()
  expect((await post(grant, m, "notices")).status).toBe(403)
  expect((await post(notice, m, "notices")).status).toBe(403)
  try {
    expect((await post(grant, a, "notices")).ok).toBe(true)
    expect((await post({ ...notice, destination: "company:1" }, m, "notices")).status).toBe(403)
    const id = await (await post(notice, m, "notices")).json()
    expect(await feed()).toContain(notice.title)
    expect((await post({ ...notice, id, visible: false }, m, "notices")).ok).toBe(true)
    expect(await feed()).not.toContain(notice.title)
    await post({ ...grant, enabled: false }, a, "notices")
    expect((await post({ ...notice, id }, m, "notices")).status).toBe(403)
  } finally {
    await root.from("publishers").delete().eq("user_id", uid).eq("audience", destination)
    await root.from("announcements").delete().eq("title", notice.title)
  }
})
it("uploads gallery media directly to storage, verifies it, and keeps it private until approved", async () => {
  const print = () => crypto.randomUUID().replace(/-/g, "").repeat(2)
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array.from({ length: 60 }, (_, i) => i)])
  const meta = { name: "בדיקה.jpg", mime: "image/jpeg", size: jpeg.length, fingerprint: print(), day: local(new Date()), category: null, candidate: true }
  const file = (id: string, cookie: string, range?: string) => fetch(origin + "/api/media/file?id=" + id, { headers: { cookie, ...(range ? { range } : {}) } })
  const ids: string[] = []
  try {
    const started = await (await post({ op: "begin", file: meta }, c, "media")).json()
    ids.push(started.id)
    const session = origin + started.upload.url
    const put = (range: string, body?: Uint8Array<ArrayBuffer>) => fetch(session, { method: "PUT", headers: { "Content-Range": range }, body })
    // Interrupted after 10 bytes: the session reports what it holds and accepts the rest.
    const first = await put("bytes 0-9/" + jpeg.length, jpeg.slice(0, 10))
    expect([first.status, first.headers.get("range")]).toEqual([308, "bytes=0-9"])
    expect((await post({ op: "stored", id: started.id }, c, "media")).status).toBe(409)
    expect((await put("bytes 5-14/" + jpeg.length, jpeg.slice(5, 15))).headers.get("range")).toBe("bytes=0-9")
    expect((await put("bytes */" + jpeg.length)).headers.get("range")).toBe("bytes=0-9")
    expect((await fetch(session.replace(/key=[^&]+/, "key=" + "x".repeat(32)), { method: "PUT", headers: { "Content-Range": "bytes */1" } })).status).toBe(404)
    expect((await put("bytes 10-" + (jpeg.length - 1) + "/" + jpeg.length, jpeg.slice(10))).status).toBe(200)
    expect((await post({ op: "stored", id: started.id }, c, "media")).ok).toBe(true)
    expect((await post({ op: "derive", id: started.id }, m, "media")).status).toBe(404)
    const slots = await (await post({ op: "derive", id: started.id }, c, "media")).json()
    expect(slots.preview).toBeNull()
    const putThumb = (body: Uint8Array<ArrayBuffer>) =>
      fetch(slots.thumb, { method: "PUT", headers: { "Content-Type": "image/jpeg", "x-upsert": "true" }, body })
    await putThumb(new TextEncoder().encode("not a jpeg"))
    expect(await (await post({ op: "derived", id: started.id }, c, "media")).json()).toEqual({ thumb: false, preview: false })
    await putThumb(jpeg)
    expect(await (await post({ op: "derived", id: started.id }, c, "media")).json()).toEqual({ thumb: true, preview: false })
    const mine = await (await fetch(origin + "/api/media?mode=mine", { headers: { cookie: c } })).json()
    const thumbUrl = mine.items.find((x: { id: string }) => x.id === started.id).thumbUrl
    expect(new Uint8Array(await (await fetch(thumbUrl)).arrayBuffer())).toEqual(jpeg)
    expect((await file(started.id, m)).status).toBe(404)
    const own = await file(started.id, c)
    expect(own.status).toBe(200)
    expect(new Uint8Array(await own.arrayBuffer())).toEqual(jpeg)
    const part = await file(started.id, c, "bytes=2-5")
    expect(part.status).toBe(206)
    expect(part.headers.get("content-range")).toBe("bytes 2-5/" + jpeg.length)
    expect((await post({ op: "begin", file: meta }, c, "media")).status).toBe(409)
    expect((await post({ op: "moderate", id: started.id, status: "approved" }, c, "media")).status).toBe(403)
    const review = await (await fetch(origin + "/api/media?mode=review", { headers: { cookie: a } })).json()
    expect(review.items.some((x: { id: string }) => x.id === started.id)).toBe(true)
    expect(review.quota.limit).toBeGreaterThan(0)
    expect((await fetch(origin + "/api/media?mode=review", { headers: { cookie: c } })).status).toBe(403)
    expect((await post({ op: "moderate", id: started.id, status: "approved" }, a, "media")).ok).toBe(true)
    expect((await file(started.id, m)).status).toBe(200)
    const gallery = await (await fetch(origin + "/api/media", { headers: { cookie: m } })).json()
    expect(gallery.items.some((x: { id: string; candidate: boolean }) => x.id === started.id && x.candidate)).toBe(true)
    expect((await post({ op: "moderate", id: started.id, status: "removed" }, a, "media")).ok).toBe(true)
    expect((await file(started.id, c)).status).toBe(404)
    expect((await root.storage.from("media").list("uploads", { search: started.id })).data).toHaveLength(0)
    expect((await root.storage.from("thumbs").list("t", { search: started.id })).data).toHaveLength(0)

    const fake = { ...meta, mime: "image/png", name: "fake.png", fingerprint: print() }
    const spoof = await (await post({ op: "begin", file: fake }, c, "media")).json()
    ids.push(spoof.id)
    await fetch(origin + spoof.upload.url, { method: "PUT", headers: { "Content-Range": "bytes 0-" + (jpeg.length - 1) + "/" + jpeg.length }, body: jpeg })
    expect((await post({ op: "stored", id: spoof.id }, c, "media")).status).toBe(400)
    expect((await root.from("media_files").select("upload").eq("id", spoof.id).single()).data?.upload).toBe("failed")
    expect((await post({ op: "begin", file: { ...meta, mime: "application/pdf" } }, c, "media")).status).toBe(400)
    expect((await post({ op: "begin", file: { ...meta, size: 26214401, fingerprint: print() } }, c, "media")).status).toBe(400)
  } finally {
    await root.from("media_files").delete().in("id", ids)
    await root.storage.from("media").remove(ids.map((id) => "uploads/" + id))
    await root.storage.from("thumbs").remove(ids.map((id) => "t/" + id + ".jpg"))
  }
})
it("lets granted content managers publish validated learning files and tracks reads per user", async () => {
  const learning = async (cookie: string) => (await fetch(origin + "/api/learning", { headers: { cookie } })).json()
  const manager = (await data(m)).uid
  const ids: string[] = []
  const upload = async (bytes: Uint8Array<ArrayBuffer>, ext = "pdf") => {
    const slot = await (await post({ op: "upload", ext }, m, "learning")).json()
    expect((await fetch(slot.url, { method: "PUT", headers: { "Content-Type": slot.type }, body: bytes })).ok).toBe(true)
    return slot.path as string
  }
  const pdf = new TextEncoder().encode("%PDF-1.4\n%%EOF")
  const base = { id: null, package: null, week: 2, description: "", kind: "pdf", url: null, path: null, name: "סיכום.pdf", published: true }
  try {
    expect((await post({ op: "upload", ext: "pdf" }, m, "learning")).status).toBe(403)
    expect((await post({ op: "role", user: manager, role: "content", grant: true }, a)).ok).toBe(true)
    expect((await learning(m)).editor).toBe(true)
    const draft = await (await post({ op: "package", id: null, week: 2, title: "חבילת בדיקה", description: "", published: false }, m, "learning")).json()
    ids.push(draft)
    const fake = await upload(new TextEncoder().encode("not a pdf"))
    expect((await post({ ...base, op: "resource", title: "מזויף", path: fake }, m, "learning")).status).toBe(400)
    const inside = await (await post({ ...base, op: "resource", package: draft, title: "בתוך טיוטה", path: await upload(pdf) }, m, "learning")).json()
    ids.push(inside)
    const open = await (await post({ ...base, op: "resource", title: "פתוח", kind: "link", url: "https://example.test/x", name: null }, m, "learning")).json()
    ids.push(open)
    const cadet = await learning(c)
    expect(cadet.editor).toBe(false)
    expect(cadet.resources.some((r: { id: string }) => r.id === inside)).toBe(false)
    expect(cadet.resources.find((r: { id: string }) => r.id === open)).toMatchObject({ title: "פתוח", url: "https://example.test/x" })
    expect((await post({ op: "open", id: inside }, c, "learning")).status).toBe(404)
    expect((await post({ op: "package", id: draft, week: 2, title: "חבילת בדיקה", description: "", published: true }, m, "learning")).ok).toBe(true)
    const link = await (await post({ op: "open", id: inside }, c, "learning")).json()
    expect(await (await fetch(link)).text()).toBe("%PDF-1.4\n%%EOF")
    expect((await post({ op: "read", id: inside, done: true }, c, "learning")).ok).toBe(true)
    expect((await learning(c)).reads).toContain(inside)
    expect((await learning(m)).reads).not.toContain(inside)
    expect((await post({ op: "read", id: inside, done: false }, c, "learning")).ok).toBe(true)
    expect((await learning(c)).reads).not.toContain(inside)
    expect((await post({ op: "delete", id: open }, c, "learning")).status).toBe(403)
    const stored = (await root.from("learning_resources").select("path").eq("id", inside).single()).data!.path!
    expect((await post({ op: "delete", id: inside }, m, "learning")).ok).toBe(true)
    expect((await root.storage.from("learning").list("files", { search: stored.slice(6) })).data).toHaveLength(0)
  } finally {
    await post({ op: "role", user: manager, role: "content", grant: false }, a)
    const left = (await root.from("learning_resources").select("path").in("id", ids)).data?.flatMap((r) => (r.path ? [r.path] : [])) ?? []
    if (left.length) await root.storage.from("learning").remove(left)
    await root.from("learning_resources").delete().in("id", ids)
    await root.from("knowledge_packages").delete().in("id", ids)
  }
})
it("protects scheduled job routes with the cron secret", async () => {
  const call = (auth?: string) => fetch(origin + "/api/jobs/drive-cleanup", { method: "POST", headers: auth ? { authorization: auth } : {} })
  expect((await call()).status).toBe(401)
  expect((await call("Bearer " + "0".repeat(64))).status).toBe(401)
  expect((await fetch(origin + "/api/jobs/drive-cleanup", { headers: { cookie: a } })).status).toBe(405)
  expect(await (await call("Bearer " + process.env.CRON_SECRET)).json()).toEqual({ skipped: "mock" })
})
it("delivers due reminders once by Web Push, drops revoked devices and refuses unknown push services", async () => {
  const { createServer } = await import("node:http")
  const { createECDH, randomBytes } = await import("node:crypto")
  const hits: { path: string; headers: Record<string, unknown>; size: number }[] = []
  let reply = 201
  const service = createServer((req, res) => {
    let size = 0
    req.on("data", (c: Buffer) => (size += c.length))
    req.on("end", () => {
      hits.push({ path: req.url!, headers: req.headers, size })
      res.writeHead(reply).end()
    })
  })
  await new Promise<void>((r) => service.listen(0, "127.0.0.1", r))
  const port = (service.address() as { port: number }).port
  const ecdh = createECDH("prime256v1")
  ecdh.generateKeys()
  const device = (id: string) => ({
    endpoint: `http://127.0.0.1:${port}/push/${id}`,
    keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") },
  })
  const cadet = (await data(c)).uid
  const job = async () =>
    (await fetch(origin + "/api/jobs/reminders", { method: "POST", headers: { authorization: "Bearer " + process.env.CRON_SECRET } })).json()
  const task = (await root.from("deadlines").select("item_id,work_items!inner(kind)").eq("team_id", 1).eq("work_items.kind", "task").limit(1).single()).data!
  const ids: string[] = []
  try {
    expect((await fetch(origin + "/api/push", { headers: { cookie: c } }).then((r) => r.json())).key).toMatch(/^[A-Za-z0-9_-]{80,}$/)
    expect((await post({ op: "subscribe", subscription: { ...device("x"), endpoint: "https://evil.example/push" } }, c, "push")).status).toBe(400)
    expect((await post({ op: "subscribe", subscription: device("one") }, c, "push")).ok).toBe(true)
    const add = async () => {
      const r = (
        await root
          .from("reminders")
          .insert({ owner_id: cadet, kind: "task", item_id: task.item_id, fixed_at: new Date(Date.now() - 60000).toISOString() })
          .select("id")
          .single()
      ).data!
      ids.push(r.id)
    }
    await add()
    expect(await job()).toMatchObject({ reminders: 1, sent: 1, dropped: 0 })
    expect(hits[0]).toMatchObject({ path: "/push/one", headers: { "content-encoding": "aes128gcm", ttl: "600", urgency: "high" } })
    expect(String(hits[0].headers.authorization)).toMatch(/^vapid t=.+, k=.+$/)
    expect(hits[0].size).toBeGreaterThan(100)
    expect(await job()).toMatchObject({ reminders: 0, sent: 0 })
    reply = 410
    await add()
    expect(await job()).toMatchObject({ reminders: 1, sent: 0, dropped: 1 })
    expect((await root.from("push_subscriptions").select("id").eq("user_id", cadet)).data).toHaveLength(0)
  } finally {
    service.close()
    await root.from("reminders").delete().in("id", ids)
    await root.from("push_subscriptions").delete().eq("user_id", cadet)
  }
})
