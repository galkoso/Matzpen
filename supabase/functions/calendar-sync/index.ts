import { createClient } from "npm:@supabase/supabase-js@2.120.0"
import { synchronize } from "../_shared/calendar.ts"
Deno.serve(async (req) => {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  if (!key || req.method !== "POST" || req.headers.get("authorization") !== "Bearer " + key) return new Response(null, { status: 403 })
  const db = createClient(Deno.env.get("SUPABASE_URL")!, key)
  const keys = { client: Deno.env.get("CALENDAR_CLIENT_ID") || "", secret: Deno.env.get("CALENDAR_CLIENT_SECRET") || "" }
  const job =
    (resource: string) =>
    async (operation: string, args: Record<string, unknown> = {}) => {
      const { data, error } = await db.rpc("calendar_job", { actor_id: null, resource, operation, args })
      if (error) throw Error("Job failed")
      return data
    }
  const due: string[] = await job("")("due")
  let synced = 0,
    failed = 0
  const deadline = Date.now() + 110000
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (due.length && Date.now() < deadline) {
        const scope = due.shift()!
        try {
          await synchronize(job(scope), keys)
          synced++
        } catch {
          failed++
        }
      }
    }),
  )
  return Response.json({ synced, failed, remaining: due.length })
})
