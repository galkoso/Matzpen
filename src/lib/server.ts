import { createServerClient } from "@supabase/ssr"
import { createClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import type { Database } from "@/types/db"
import { ZodError } from "zod"
export const demo = () =>
  process.env.NODE_ENV !== "production" && !process.env.VERCEL && process.env.DEV_LOGIN === "true" && process.env.SUPABASE_URL === "http://127.0.0.1:56421"
export const privileged = () =>
  createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
export async function session() {
  const jar = await cookies()
  return createServerClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) =>
        list.forEach(({ name, value, options }) =>
          jar.set(name, value, { ...options, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" }),
        ),
    },
  })
}
export type DB = Awaited<ReturnType<typeof session>>
export async function identity(db: DB) {
  const {
    data: { user },
  } = await db.auth.getUser()
  return user?.id
}
/** The active member behind the verified session JWT, resolved by PostgREST without calling the Auth server. */
export async function member(db: DB) {
  const { data, error } = await db.rpc("whoami")
  // Signed-out callers run as anon, which may not call whoami. That is "no member", not an outage.
  if (error && !["PGRST301", "42501"].includes(error.code)) throw new Failure(503, "השירות עמוס. נסו שוב")
  return (data as string | null) ?? undefined
}
export class Failure extends Error {
  constructor(
    public status: number,
    msg = "אין הרשאה לפעולה זו",
  ) {
    super(msg)
  }
}
export function rows<T>(result: { data: T | null; error: unknown }): NonNullable<T> {
  if (result.error || result.data == null) throw new Failure(400, "הפעולה לא הושלמה. בדקו את הנתונים ונסו שוב")
  return result.data
}
export async function handle(req: Request, fn: (db: DB) => Promise<unknown>) {
  const headers = { "Cache-Control": "private, no-store" }
  try {
    if (
      req.method !== "GET" &&
      (![process.env.APP_URL, ...(demo() ? ["http://127.0.0.1:3100"] : [])].includes(req.headers.get("origin") || "") ||
        !req.headers.get("content-type")?.startsWith("application/json"))
    )
      throw new Failure(403)
    const result = await fn(await session())
    return Response.json(result, { headers })
  } catch (e) {
    const err =
      e instanceof Failure
        ? e
        : e instanceof ZodError || e instanceof SyntaxError
          ? new Failure(400, "בדקו את השדות ונסו שוב")
          : new Failure(500, "אירעה שגיאה. נסו שוב")
    console.warn(JSON.stringify({ path: new URL(req.url).pathname, status: err.status, at: new Date().toISOString() }))
    return Response.json({ error: err.message }, { status: err.status, headers })
  }
}
