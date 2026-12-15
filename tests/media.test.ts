import { it, expect } from "vitest"
import { GoogleDrive, type DriveState } from "../src/modules/media/drive"
import { signature, StoreError } from "../src/modules/media/store"
function drive(responses: ((url: string, init: RequestInit) => Response)[]) {
  const calls: { url: string; init: RequestInit }[] = []
  const folders = new Map<string, string>()
  let refreshed = 0
  const state: DriveState = {
    root: "root",
    token: async () => ({ access: refreshed ? "fresh" : "stale", refresh: "r", expires: Date.now() + 3600000 }),
    refresh: async (t) => (refreshed++, { ...t, access: "fresh" }),
    folder: async (p) => folders.get(p) ?? null,
    remember: async (p, id) => void folders.set(p, id),
  }
  const http = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return responses.shift()!(url, init)
  }) as typeof fetch
  return { store: new GoogleDrive(state, "https://matzpen.example", http), calls, folders, refreshed: () => refreshed }
}
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
it("creates the week/company/team folders once and opens an origin-bound resumable session", async () => {
  const { store, calls, folders } = drive([
    () => json({ files: [] }),
    () => json({ id: "w" }),
    () => json({ files: [{ id: "c" }] }),
    () => json({ files: [] }),
    () => json({ id: "t" }),
    () => new Response(null, { headers: { location: "https://www.googleapis.com/upload/drive/v3/files?upload_id=x" } }),
  ])
  const upload = await store.begin({ id: "u1", name: "a.mp4", mime: "video/mp4", size: 99, folder: ["Week 03", "ארבל", "צוות 4"] })
  expect(upload).toEqual({ url: "https://www.googleapis.com/upload/drive/v3/files?upload_id=x", method: "PUT", headers: { "Content-Type": "video/mp4" } })
  expect([...folders.values()]).toEqual(["w", "c", "t"])
  const session = calls.at(-1)!
  expect((session.init.headers as Record<string, string>).Origin).toBe("https://matzpen.example")
  expect((session.init.headers as Record<string, string>)["X-Upload-Content-Length"]).toBe("99")
  expect(JSON.parse(String(session.init.body))).toEqual({ name: "a.mp4", parents: ["t"], appProperties: { matzpen: "u1" } })
  expect(calls.filter((c) => c.init.method === "POST" && c.url.includes("/drive/v3/files?fields=id"))).toHaveLength(2)
  const again = drive([() => new Response(null, { headers: { location: "https://www.googleapis.com/upload/x" } })])
  for (const [k, v] of folders) await again.store["state"].remember(k, v)
  await again.store.begin({ id: "u2", name: "b.jpg", mime: "image/jpeg", size: 1, folder: ["Week 03", "ארבל", "צוות 4"] })
  expect(again.calls).toHaveLength(1)
})
it("confirms uploads by the server-assigned id and refreshes an expired token once", async () => {
  const { store, calls, refreshed } = drive([
    () => new Response(null, { status: 401 }),
    () => json({ files: [{ id: "f", size: "12", mimeType: "image/png" }] }),
  ])
  expect(await store.confirm("u1")).toEqual({ id: "f", size: 12, mime: "image/png" })
  expect(refreshed()).toBe(1)
  expect(new URL(calls[1].url).searchParams.get("q")).toContain("appProperties has { key='matzpen' and value='u1' }")
  expect((calls[1].init.headers as Record<string, string>).Authorization).toBe("Bearer fresh")
  const twice = drive([() => new Response(null, { status: 401 }), () => new Response(null, { status: 401 })])
  await expect(twice.store.quota()).rejects.toEqual(new StoreError("reauth"))
  const ambiguous = drive([
    () =>
      json({
        files: [
          { id: "a", size: "1", mimeType: "x" },
          { id: "b", size: "1", mimeType: "x" },
        ],
      }),
  ])
  expect(await ambiguous.store.confirm("u1")).toBeNull()
})
it("treats deleting a missing Drive file as done and reports quota", async () => {
  const { store } = drive([() => new Response(null, { status: 404 }), () => json({ storageQuota: { usage: "10", limit: "100" } })])
  await expect(store.remove("gone")).resolves.toBeUndefined()
  expect(await store.quota()).toEqual({ used: 10, limit: 100 })
})
it("recognizes media by content, not by name", () => {
  const b = (...v: number[]) => new Uint8Array([...v, ...Array(16).fill(0)])
  const iso = (box: string) => new Uint8Array([0, 0, 0, 24, ...[...box].map((c) => c.charCodeAt(0)), 0, 0, 0, 0])
  expect(signature("image/jpeg", b(0xff, 0xd8, 0xff))).toBe(true)
  expect(signature("image/png", b(0x89, 0x50, 0x4e, 0x47))).toBe(true)
  expect(signature("image/png", b(0xff, 0xd8, 0xff))).toBe(false)
  expect(signature("video/mp4", iso("ftyp"))).toBe(true)
  expect(signature("video/quicktime", iso("moov"))).toBe(true)
  expect(signature("video/webm", b(0x1a, 0x45, 0xdf, 0xa3))).toBe(true)
  expect(signature("video/mp4", b(0x25, 0x50, 0x44, 0x46))).toBe(false)
})
import { upload, status, received, UploadError, type Transport } from "../src/modules/media/resumable"
/** A Google-style resumable endpoint that can drop requests or keep only part of a chunk. */
function server(size: number, opts: { failAt?: number[]; keep?: number } = {}) {
  let held = 0,
    calls = 0
  const log: string[] = []
  const send: Transport = async (_url, headers, body, progress) => {
    calls++
    const range = headers["Content-Range"]
    log.push(range)
    if (opts.failAt?.includes(calls)) throw new UploadError("network")
    if (range.startsWith("bytes */")) return held === size ? { status: 200, range: null } : { status: 308, range: held ? "bytes=0-" + (held - 1) : null }
    const [, a, b] = range.match(/^bytes (\d+)-(\d+)\//)!.map(Number)
    if (a !== held) return { status: 308, range: held ? "bytes=0-" + (held - 1) : null }
    progress(body!.size)
    held = Math.min(b + 1, a + (opts.keep ?? Infinity))
    return held === size ? { status: 201, range: null } : { status: 308, range: "bytes=0-" + (held - 1) }
  }
  return { send, log, held: () => held }
}
const blob = (n: number) => new Blob([new Uint8Array(n)])
it("uploads in chunks and reports monotonic progress", async () => {
  const s = server(1000),
    seen: number[] = []
  await upload("u", blob(1000), s.send, (p) => seen.push(p), 0, 256)
  expect(s.log).toEqual(["bytes 0-255/1000", "bytes 256-511/1000", "bytes 512-767/1000", "bytes 768-999/1000"])
  expect(seen.at(-1)).toBe(1)
  expect(seen).toEqual([...seen].sort((a, b) => a - b))
})
it("resumes an interrupted upload from the bytes the server confirmed", async () => {
  const s = server(1000, { failAt: [3] })
  await expect(upload("u", blob(1000), s.send, () => undefined, 0, 256)).rejects.toEqual(new UploadError("network"))
  expect(s.held()).toBe(512)
  const from = await status("u", 1000, s.send)
  expect(from).toBe(512)
  await upload("u", blob(1000), s.send, () => undefined, from, 256)
  expect(s.log.slice(-3)).toEqual(["bytes */1000", "bytes 512-767/1000", "bytes 768-999/1000"])
})
it("continues from a partial acknowledgement and recognizes a finished upload", async () => {
  const s = server(600, { keep: 100 })
  await upload("u", blob(600), s.send, () => undefined, 0, 256)
  expect(s.log.slice(0, 3)).toEqual(["bytes 0-255/600", "bytes 100-355/600", "bytes 200-455/600"])
  expect(await status("u", 600, s.send)).toBe(600)
  expect(received({ status: 308, range: null })).toBe(0)
})
it("treats a missing session as expired so the client starts over", async () => {
  const gone: Transport = async () => ({ status: 404, range: null })
  await expect(status("u", 10, gone)).rejects.toEqual(new UploadError("expired"))
  await expect(upload("u", blob(10), gone, () => undefined)).rejects.toEqual(new UploadError("expired"))
})
import { orphans } from "../src/modules/jobs/drive"
it("deletes only Drive files that no live record or folder uses", async () => {
  expect(orphans(["a", "b", "root", "w", "c"], ["b"], ["w", "root"])).toEqual(["a", "c"])
  const { store, calls } = drive([() => json({ files: [{ id: "x" }], nextPageToken: "n" })])
  expect(await store.owned(new Date("2026-12-13T00:00:00Z"), "p")).toEqual({ ids: ["x"], next: "n" })
  const q = new URL(calls[0].url).searchParams
  expect(q.get("q")).toBe("mimeType!='application/vnd.google-apps.folder' and trashed=false and createdTime<'2026-12-13T00:00:00.000Z'")
  expect(q.get("pageToken")).toBe("p")
})
import { allowed } from "../src/modules/push"
it("sends push only to known browser push services", () => {
  expect(allowed("https://fcm.googleapis.com/fcm/send/abc", false)).toBe(true)
  expect(allowed("https://web.push.apple.com/QH", false)).toBe(true)
  expect(allowed("https://updates.push.services.mozilla.com/wpush/v2/x", false)).toBe(true)
  expect(allowed("https://db5p.notify.windows.com/w/?token=x", false)).toBe(true)
  expect(allowed("http://fcm.googleapis.com/x", false)).toBe(false)
  expect(allowed("https://fcm.googleapis.com:8443/x", false)).toBe(false)
  expect(allowed("https://evilpush.apple.com.example/x", false)).toBe(false)
  expect(allowed("http://127.0.0.1:9/x", false)).toBe(false)
  expect(allowed("http://127.0.0.1:9/x", true)).toBe(true)
  expect(allowed("http://169.254.169.254/latest", true)).toBe(false)
})
