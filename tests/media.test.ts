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
