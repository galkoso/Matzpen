import { randomBytes, createHash } from "node:crypto"
import { z } from "zod"
import { Failure, privileged, demo, identity, DB, rows } from "@/lib/server"
import { CalendarError, Fictional, Google, synchronize, type Token, type Choice, type Job } from "../../../supabase/functions/_shared/calendar"
import type { Json } from "@/types/db"
import type { Connection } from "./types"
export const scopeSchema = z.string().regex(/^(team|company):[1-9]\d{0,8}$/)
const key = () => ({ client: process.env.CALENDAR_CLIENT_ID || "", secret: process.env.CALENDAR_CLIENT_SECRET || "" })
const callback = () => process.env.APP_URL + "/api/calendar/callback"
export const mode = () => (demo() ? "mock" : key().client && key().secret && process.env.CALENDAR_ENABLED === "true" ? "google" : "off")
export function makeJob(actor_id: string, resource: string): Job {
  const db = privileged()
  return async (operation, args = {}) => {
    const { data, error } = await db.rpc("calendar_job", { actor_id, resource, operation, args: args as Json })
    if (error?.code === "23505") throw new CalendarError("duplicate")
    if (error?.code === "P0002") throw new Failure(409, "תוקף הבחירה פג. התחילו מחדש")
    if (error) throw new Failure(error.code === "42501" ? 403 : 503, "לא ניתן לבצע את הפעולה ביומן")
    return data
  }
}
export async function authorize(db: DB, scope: string) {
  const actor = await identity(db)
  if (!actor) throw new Failure(401)
  const allowed = rows(await db.rpc("calendar_list")) as unknown as Connection[]
  if (!allowed.some((c) => c.scope === scope)) throw new Failure(403)
  return makeJob(actor, scope)
}
type Pending = { token: Token; choices: Choice[]; provider: "mock" | "google" }
export async function begin(job: Job, scope: string) {
  const provider = mode()
  if (provider === "off") throw new Failure(503, "החיבור ליומני Google אינו מוגדר")
  if (provider === "mock") {
    const choices = await new Fictional(scope).list()
    const id = await job("pending", { provider, choices, token: { access: "demo", refresh: "demo", expires: Date.now() + 3600000 } })
    return { scope, id, labels: choices.map((c) => c.label) }
  }
  const verifier = randomBytes(48).toString("base64url")
  const id = await job("pending", { verifier })
  const params = new URLSearchParams({
    response_type: "code",
    client_id: key().client,
    redirect_uri: callback(),
    access_type: "offline",
    prompt: "consent",
    state: scope + "/" + id,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    scope: ["calendar.calendarlist.readonly", "calendar.events.readonly"].map((s) => "https://www.googleapis.com/auth/" + s).join(" "),
  })
  return { url: "https://accounts.google.com/o/oauth2/v2/auth?" + params }
}
export async function finish(db: DB, q: URLSearchParams) {
  if (mode() !== "google" || !q.get("code")) throw new Failure(403)
  const [resource, stamp] = q.get("state")?.split("/") || []
  const scope = scopeSchema.parse(resource),
    job = await authorize(db, scope)
  const { verifier } = (await job("take", { id: z.uuid().parse(stamp) })) as { verifier: string }
  if (!verifier) throw new Failure(403)
  const google = new Google(key()),
    token = await google.exchange(q.get("code")!, verifier, callback())
  const choices = await google.list(token.access)
  const id = await job("pending", { choices, token, provider: "google" })
  return new URLSearchParams({ calendar: scope, selection: String(id) })
}
export async function manage(db: DB, input: unknown) {
  const { op, scope, id, index } = z
    .object({
      op: z.enum(["start", "options", "connect", "sync", "disconnect"]),
      scope: scopeSchema,
      id: z.uuid().optional(),
      index: z.number().int().nonnegative().optional(),
    })
    .parse(input)
  const job = await authorize(db, scope)
  if (op === "disconnect") return job("disconnect")
  if (op === "start") return begin(job, scope)
  try {
    if (op === "sync") return await synchronize(job, key())
    if (!id) throw new Failure(400)
    const pending = (await job(op === "options" ? "peek" : "take", { id })) as Pending
    if (!pending.choices || pending.provider !== mode()) throw new Failure(403)
    if (op === "options") return { id, scope, labels: pending.choices.map((c) => c.label) }
    if (index === undefined || !pending.choices[index]) throw new Failure(400, "יש לבחור יומן מהרשימה")
    return await synchronize(job, key(), { ...pending.choices[index], provider: pending.provider, token: pending.token })
  } catch (e) {
    if (e instanceof CalendarError)
      throw new Failure(
        409,
        e.code === "duplicate"
          ? "יומן זה כבר מחובר למסגרת אחרת"
          : e.code === "busy"
            ? "הסנכרון כבר פועל או שנדרש חיבור מחדש"
            : "הסנכרון נכשל. המידע הקודם נשמר",
      )
    throw e
  }
}
