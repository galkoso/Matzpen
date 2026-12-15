import { z } from "zod"
import { handle, Failure } from "@/lib/server"
import { actor, begin, complete, job, moderate, overview, startDrive, active, derive, derived, links } from "@/modules/media/server"
const id = z.object({ id: z.uuid() })
const action = z.discriminatedUnion("op", [
  z.object({ op: z.literal("begin"), file: z.unknown() }),
  id.extend({ op: z.literal("stored") }),
  id.extend({ op: z.literal("failed") }),
  id.extend({ op: z.literal("derive") }),
  id.extend({ op: z.literal("derived") }),
  id.extend({ op: z.literal("moderate"), status: z.enum(["approved", "rejected", "removed"]) }),
  id.extend({ op: z.literal("candidate"), candidate: z.boolean() }),
  z.object({ op: z.literal("category"), name: z.string().trim().min(1).max(60) }),
  z.object({ op: z.literal("drive"), action: z.enum(["connect", "disconnect"]) }),
])
const filters = z.object({
  mode: z.enum(["gallery", "mine", "review"]).default("gallery"),
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  week: z.coerce.number().int().min(1).max(99).optional(),
  company: z.coerce.number().int().positive().optional(),
  team: z.coerce.number().int().positive().optional(),
  category: z.coerce.number().int().positive().optional(),
  candidate: z.enum(["true", "false"]).optional(),
  before: z.iso.datetime({ offset: true }).optional(),
})
const PAGE = 48
export function GET(req: Request) {
  return handle(req, async (db) => {
    const { mode, ...f } = filters.parse(Object.fromEntries(new URL(req.url).searchParams))
    // One database call per page keeps the connection pool free under load.
    const page = await db.rpc("media_page", { view: mode, f })
    if (page.error) throw new Failure(page.error.code === "42501" ? 403 : 503, page.error.code === "42501" ? "אין הרשאה לפעולה זו" : "השירות עמוס. נסו שוב")
    if (!page.data) throw new Failure(401)
    const { items, categories } = page.data as { items: { id: string; thumb: boolean; preview: boolean }[]; categories: unknown[] }
    return {
      items: await links(items),
      categories,
      enabled: !!active(),
      more: items.length === PAGE,
      ...(mode === "review" ? await overview(db) : {}),
    }
  })
}
export function POST(req: Request) {
  return handle(req, async (db) => {
    const a = action.parse(await req.json())
    if (a.op === "begin") return begin(db, a.file)
    if (a.op === "stored") return complete(db, a.id)
    if (a.op === "derive") return derive(db, a.id)
    if (a.op === "derived") return derived(db, a.id)
    if (a.op === "moderate") return moderate(db, a.id, a.status)
    if (a.op === "drive" && a.action === "connect") return startDrive(db)
    const run = job(await actor(db))
    if (a.op === "failed") return run("failed", { id: a.id })
    if (a.op === "candidate") return run("candidate", { id: a.id, candidate: a.candidate })
    if (a.op === "category") return run("category", { name: a.name })
    return run("drive_disconnect")
  })
}
