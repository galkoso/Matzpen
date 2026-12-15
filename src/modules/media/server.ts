import { randomBytes, createHash } from "node:crypto"
import { z } from "zod"
import { Failure, privileged, demo, identity, type DB } from "@/lib/server"
import { Google, CalendarError, type Token } from "../../../supabase/functions/_shared/calendar"
import type { Json } from "@/types/db"
import { GoogleDrive } from "./drive"
import { LocalStore } from "./local"
import { StoreError, signature, TYPES, LIMITS, type MediaStore } from "./store"
const keys = () => ({ client: process.env.DRIVE_CLIENT_ID || "", secret: process.env.DRIVE_CLIENT_SECRET || "" })
const callback = () => process.env.APP_URL + "/api/drive/callback"
/** "mock" locally, "google" once configured, "off" otherwise. */
export const mode = () => (demo() ? "mock" : keys().client && keys().secret && process.env.DRIVE_ENABLED === "true" ? "google" : "off")
const RESERVE = 512 * 1024 ** 2
type Job = (op: string, args?: Record<string, unknown>) => Promise<unknown>
export function job(actor_id: string): Job {
  const db = privileged()
  return async (op, args = {}) => {
    const { data, error } = await db.rpc("media_job", { actor_id, op, args: args as Json })
    if (error?.code === "42501") throw new Failure(403)
    if (error?.code === "P0002" || error?.code === "P0003") throw new Failure(404, "הקובץ לא נמצא")
    if (error?.code === "23505") throw new Failure(409, "הפריט כבר קיים")
    if (error) throw new Failure(400, "בדקו את פרטי הקובץ ונסו שוב")
    return data
  }
}
export async function actor(db: DB) {
  const id = await identity(db)
  if (!id) throw new Failure(401)
  return id
}
type DriveRow = { provider: "google" | "mock" | null; root: string | null; token: Token | null }
/** Builds the store for a provider. Stored files keep the provider they were written to. */
export async function storeFor(run: Job, provider: "google" | "mock"): Promise<MediaStore> {
  if (provider === "mock") {
    if (mode() !== "mock") throw new Failure(503, "אחסון ההדגמה זמין רק בסביבה המקומית")
    return new LocalStore(privileged(), async () => ((await run("usage")) as { used: number }).used)
  }
  const drive = (await run("drive_token")) as DriveRow
  if (drive.provider !== "google" || !drive.token || !drive.root) throw new Failure(503, "Google Drive אינו מחובר. פנו למנהל המערכת")
  let current = drive.token
  const google = new Google(keys())
  return new GoogleDrive(
    {
      root: drive.root,
      token: async () => {
        if (current.expires < Date.now() + 90000) current = await refresh(run, google, current)
        return current
      },
      refresh: async (stale) => (current = await refresh(run, google, stale)),
      folder: async (path) => (await run("folder", { path })) as string | null,
      remember: async (path, remote) => void (await run("folder", { path, remote })),
    },
    process.env.APP_URL!,
  )
}
async function refresh(run: Job, google: Google, token: Token) {
  try {
    const next = await google.refresh(token)
    await run("drive_refresh", { token: next })
    return next
  } catch (e) {
    if (e instanceof CalendarError && e.code === "reauth") await run("drive_problem", { problem: "reauth" })
    throw new Failure(503, "נדרש חיבור מחדש של Google Drive")
  }
}
export const active = () => (mode() === "off" ? null : (mode() as "google" | "mock"))
export const fileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .regex(/^[^/\\]+$/),
    mime: z.enum(TYPES),
    size: z.number().int().positive(),
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    day: z.iso.date(),
    category: z.number().int().positive().nullable(),
    candidate: z.boolean(),
  })
  .strict()
  .refine((f) => f.size <= (f.mime.startsWith("video/") ? LIMITS.video : LIMITS.image), "הקובץ גדול מדי")
