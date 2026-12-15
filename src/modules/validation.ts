import { z } from "zod"
const text = z.string().trim().min(1, "שדה חובה").max(120),
  body = z.string().trim().min(1).max(5000),
  key = z.number().int().positive(),
  id = z.uuid(),
  due = z.iso.datetime({ offset: true })
export const registration = z.object({ first: text, last: text, code: text })
export const actions = z.discriminatedUnion("op", [
  registration.extend({ op: z.literal("register") }),
  z.object({ op: z.literal("complete"), id, done: z.boolean() }),
  z.object({ op: z.literal("deadline"), id, team: key, due, previous: due }),
  z.object({ op: z.literal("role"), user: id, role: z.enum(["manager", "admin", "deputy", "content"]), grant: z.boolean() }),
  z.object({ op: z.literal("profile"), user: id, team: key, active: z.boolean() }),
  z.object({ op: z.literal("positions"), user: id, values: z.array(z.object({ position: key, scope: z.enum(["team", "company", "battalion"]) })).max(100) }),
  z.object({ op: z.literal("course"), starts: z.iso.date(), ends: z.iso.date() }).refine((v) => v.starts <= v.ends),
  z.object({ op: z.literal("generate"), team: key, count: key.max(100) }),
  z.object({ op: z.enum(["reveal", "revoke"]), id }),
  z.object({ op: z.literal("team"), key: key.optional(), name: text, company: key }),
  z.object({ op: z.literal("company"), key: key.optional(), name: text, color: z.string().regex(/^#[\da-f]{6}$/i) }),
  z.object({ op: z.literal("position"), key: key.optional(), name: text }),
  z.object({ op: z.literal("experience"), id: id.optional(), title: text, objectives: body, instructions: body, notes: body }),
  z
    .object({
      op: z.literal("work"),
      id: id.optional(),
      kind: z.enum(["task", "assignment"]),
      title: text,
      description: body,
      instructions: body,
      url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2048)]),
      due: due.optional(),
    })
    .refine((v) => v.id || v.due),
])
