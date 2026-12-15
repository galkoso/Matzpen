import { z } from "zod"
import { handle, rows, Failure, identity } from "@/lib/server"
import type { Database } from "@/types/db"
const audience = z.string().regex(/^(team|company|battalion):[1-9]\d{0,8}$/)
const action = z.discriminatedUnion("op", [
  z.object({ op: z.literal("grant"), person: z.uuid(), destination: audience, enabled: z.boolean() }).strict(),
  z
    .object({
      op: z.literal("publish"),
      id: z.uuid().nullable(),
      destination: audience,
      title: z.string().trim().min(1).max(160),
      body: z.string().trim().min(1).max(8000),
      important: z.boolean(),
      visible: z.boolean(),
    })
    .strict(),
])
export function GET(req: Request) {
  return handle(req, async (db) => {
    const mode = new URL(req.url).searchParams.get("mode")
    if (mode === "important")
      return rows(await db.from("announcements").select("id,title").eq("important", true).order("published_at", { ascending: false }).limit(3))
    const uid = await identity(db)
    if (!uid) throw new Failure(401)
    if (mode === "grants") {
      const admin = rows(await db.from("user_roles").select("role").eq("user_id", uid).eq("role", "admin"))
      if (!admin.length) throw new Failure(403)
      return rows(await db.from("publishers").select())
    }
    const [feed, grants] = await Promise.all([
      mode === "manage" ? db.rpc("manage_notices") : db.from("announcements").select().order("published_at", { ascending: false }),
      db.from("publishers").select("audience").eq("user_id", uid),
    ])
    return { feed: rows(feed), grants: rows(grants).map((x) => x.audience) }
  })
}
export function POST(req: Request) {
  return handle(req, async (db) => {
    const a = action.parse(await req.json())
    const result =
      a.op === "grant"
        ? await db.rpc("allow_publisher", { person: a.person, destination: a.destination, enabled: a.enabled })
        : await db.rpc("publish_notice", {
            notice: a.id,
            destination: a.destination,
            heading: a.title,
            content: a.body,
            priority: a.important,
            shown: a.visible,
          } as Database["public"]["Functions"]["publish_notice"]["Args"])
    if (result.error) throw new Failure(403, "אין הרשאת פרסום לקהל שנבחר")
    return result.data
  })
}