type Begun = { id?: string; duplicate?: boolean; limited?: boolean; week: number; company: string; team: string; name: string; mime: string; size: number }
export async function begin(db: DB, input: unknown) {
  const file = fileSchema.parse(input),
    provider = active()
  if (!provider) throw new Failure(503, "העלאת מדיה אינה מוגדרת בסביבה זו")
  const run = job(await actor(db))
  const store = await storeFor(run, provider)
  // Capacity is checked against the provider before any bytes move.
  const quota = await store.quota().catch(() => {
    throw new Failure(503, "לא ניתן לבדוק את נפח האחסון. נסו שוב")
  })
  if (quota.limit !== null && quota.used + file.size > quota.limit - RESERVE) throw new Failure(507, "אין מספיק מקום באחסון. פנו למנהל המערכת")
  const row = (await run("begin", { ...file, provider })) as Begun
  if (row.duplicate) throw new Failure(409, "הקובץ כבר הועלה")
  if (row.limited) throw new Failure(429, "הגעתם למגבלת ההעלאות היומית")
  const folder = ["Week " + String(row.week).padStart(2, "0"), row.company, row.team]
  try {
    return { id: row.id, upload: await store.begin({ id: row.id!, name: row.name, mime: row.mime, size: row.size, folder }) }
  } catch (e) {
    await run("failed", { id: row.id })
    throw e instanceof StoreError ? new Failure(503, "האחסון אינו זמין כרגע. נסו שוב") : e
  }
}
export async function complete(db: DB, id: string) {
  const run = job(await actor(db))
  const row = (await db.from("media_files").select("id,mime,size,provider,upload").eq("id", id).maybeSingle()).data
  if (!row) throw new Failure(404, "הקובץ לא נמצא")
  if (row.upload === "stored") return true
  const store = await storeFor(run, row.provider as "google" | "mock")
  const remote = await store.confirm(id)
  if (!remote) throw new Failure(409, "ההעלאה לא הושלמה. נסו שוב")
  const head = new Uint8Array(await (await store.read(remote.id, "bytes=0-15")).arrayBuffer())
  if (remote.size !== row.size || remote.mime !== row.mime || !signature(row.mime, head)) {
    await store.remove(remote.id)
    await run("failed", { id })
    throw new Failure(400, "תוכן הקובץ אינו תואם לסוג שלו")
  }
  return run("stored", { id, remote: remote.id })
}
export async function moderate(db: DB, id: string, status: "approved" | "rejected" | "removed") {
  const run = job(await actor(db))
  const { provider, remote } = (await run("moderate", { id, status })) as { provider: "google" | "mock"; remote: string }
  if (status === "removed")
    try {
      await thumbs().remove(derivatives(id))
      await (await storeFor(run, provider)).remove(remote)
    } catch {
      // The record is already removed from the gallery. Log for manual cleanup without provider details.
      console.warn(JSON.stringify({ event: "media_remove_failed", id }))
    }
  return true
}
/** Device-made JPEG derivatives live in a private bucket at fixed paths. */
const thumbs = () => privileged().storage.from("thumbs")
const derivatives = (id: string) => ["t/" + id + ".jpg", "p/" + id + ".jpg"]
const HEIF = ["image/heic", "image/heif"]
/** Upload slots for the uploader's own thumbnail and, for HEIC/HEIF, a full-size JPEG preview. */
export async function derive(db: DB, id: string) {
  await actor(db)
  const row = (await db.from("media_files").select("mime,upload,uploader").eq("id", id).maybeSingle()).data
  if (!row || row.upload !== "stored" || row.uploader !== (await identity(db))) throw new Failure(404, "הקובץ לא נמצא")
  const [t, p] = derivatives(id)
  const slot = async (path: string) => {
    const { data, error } = await thumbs().createSignedUploadUrl(path, { upsert: true })
    if (error) throw new Failure(503, "האחסון אינו זמין כרגע")
    return data.signedUrl
  }
  return { thumb: await slot(t), preview: HEIF.includes(row.mime) ? await slot(p) : null }
}
/** Accepts only small, real JPEG files before linking them to the record. */
export async function derived(db: DB, id: string) {
  const uid = await actor(db)
  const ok = async (path: string) => {
    const { data } = await thumbs().download(path)
    if (!data) return false
    const head = new Uint8Array(await data.slice(0, 3).arrayBuffer())
    if (data.size <= 2097152 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return true
    await thumbs().remove([path])
    return false
  }
  const [t, p] = derivatives(id)
  const [thumb, preview] = await Promise.all([ok(t), ok(p)])
  const { error } = await privileged().rpc("media_derived", { actor_id: uid, item: id, has_thumb: thumb, has_preview: preview })
  if (error) throw new Failure(403)
  return { thumb, preview }
}
/** Signed links for derivatives the caller is allowed to see. Rows come from an RLS-filtered query. */
export async function links(items: { id: string; thumb: boolean; preview: boolean }[]) {
  const paths = items.flatMap((i) => [...(i.thumb ? ["t/" + i.id + ".jpg"] : []), ...(i.preview ? ["p/" + i.id + ".jpg"] : [])])
  if (!paths.length) return items.map((i) => ({ ...i, thumbUrl: null, previewUrl: null }))
  const { data } = await thumbs().createSignedUrls(paths, 3600)
  const url = new Map((data ?? []).map((x) => [x.path, x.signedUrl]))
  return items.map((i) => ({ ...i, thumbUrl: url.get("t/" + i.id + ".jpg") ?? null, previewUrl: url.get("p/" + i.id + ".jpg") ?? null }))
}
/** Streams media through the API so Drive links and tokens never reach the browser. */
const CHUNK = 4 * 1024 * 1024
export async function stream(db: DB, id: string, range: string | null) {
  const run = job(await actor(db))
  const row = (await db.from("media_files").select("mime,size,provider,remote_id,upload").eq("id", id).maybeSingle()).data
  if (!row?.remote_id || row.upload !== "stored") throw new Failure(404, "הקובץ לא נמצא")
  const store = await storeFor(run, row.provider as "google" | "mock")
  // Serverless responses are bounded, so large files are served in byte ranges.
  const [, a, b] = range?.match(/^bytes=(\d+)-(\d*)$/) ?? []
  const start = a ? Number(a) : 0
  if (start >= row.size) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + row.size } })
  const end = Math.min(row.size - 1, b ? Number(b) : row.size - 1, start + CHUNK - 1)
  const partial = start > 0 || end < row.size - 1
  const res = await store.read(row.remote_id, partial ? `bytes=${start}-${end}` : null)
  return new Response(res.body, {
    status: partial ? 206 : 200,
    headers: {
      "Content-Type": row.mime,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
      ...(partial ? { "Content-Range": `bytes ${start}-${end}/${row.size}` } : {}),
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
export async function startDrive(db: DB) {
  const run = job(await actor(db))
  if (mode() !== "google") throw new Failure(503, "חיבור Google Drive אינו מוגדר בסביבה זו")
  const verifier = randomBytes(48).toString("base64url")
  const id = (await run("drive_pending", { verifier })) as string
  const params = new URLSearchParams({
    response_type: "code",
    client_id: keys().client,
    redirect_uri: callback(),
    access_type: "offline",
    prompt: "consent",
    state: id,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    // Minimum scope: only files and folders this app creates.
    scope: "https://www.googleapis.com/auth/drive.file",
  })
  return { url: "https://accounts.google.com/o/oauth2/v2/auth?" + params }
}
export async function finishDrive(db: DB, q: URLSearchParams) {
  if (mode() !== "google" || !q.get("code")) throw new Failure(403)
  const run = job(await actor(db))
  const { verifier } = (await run("drive_take", { id: z.uuid().parse(q.get("state")) })) as { verifier: string }
  const token = await new Google(keys()).exchange(q.get("code")!, verifier, callback())
  const { label, root } = await GoogleDrive.setup(token.access)
  await run("drive_connect", { provider: "google", label, root, token })
}
export async function overview(db: DB) {
  const run = job(await actor(db))
  const status = (await run("drive_status")) as Record<string, unknown>
  const usage = (await run("usage")) as { used: number; pending: number }
  const provider = active()
  let quota = null
  try {
    if (provider) quota = await (await storeFor(run, provider)).quota()
  } catch {
    quota = null
  }
  return { mode: mode(), drive: provider === "mock" ? { provider: "mock", label: "אחסון הדגמה מקומי" } : status, usage, quota }
}
