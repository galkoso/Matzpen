import { z } from "zod"
import { handle, rows, Failure } from "@/lib/server"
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
const columns = "id,name,mime,size,week,taken_on,team_id,company_id,category_id,candidate,status,upload,uploader_name,created_at,thumb,preview"
export function GET(req: Request) {
  return handle(req, async (db) => {
    const f = filters.parse(Object.fromEntries(new URL(req.url).searchParams))
    const uid = await actor(db)
    let q = db.from("media_files").select(columns).order("created_at", { ascending: false }).limit(PAGE)
    if (f.mode === "gallery") q = q.eq("status", "approved").eq("upload", "stored")
    if (f.mode === "mine") q = q.eq("uploader", uid)
    if (f.mode === "review") {
      // RLS already limits non-moderators. This makes the intent explicit and avoids an empty admin screen for others.
      if (!(await db.from("user_roles").select("role").eq("user_id", uid).eq("role", "admin").maybeSingle()).data) throw new Failure(403)
      q = q.eq("upload", "stored").eq("status", f.status ?? "pending")
      if (f.company) q = q.eq("company_id", f.company)
      if (f.team) q = q.eq("team_id", f.team)
      if (f.candidate) q = q.eq("candidate", f.candidate === "true")
    }
    if (f.week) q = q.eq("week", f.week)
    if (f.category) q = q.eq("category_id", f.category)
    if (f.before) q = q.lt("created_at", f.before)
    const [items, categories] = await Promise.all([q, db.from("media_categories").select().order("name")])
    return {
      items: await links(rows(items)),
      categories: rows(categories),
      enabled: !!active(),
      more: rows(items).length === PAGE,
      ...(f.mode === "review" ? await overview(db) : {}),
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
