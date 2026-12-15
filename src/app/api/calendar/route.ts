import { handle, rows } from "@/lib/server"
import { manage, mode } from "@/modules/calendar/server"
export function GET(req: Request) {
  return handle(req, async (db) => ({ mode: mode(), connections: rows(await db.rpc("calendar_list")) }))
}
export function POST(req: Request) {
  return handle(req, async (db) => manage(db, await req.json()))
}
