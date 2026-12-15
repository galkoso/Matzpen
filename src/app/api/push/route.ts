import { z } from "zod"
import { handle, Failure } from "@/lib/server"
import { configured, subscription } from "@/modules/push"
const action = z.discriminatedUnion("op", [
  z.object({ op: z.literal("subscribe"), subscription }),
  z.object({ op: z.literal("unsubscribe"), endpoint: z.string().max(1024) }),
])
export function GET(req: Request) {
  return handle(req, async () => ({ key: configured() ? process.env.VAPID_PUBLIC_KEY : null }))
}
export function POST(req: Request) {
  return handle(req, async (db) => {
    const a = action.parse(await req.json())
    if (!configured()) throw new Failure(503, "התראות אינן מוגדרות בסביבה זו")
    const r =
      a.op === "subscribe"
        ? await db.rpc("save_subscription", { target: a.subscription.endpoint, key: a.subscription.keys.p256dh, secret: a.subscription.keys.auth })
        : await db.rpc("delete_subscription", { target: a.endpoint })
    if (r.error) throw new Failure(r.status === 401 ? 401 : 403)
    return true
  })
}
