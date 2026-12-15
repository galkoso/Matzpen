import { request } from "./client"
/** Browser side of reminder push notifications. */
export const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
async function current() {
  const reg = await navigator.serviceWorker.getRegistration("/")
  return (await reg?.pushManager.getSubscription()) ?? null
}
export async function state(): Promise<"unsupported" | "unconfigured" | "blocked" | "on" | "off"> {
  if (!supported()) return "unsupported"
  const { key } = await request("push")
  if (!key) return "unconfigured"
  if (Notification.permission === "denied") return "blocked"
  return (await current()) ? "on" : "off"
}
export async function enable() {
  const { key } = await request("push")
  if (!key) throw Error("התראות אינן מוגדרות בסביבה זו")
  if ((await Notification.requestPermission()) !== "granted") throw Error("ההרשאה להתראות נחסמה בדפדפן")
  await navigator.serviceWorker.register("/sw.js")
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))
  await request("push", { op: "subscribe", subscription: sub.toJSON() })
}
/** Stops notifications on this device. Also runs on sign-out so the next user does not inherit them. */
export async function disable() {
  if (!supported()) return
  const sub = await current()
  if (!sub) return
  await request("push", { op: "unsubscribe", endpoint: sub.endpoint }).catch(() => undefined)
  await sub.unsubscribe()
}
