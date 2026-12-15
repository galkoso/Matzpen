import { privileged } from "@/lib/server"
import { Google, CalendarError, type Token } from "../../../supabase/functions/_shared/calendar"
import type { Json } from "@/types/db"
import { GoogleDrive } from "../media/drive"
import { mode } from "../media/server"
type Access = (op: string, args?: Record<string, unknown>) => Promise<unknown>
const access: Access = async (op, args = {}) => {
  const { data, error } = await privileged().rpc("drive_maintenance", { op, args: args as Json })
  if (error) throw Error("drive_maintenance " + op)
  return data
}
/** Files to delete: not referenced by a live record and not a cached folder. Pure, so it can be tested alone. */
export function orphans(listed: string[], known: string[], folders: string[]) {
  const keep = new Set([...known, ...folders])
  return listed.filter((id) => !keep.has(id))
}
const AGE = 2 * 86400000
/** Removes Drive files left by uploads that never completed in the app, a bounded batch per run. */
export async function cleanDrive(pages = 5, now = Date.now()) {
  if (mode() !== "google") return { skipped: mode() }
  const drive = (await access("token")) as { provider: string | null; root: string | null; token: Token | null }
  if (drive.provider !== "google" || !drive.token || !drive.root) return { skipped: "disconnected" }
  const google = new Google({ client: process.env.DRIVE_CLIENT_ID!, secret: process.env.DRIVE_CLIENT_SECRET! })
  let current = drive.token
  const refresh = async (stale: Token) => {
    try {
      current = await google.refresh(stale)
      await access("refresh", { token: current })
      return current
    } catch (e) {
      if (e instanceof CalendarError && e.code === "reauth") await access("problem", { problem: "reauth" })
      throw e
    }
  }
  const store = new GoogleDrive(
    {
      root: drive.root,
      token: async () => (current.expires < Date.now() + 90000 ? refresh(current) : current),
      refresh,
      folder: async (path) => (await access("folder", { path })) as string | null,
      remember: async (path, remote) => void (await access("folder", { path, remote })),
    },
    process.env.APP_URL!,
  )
  const folders = (await access("folders")) as string[]
  let token: string | undefined,
    removed = 0
  for (let page = 0; page < pages; page++) {
    const { ids, next } = await store.owned(new Date(now - AGE), token)
    const known = (await access("known", { ids })) as string[]
    for (const id of orphans(ids, known, folders)) {
      await store.remove(id)
      removed++
    }
    if (!next) break
    token = next
  }
  await access("finish", { removed: String(removed) })
  return { removed }
}
