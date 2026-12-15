import { handle, rows, identity, Failure } from "@/lib/server"
import { shift, sunday, utc } from "@/lib/time"
import { note } from "@/modules/week"
import { combine } from "@/modules/calendar/combine"
import { z } from "zod"
export function GET(req: Request) {
  return handle(req, async (db) => {
    const uid = await identity(db)
    if (!uid) throw new Failure(401)
    const start = sunday(z.iso.date().parse(new URL(req.url).searchParams.get("date"))),
      end = shift(start, 7)
    const [entries, events] = await Promise.all([
      db.from("notes").select().eq("owner_id", uid).gte("on_date", start).lt("on_date", end),
      db.from("events").select().lt("starts", utc(end)).gt("ends", utc(start)).order("starts"),
    ])
    return { notes: rows(entries), events: combine(rows(events)) }
  })
}
export function POST(req: Request) {
  return handle(req, async (db) => {
    const input = note.parse(await req.json())
    if (input.owner !== (await identity(db))) throw new Failure(403)
    const revision = rows(
      await db.rpc("save_note", { note_kind: input.kind, day_key: input.date, content: input.body, expected: input.revision, changes: input.changes }),
    )
    if (!revision) throw new Failure(409, "קיימת גרסה חדשה יותר")
    return { revision }
  })
}
