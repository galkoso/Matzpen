import { z } from "zod"
import { handle, rows, privileged, identity, Failure, type DB } from "@/lib/server"
const text = (max: number) => z.string().trim().max(max)
const incoming = z.string().regex(/^incoming\/[a-f0-9-]{36}\.(pdf|pptx|ppt|docx)$/)
const action = z.discriminatedUnion("op", [
  z.object({ op: z.literal("read"), id: z.uuid(), done: z.boolean() }),
  z.object({ op: z.literal("open"), id: z.uuid() }),
  z.object({ op: z.literal("upload"), ext: z.enum(["pdf", "pptx", "ppt", "docx"]) }),
  z.object({
    op: z.literal("package"),
    id: z.uuid().nullable(),
    week: z.number().int().min(1).max(99),
    title: text(160).min(1),
    description: text(4000),
    published: z.boolean(),
  }),
  z.object({
    op: z.literal("resource"),
    id: z.uuid().nullable(),
    package: z.uuid().nullable(),
    week: z.number().int().min(1).max(99),
    title: text(160).min(1),
    description: text(4000),
    kind: z.enum(["pdf", "presentation", "link", "reading"]),
    url: z
      .url({ protocol: /^https?$/ })
      .max(2048)
      .nullable(),
    path: incoming.nullable(),
    name: z
      .string()
      .max(160)
      .regex(/^[^/\\]+$/)
      .nullable(),
    published: z.boolean(),
  }),
  z.object({ op: z.literal("delete"), id: z.uuid() }),
])
const MAX = 26214400
const bucket = () => privileged().storage.from("learning")
const types: Record<string, string> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ppt: "application/vnd.ms-powerpoint",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
async function editor(db: DB) {
  const uid = await identity(db)
  if (!uid) throw new Failure(401)
  const { data } = await db.from("user_roles").select("role").eq("user_id", uid).in("role", ["admin", "content"])
  return !!data?.length
}
/** Validates an uploaded document by content, then moves it out of the client-writable prefix. */
async function accept(path: string) {
  const ext = path.split(".").pop()!
  const file = (await bucket().download(path)).data
  if (!file) throw new Failure(400, "הקובץ לא הועלה. נסו שוב")
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  const ok =
    file.size <= MAX &&
    (ext === "pdf"
      ? String.fromCharCode(...head.slice(0, 5)) === "%PDF-"
      : ext === "ppt"
        ? head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0
        : head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04)
  if (!ok) {
    await bucket().remove([path])
    throw new Failure(400, "סוג הקובץ אינו נתמך או שהקובץ פגום")
  }
  const target = path.replace(/^incoming\//, "files/")
  if ((await bucket().move(path, target)).error) throw new Failure(503, "שמירת הקובץ נכשלה. נסו שוב")
  return target
}
export function GET(req: Request) {
  return handle(req, async (db) => {
    const uid = await identity(db)
    if (!uid) throw new Failure(401)
    const [packages, resources, reads, edit] = await Promise.all([
      db.from("knowledge_packages").select().order("week").order("title"),
      db.from("learning_resources").select("id,package_id,week,title,description,kind,url,file_name,size,published,updated_at").order("week").order("title"),
      db.from("learning_resource_reads").select("resource_id"),
      editor(db),
    ])
    return { packages: rows(packages), resources: rows(resources), reads: rows(reads).map((r) => r.resource_id), editor: edit }
  })
}
export function POST(req: Request) {
  return handle(req, async (db) => {
    const a = action.parse(await req.json())
    if (a.op === "read") {
      const r = await db.rpc("mark_read", { resource: a.id, done: a.done })
      if (r.error) throw new Failure(403)
      return r.data
    }
    if (a.op === "open") {
      // RLS decides visibility. The signed link lasts one minute.
      const r = (await db.from("learning_resources").select("path,file_name,url").eq("id", a.id).maybeSingle()).data
      if (!r) throw new Failure(404, "החומר לא נמצא")
      if (r.url) return r.url
      return rows(await bucket().createSignedUrl(r.path!, 60, { download: r.file_name! })).signedUrl
    }
    if (!(await editor(db))) throw new Failure(403)
    if (a.op === "upload") {
      const path = "incoming/" + crypto.randomUUID() + "." + a.ext
      return { path, url: rows(await bucket().createSignedUploadUrl(path)).signedUrl, type: types[a.ext] }
    }
    if (a.op === "package") {
      const r = await db.rpc("save_package", { package: a.id!, week_no: a.week, heading: a.title, summary: a.description, shown: a.published })
      if (r.error) throw new Failure(403)
      return r.data
    }
    if (a.op === "delete") {
      const r = await db.rpc("delete_learning", { item: a.id })
      if (r.error) throw new Failure(r.error.code === "P0002" ? 404 : 403)
      if (r.data) await bucket().remove([r.data])
      return true
    }
    if (!a.url === !a.path && !(a.id && !a.url && !a.path)) throw new Failure(400, "יש לצרף קובץ או קישור")
    const previous = a.id ? (await db.from("learning_resources").select("path").eq("id", a.id).maybeSingle()).data?.path : null
    const path = a.path ? await accept(a.path) : null
    const r = await db.rpc("save_resource", {
      resource: a.id!,
      package: a.package!,
      week_no: a.week,
      heading: a.title,
      summary: a.description,
      resource_kind: a.kind,
      link: a.url!,
      file_path: path!,
      original: (path ? a.name || "material." + path.split(".").pop() : null)!,
      shown: a.published,
    })
    if (r.error) {
      if (path) await bucket().remove([path])
      throw new Failure(r.error.code === "42501" ? 403 : 400, "שמירת החומר נכשלה")
    }
    if (previous && previous !== path && (path || a.url)) await bucket().remove([previous])
    return r.data
  })
}
