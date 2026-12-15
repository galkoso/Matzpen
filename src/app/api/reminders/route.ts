import { z } from "zod"
import { handle, rows, Failure, identity } from "@/lib/server"
import { shift, utc } from "@/lib/time"
import type { Database } from "@/types/db"
const input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("remove"), id: z.uuid() }).strict(),
  z
    .object({
      op: z.literal("save"),
      id: z.uuid().nullable(),
      kind: z.enum(["event", "task", "assignment"]),
      target: z.uuid(),
      instant: z.iso.datetime().nullable(),
      minutes: z.number().int().min(0).max(525600).nullable(),
    })
    .strict()
    .refine((v) => (v.minutes === null) !== (v.instant === null)),
])
export function GET(req: Request) {
  return handle(req, async (db) => {
    const date = new URL(req.url).searchParams.get("date")
    if (date) {
      const day = z.iso.date().parse(date)
      return rows(
        await db
          .from("events")
          .select("id,title,starts,source,all_day")
          .lt("starts", utc(shift(day, 1)))
          .gte("starts", utc(day))
          .order("starts"),
      )
    }
    return rows(await db.rpc("reminder_list"))
  })
}
export function POST(req: Request) {
  return handle(req, async (db) => {
    const body = input.parse(await req.json())
    if (body.op === "remove") {
      const uid = await identity(db)
      if (!uid) throw new Failure(401)
      return rows(await db.from("reminders").delete().eq("owner_id", uid).eq("id", body.id).select("id").single())
    }
    // PostgREST generates non-null argument types even for explicitly nullable function parameters.
    const args = {
      reminder: body.id,
      category: body.kind,
      target: body.target,
      instant: body.instant,
      lead_minutes: body.minutes,
    } as Database["public"]["Functions"]["save_reminder"]["Args"]
    const result = await db.rpc("save_reminder", args)
    if (result.error) throw new Failure(403, "לא ניתן לשמור את התזכורת. בדקו את ההרשאות ואת היעד")
    return result.data
  })
}
