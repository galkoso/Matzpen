import { timingSafeEqual, createHash } from "node:crypto"
/** Scheduled jobs authenticate with a shared secret sent by Supabase Cron. Comparison is constant-time. */
export function authorized(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 32) return false
  const digest = (v: string) => createHash("sha256").update(v).digest()
  return timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest("Bearer " + secret))
}
export function run(req: Request, name: string, job: () => Promise<unknown>) {
  if (req.method !== "POST" || !authorized(req)) return Promise.resolve(new Response(null, { status: 401 }))
  return job().then(
    (result) => Response.json(result, { headers: { "Cache-Control": "no-store" } }),
    () => {
      console.warn(JSON.stringify({ job: name, status: 500, at: new Date().toISOString() }))
      return new Response(null, { status: 500 })
    },
  )
}
