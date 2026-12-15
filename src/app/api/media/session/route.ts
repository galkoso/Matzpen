import { z } from "zod"
import { demo } from "@/lib/server"
import { receive } from "@/modules/media/session"
import { LocalStore } from "@/modules/media/local"
// Local demo only: stands in for Google's resumable upload endpoint. The random key in the URL is the capability.
export async function PUT(req: Request) {
  if (!demo()) return new Response(null, { status: 404 })
  const q = new URL(req.url).searchParams
  const id = z.uuid().safeParse(q.get("id")),
    key = z.string().min(20).max(64).safeParse(q.get("key"))
  if (!id.success || !key.success) return new Response(null, { status: 404 })
  try {
    return await receive(req, id.data, key.data, (s, body) => LocalStore.publish(LocalStore.path(s.id), s.mime, body))
  } catch {
    console.warn(JSON.stringify({ path: "/api/media/session", status: 503, at: new Date().toISOString() }))
    return new Response(null, { status: 503 })
  }
}
