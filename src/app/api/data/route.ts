import { handle } from "@/lib/server"
import { load } from "@/modules/data"
import { z } from "zod"
export function GET(req: Request) {
  return handle(req, async (db) => {
    const q = new URL(req.url).searchParams
    return load(db, z.iso.date().parse(q.get("week")), q.get("view") || "home")
  })
}
