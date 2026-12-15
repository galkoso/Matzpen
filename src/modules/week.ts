import { z } from "zod"
import type { Tables } from "@/types/db"
import { local } from "@/lib/time"
export const adjustment = z.object({ key: z.string().min(1).max(2048), title: z.string().max(500), original: z.string().max(500), missed: z.boolean() })
export const note = z
  .object({
    owner: z.uuid(),
    kind: z.enum(["day", "week"]),
    date: z.iso.date(),
    revision: z.number().int().min(0),
    body: z.string().max(20000),
    changes: z.array(adjustment).max(100),
  })
  .strict()
export type Change = z.infer<typeof adjustment>
export type Draft = z.infer<typeof note>
export type WeekData = { notes: Tables<"notes">[]; events: Tables<"events">[] }
export function eventsForDay(events: WeekData["events"], date: string) {
  return events
    .filter((e) => local(e.starts) <= date && local(new Date(Date.parse(e.ends) - 1)) >= date)
    .map((e) => ({
      key: e.occurrence || JSON.stringify([e.source, e.remote_id || e.id]),
      title: (e.all_day ? "כל היום" : local(e.starts, "HH:mm")) + " · " + e.title,
    }))
}
export function record(events: ReturnType<typeof eventsForDay>, changes: Change[]) {
  const result = events.map(({ key, title }) => changes.find((c) => c.key === key) ?? { key, original: title, title, missed: false })
  return result.concat(changes.filter((c) => !events.some((e) => e.key === c.key)))
}
