import { z } from "zod"
import { session, Failure } from "@/lib/server"
import { stream } from "@/modules/media/server"
export async function GET(req: Request) {
  const url = new URL(req.url)
  try {
    const id = z.uuid().parse(url.searchParams.get("id"))
    return await stream(await session(), id, req.headers.get("range"))
  } catch (e) {
    const status = e instanceof Failure ? e.status : e instanceof z.ZodError ? 400 : 502
    console.warn(JSON.stringify({ path: url.pathname, status, at: new Date().toISOString() }))
    return new Response(null, { status, headers: { "Cache-Control": "private, no-store" } })
  }
}
