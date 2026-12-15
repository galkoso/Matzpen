import webpush from "web-push"
import { z } from "zod"
import { demo, privileged } from "@/lib/server"
/** Browsers' push services. The server only ever sends to these, so a subscription cannot point it elsewhere. */
const SERVICES = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/]
export function allowed(endpoint: string, local = demo()) {
  try {
    const u = new URL(endpoint)
    if (local && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname)) return true
    return u.protocol === "https:" && !u.port && SERVICES.some((r) => r.test(u.hostname))
  } catch {
    return false
  }
}
export const subscription = z.object({
  endpoint: z
    .string()
    .max(1024)
    .refine((v) => allowed(v), "שירות התראות לא נתמך"),
  keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}$/) }),
})
export const configured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT)
type Device = { endpoint: string; p256dh: string; auth: string }
type Due = { id: string; kind: string; devices: Device[] | null }
const labels: Record<string, string> = { event: "לאירוע", task: "למשימה", assignment: "למטלה" }
/** Sends due reminders once. Lock screens show only a generic text; details stay inside the app. */
export async function deliver() {
  if (!configured()) return { skipped: "unconfigured" }
  const db = privileged()
  const { data, error } = await db.rpc("claim_reminders")
  if (error) throw Error("claim_reminders")
  const due = (data ?? []) as unknown as Due[]
  let sent = 0,
    dropped = 0
  const options = {
    vapidDetails: { subject: process.env.VAPID_SUBJECT!, publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! },
    TTL: 600,
    urgency: "high" as const,
  }
  await Promise.all(
    due.flatMap((r) =>
      (r.devices ?? []).map(async (d) => {
        if (!allowed(d.endpoint)) return
        const payload = JSON.stringify({ title: "מצפן · תזכורת " + (labels[r.kind] ?? ""), body: "פתחו את מצפן לפרטים", tag: r.id, url: "/?view=reminders" })
        // web-push encrypts and signs (RFC 8291 and 8292). fetch sends it with an explicit timeout.
        const req = webpush.generateRequestDetails({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, options)
        const res = await fetch(req.endpoint, {
          method: req.method,
          headers: req.headers as Record<string, string>,
          body: req.body as unknown as BodyInit,
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        }).catch(() => null)
        if (res?.ok) sent++
        else if (res?.status === 404 || res?.status === 410) {
          // The browser revoked the subscription.
          await db.rpc("drop_subscription", { target: d.endpoint })
          dropped++
        } else console.warn(JSON.stringify({ job: "reminders", push: res?.status ?? "network", at: new Date().toISOString() }))
      }),
    ),
  )
  return { reminders: due.length, sent, dropped }
}
