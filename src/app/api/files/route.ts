import { handle, identity, privileged, Failure, rows } from "@/lib/server"
import { z } from "zod"
const path = z.string().regex(/^incoming\/[a-f0-9-]{36}\.pdf$/)
export function POST(req: Request) {
  return handle(req, async (db) => {
    const actor_id = await identity(db)
    if (!actor_id) throw new Failure(401)
    const input = await req.json(),
      root = privileged(),
      bucket = root.storage.from("pdf")
    if (input.op === "download") {
      const file = rows<{ path: string; name: string }>(await db.from("attachments").select().eq("path", path.parse(input.path)).single())
      return rows(await bucket.createSignedUrl(file.path, 60, { download: file.name })).signedUrl
    }
    if (!(await db.from("user_roles").select().eq("user_id", actor_id).eq("role", "admin").maybeSingle()).data) throw new Failure(403)
    if (input.op === "upload") {
      const p = "incoming/" + crypto.randomUUID() + ".pdf"
      return { path: p, url: rows(await bucket.createSignedUploadUrl(p)).signedUrl }
    }
    const p = path.parse(input.path)
    if (input.op === "detach") {
      rows(await root.rpc("mutate", { actor_id, op: "detach", payload: { path: p } }))
      rows(await bucket.remove([p]))
      return true
    }
    const meta = z
      .object({
        name: z
          .string()
          .max(120)
          .regex(/^[^/\\]+\.pdf$/i),
        id: z.uuid(),
        kind: z.enum(["work", "experience"]),
      })
      .parse(input)
    const file = rows(await bucket.download(p))
    if (
      file.size > 10485760 ||
      file.type !== "application/pdf" ||
      (await file.slice(0, 5).text()) !== "%PDF-" ||
      !(await file.slice(-1024).text()).includes("%%EOF")
    )
      throw new Failure(400, "קובץ PDF לא תקין")
    return rows(await root.rpc("mutate", { actor_id, op: "attach", payload: { ...meta, path: p } }))
  })
}
