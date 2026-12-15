import { handle, identity, demo, privileged, Failure } from "@/lib/server"
import { actions } from "@/modules/validation"
import { hash, seal, reveal } from "../../../../scripts/crypto.mjs"
import { z } from "zod"
export function POST(req: Request) {
  return handle(req, async (db) => {
    const input = await req.json()
    if (input.op === "login" && demo()) {
      const n = z.literal([1, 2, 3, 4, 301]).parse(input.n)
      const { error } = await db.auth.signInWithPassword({ email: "demo" + n + "@example.test", password: "fictional-local-only" })
      if (error) throw new Failure(401, "הכניסה נכשלה. נסו שוב בעוד רגע")
      return true
    }

    const a = actions.parse(input)
    if (a.op === "complete") {
      const result = await db.rpc("set_completion", { item: a.id, completed: a.done })
      if (result.error) throw new Failure(result.status === 401 ? 401 : 403)
      return result.data
    }
    const actor_id = await identity(db)
    if (!actor_id) throw new Failure(401, "יש להתחבר מחדש")
    const payload =
      a.op === "register"
        ? { first: a.first, last: a.last, hash: hash(a.code) }
        : a.op === "generate"
          ? { team: a.team, codes: Array.from({ length: a.count }, () => seal()) }
          : a
    const { data, error } = await privileged().rpc("mutate", { actor_id, op: a.op, payload })
    if (error) throw new Failure(error.message === "denied" || error.code === "P0002" ? 403 : 400, "הפעולה נדחתה. בדקו הרשאות ונתונים")
    if (data === "invalid") throw new Failure(400, "קוד ההזמנה שגוי או אינו זמין")
    if (data === "limited") throw new Failure(429, "ניסיונות רבים מדי. נסו שוב בעוד עשר דקות")
    if (data === "conflict") throw new Failure(409, "הנתונים השתנו. רעננו ונסו שוב")
    return a.op === "reveal" ? reveal(String(data)) : data
  })
}
