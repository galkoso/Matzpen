// Local emulation of Google's resumable upload sessions. Used only with the local demo store.
import { mkdir, readFile, writeFile, stat, appendFile, rm } from "node:fs/promises"
import { createReadStream } from "node:fs"
import { Readable } from "node:stream"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { randomBytes, timingSafeEqual } from "node:crypto"
type Session = { id: string; key: string; mime: string; size: number; expires: number }
const dir = join(tmpdir(), "matzpen-uploads")
const file = (id: string, ext: string) => join(dir, id.replace(/[^a-f0-9-]/g, "") + ext)
export async function open(id: string, mime: string, size: number) {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const key = randomBytes(24).toString("base64url")
  await writeFile(file(id, ".json"), JSON.stringify({ id, key, mime, size, expires: Date.now() + 7 * 86400000 } satisfies Session), { mode: 0o600 })
  await rm(file(id, ".part"), { force: true })
  return "/api/media/session?" + new URLSearchParams({ id, key })
}
async function load(id: string, key: string) {
  try {
    const s = JSON.parse(await readFile(file(id, ".json"), "utf8")) as Session
    const a = Buffer.from(s.key),
      b = Buffer.from(key)
    return a.length === b.length && timingSafeEqual(a, b) && s.expires > Date.now() ? s : null
  } catch {
    return null
  }
}
const have = async (id: string) => (await stat(file(id, ".part")).catch(() => null))?.size ?? 0
const partial = (n: number) => new Response(null, { status: 308, headers: n ? { Range: "bytes=0-" + (n - 1) } : {} })
/** Handles one PUT the same way Google's resumable endpoint does: status queries, chunks and completion. */
export async function receive(req: Request, id: string, key: string, publish: (s: Session, body: ReadableStream) => Promise<void>) {
  const s = await load(id, key)
  if (!s) return new Response(null, { status: 404 })
  const range = req.headers.get("content-range") ?? ""
  const query = range.match(/^bytes \*\/(\d+)$/)
  const chunk = range.match(/^bytes (\d+)-(\d+)\/(\d+)$/)
  if (query) return Number(query[1]) === s.size ? partial(await have(id)) : new Response(null, { status: 400 })
  if (!chunk || Number(chunk[3]) !== s.size) return new Response(null, { status: 400 })
  const [start, end] = [Number(chunk[1]), Number(chunk[2])]
  const held = await have(id)
  // Like Google, report what is held when a chunk does not continue it.
  if (start !== held) return partial(held)
  const body = Buffer.from(await req.arrayBuffer())
  if (body.length !== end - start + 1 || end >= s.size) return new Response(null, { status: 400 })
  await appendFile(file(id, ".part"), body, { mode: 0o600 })
  if (end + 1 < s.size) return partial(end + 1)
  await publish(s, Readable.toWeb(createReadStream(file(id, ".part"))) as ReadableStream)
  await rm(file(id, ".part"), { force: true })
  await rm(file(id, ".json"), { force: true })
  return Response.json({ id }, { status: 200 })
}
