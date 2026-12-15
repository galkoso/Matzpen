import type { Data } from "@/modules/data"
export async function request(path: string, body?: unknown) {
  const res = await fetch(
    "/api/" + path,
    body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" },
  )
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  return data
}
export type Send = (value: Record<string, unknown>, route?: string) => Promise<boolean>
export type Props = { d: Data; send: Send }
export const roles: Record<string, string> = { admin: "מנהל מערכת", manager: "ממ״ש", deputy: "סמ״פ", content: "מנהל תוכן" }
export const scopes: Record<string, string> = { team: "צוותית", company: "פלוגתית", battalion: "גדודית" }
/** Saves a signed private file under its original name. Storage headers percent-encode Hebrew filenames. */
export async function saveAs(url: string, name: string) {
  const res = await fetch(url)
  if (!res.ok) throw Error("ההורדה נכשלה")
  const link = document.createElement("a")
  link.href = URL.createObjectURL(await res.blob())
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
