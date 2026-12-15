import { StoreError, type MediaStore, type Remote, type Upload } from "./store"
import type { Token } from "../../../supabase/functions/_shared/calendar"
const API = "https://www.googleapis.com/drive/v3/"
const FOLDER = "application/vnd.google-apps.folder"
export type DriveState = {
  token: () => Promise<Token>
  refresh: (stale: Token) => Promise<Token>
  root: string
  folder: (path: string) => Promise<string | null>
  remember: (path: string, id: string) => Promise<void>
}
/** Google Drive with the drive.file scope: the app sees only files and folders it created. */
export class GoogleDrive implements MediaStore {
  constructor(
    private state: DriveState,
    private origin: string,
    private http: typeof fetch = fetch,
  ) {}
  private async call(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
    const token = await this.state.token()
    const res = await this.http(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: "Bearer " + token.access },
      signal: init.signal ?? AbortSignal.timeout(20000),
    })
    if (res.status === 401 && retry) {
      await this.state.refresh(token)
      return this.call(url, init, false)
    }
    if (res.status === 401 || res.status === 403) throw new StoreError(res.status === 401 ? "reauth" : "temporary")
    if (res.status === 404) throw new StoreError("missing")
    if (!res.ok && res.status !== 206) throw new StoreError("temporary")
    return res
  }
  private async json<T>(url: string, init?: RequestInit) {
    return (await (await this.call(url, init)).json()) as T
  }
  /** Creates (or reuses) one folder level. Results are cached in PostgreSQL. */
  async ensure(parts: string[]) {
    let parent = this.state.root
    for (let i = 0; i < parts.length; i++) {
      const path = parts.slice(0, i + 1).join("/")
      const known = await this.state.folder(path)
      if (known) {
        parent = known
        continue
      }
      const name = parts[i].replace(/\\/g, "\\\\").replace(/'/g, "\\'")
      const q = `name='${name}' and '${parent}' in parents and mimeType='${FOLDER}' and trashed=false`
      const found = await this.json<{ files: { id: string }[] }>(API + "files?" + new URLSearchParams({ q, fields: "files(id)", pageSize: "1" }))
      const id =
        found.files[0]?.id ??
        (
          await this.json<{ id: string }>(API + "files?fields=id", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: parts[i], mimeType: FOLDER, parents: [parent] }),
          })
        ).id
      await this.state.remember(path, id)
      parent = id
    }
    return parent
  }
  async begin(file: { id: string; name: string; mime: string; size: number; folder: string[] }): Promise<Upload> {
    const parent = await this.ensure(file.folder)
    // Google binds the resumable session to this origin, so the browser can upload directly.
    const res = await this.call("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": file.mime,
        "X-Upload-Content-Length": String(file.size),
        Origin: this.origin,
      },
      body: JSON.stringify({ name: file.name, parents: [parent], appProperties: { matzpen: file.id } }),
    })
    const url = res.headers.get("location")
    if (!url?.startsWith("https://www.googleapis.com/upload/")) throw new StoreError("temporary")
    return { url, method: "PUT", headers: { "Content-Type": file.mime } }
  }
  async confirm(id: string): Promise<Remote | null> {
    const q = `appProperties has { key='matzpen' and value='${id}' } and trashed=false`
    const found = await this.json<{ files: { id: string; size?: string; mimeType: string }[] }>(
      API + "files?" + new URLSearchParams({ q, fields: "files(id,size,mimeType)", pageSize: "2" }),
    )
    const f = found.files.length === 1 ? found.files[0] : null
    return f ? { id: f.id, size: Number(f.size), mime: f.mimeType } : null
  }
  read(remote: string, range?: string | null) {
    return this.call(API + "files/" + encodeURIComponent(remote) + "?alt=media", { headers: range ? { Range: range } : {}, signal: AbortSignal.timeout(60000) })
  }
  async remove(remote: string) {
    try {
      await this.call(API + "files/" + encodeURIComponent(remote), { method: "DELETE" })
    } catch (e) {
      if (!(e instanceof StoreError && e.code === "missing")) throw e
    }
  }
  async quota() {
    const { storageQuota: q } = await this.json<{ storageQuota: { usage: string; limit?: string } }>(API + "about?fields=storageQuota(usage,limit)")
    return { used: Number(q.usage), limit: q.limit ? Number(q.limit) : null }
  }
  /** One page of non-folder files this app created before a cutoff. drive.file limits the listing to app files. */
  async owned(before: Date, pageToken?: string) {
    const q = `mimeType!='${FOLDER}' and trashed=false and createdTime<'${before.toISOString()}'`
    const params = new URLSearchParams({ q, fields: "nextPageToken,files(id)", pageSize: "100", orderBy: "createdTime" })
    if (pageToken) params.set("pageToken", pageToken)
    const page = await this.json<{ files: { id: string }[]; nextPageToken?: string }>(API + "files?" + params)
    return { ids: page.files.map((f) => f.id), next: page.nextPageToken }
  }
  /** Used once while connecting: identifies the account and creates the Matzpen root folder. */
  static async setup(access: string, http: typeof fetch = fetch) {
    const headers = { Authorization: "Bearer " + access }
    const about = await http(API + "about?fields=user(emailAddress)", { headers, signal: AbortSignal.timeout(10000) })
    if (!about.ok) throw new StoreError("reauth")
    const label = ((await about.json()) as { user: { emailAddress: string } }).user.emailAddress
    const root = await http(API + "files?fields=id", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Matzpen", mimeType: FOLDER }),
      signal: AbortSignal.timeout(10000),
    })
    if (!root.ok) throw new StoreError("temporary")
    return { label, root: ((await root.json()) as { id: string }).id }
  }
}
