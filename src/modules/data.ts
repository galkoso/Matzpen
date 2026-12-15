import { combine } from "./calendar/combine"
import type { Summary } from "./calendar/types"
import { DB, rows, demo, Failure } from "@/lib/server"
import type { Tables } from "@/types/db"
type Snapshot = {
  state: "ready"
  profile: Tables<"profiles">
  uid: string
  roles: string[]
  teams: Tables<"teams">[]
  companies: Tables<"companies">[]
  dates: Tables<"courses">
  calendars: Summary[]
  events: Tables<"events">[]
  work: Tables<"work_items">[]
  deadlines: Tables<"deadlines">[]
  done: Tables<"completions">[]
  experiences: Tables<"experiences">[]
  attachments: Tables<"attachments">[]
}
export async function load(db: DB, week: string, view: string) {
  // PostgREST authenticates the session token. UID and grants only come from the invoker RPC.
  const result = await db.rpc("dashboard", { week_start: week })
  if (result.error) {
    if (result.status === 401 || result.error.code === "PGRST301") return { state: "login" as const, demo: demo() }
    throw new Failure(503, "טעינת הנתונים נכשלה")
  }
  const snapshot = result.data as unknown as Snapshot | { state: "register" }
  if (snapshot.state === "register") return rows(await db.rpc("is_disabled")) ? { state: "disabled" as const } : snapshot
  const { roles, profile, companies, teams } = snapshot
  const admin = roles.includes("admin"),
    managing = (admin && view === "admin") || (roles.includes("manager") && view === "manager")
  const team = teams.find((t) => t.id === profile.team_id)!
  const company = companies.find((c) => c.id === team.company_id)!
  const extras = async () => {
    if (!managing && view !== "profile") return null
    const [positions, selected] = await Promise.all([db.from("positions").select().order("id"), db.from("user_positions").select()])
    let invites = db.from("invitations").select("id,team_id,redeemed_at,redeemed_by,revoked_at").order("created_at", { ascending: false })
    if (!admin || view === "manager") invites = invites.eq("team_id", team.id)
    const [people, roleList, history, codes] = await Promise.all([
      db.from("profiles").select().order("first_name"),
      db.from("user_roles").select(),
      db.from("history").select().order("changed_at", { ascending: false }),
      managing ? invites : Promise.resolve({ data: [], error: null }),
    ])
    return { positions: rows(positions), selected: rows(selected), people: rows(people), roles: rows(roleList), history: rows(history), codes: rows(codes) }
  }
  return { ...snapshot, events: combine(snapshot.events), team, company, extra: await extras() }
}
export type Data = Extract<Awaited<ReturnType<typeof load>>, { state: "ready" }>
