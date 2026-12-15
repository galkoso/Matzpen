import type { SupabaseClient } from "@supabase/supabase-js"
import { StoreError, type MediaStore } from "./store"
import { open } from "./session"
/** Local demonstration store backed by a private Supabase Storage bucket. It never contacts Google. */
export class LocalStore implements MediaStore {
  constructor(
    private db: SupabaseClient,
    private used: () => Promise<number>,
    private limit = 5 * 1024 ** 3,
  ) {}
  private get bucket() {
    return this.db.storage.from("media")
  }
  static path = (id: string) => "uploads/" + id
  private path = LocalStore.path
  /** Opens a local resumable session that the browser can continue after an interruption. */
  async begin(file: { id: string; mime: string; size: number }) {
    return { url: await open(file.id, file.mime, file.size), method: "PUT" as const, headers: {} }
  }
  /** Moves a completed session into the private bucket without buffering the whole file. */
  static async publish(path: string, mime: string, body: ReadableStream) {
    const res = await fetch(process.env.SUPABASE_URL + "/storage/v1/object/media/" + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.SUPABASE_SERVICE_KEY, "Content-Type": mime, "x-upsert": "true" },
      body,
      duplex: "half",
    } as RequestInit)
    if (!res.ok) throw new StoreError("temporary")
  }
  async confirm(id: string) {
    const { data, error } = await this.bucket.list("uploads", { search: id, limit: 2 })
    if (error) throw new StoreError("temporary")
    const f = data.find((x) => x.name === id)
    return f ? { id: this.path(id), size: Number(f.metadata?.size), mime: String(f.metadata?.mimetype) } : null
  }
  async read(remote: string, range?: string | null) {
    const { data, error } = await this.bucket.createSignedUrl(remote, 60)
    if (error) throw new StoreError("missing")
    const res = await fetch(data.signedUrl, { headers: range ? { Range: range } : {} })
    if (!res.ok) throw new StoreError(res.status === 404 || res.status === 400 ? "missing" : "temporary")
    return res
  }
  async remove(remote: string) {
    const { error } = await this.bucket.remove([remote])
    if (error) throw new StoreError("temporary")
  }
  async quota() {
    return { used: await this.used(), limit: this.limit }
  }
}
