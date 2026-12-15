import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Megaphone, ArrowLeft, EyeOff, Eye, Trash2 } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { request, scopes } from "@/lib/client"
import { local } from "@/lib/time"
import type { Data } from "@/modules/data"
import type { Tables } from "@/types/db"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
type Notice = Tables<"announcements">
type Grant = Tables<"publishers">
export const noticeForm = z.object({
  destination: z.string().regex(/^(team|company|battalion):[1-9]\d{0,8}$/, "יש לבחור קהל יעד"),
  title: z.string().trim().min(1, "שדה חובה").max(160),
  body: z.string().trim().min(1, "שדה חובה").max(8000),
  important: z.boolean(),
})
type Form = z.infer<typeof noticeForm>
export function audienceName(audience: string, d: Pick<Data, "teams" | "companies">) {
  const [kind, raw] = audience.split(":"),
    id = Number(raw)
  if (kind === "team") return d.teams.find((t) => t.id === id)?.name ?? "צוות"
  if (kind === "company") return "פלוגת " + (d.companies.find((c) => c.id === id)?.name ?? "")
  return "כל הגדוד"
}
export function audiencesOf(team: number, d: Pick<Data, "teams" | "companies">) {
  const company = d.teams.find((t) => t.id === team)?.company_id
  const battalion = d.companies.find((c) => c.id === company)?.battalion_id
  return [team && "team:" + team, company && "company:" + company, battalion && "battalion:" + battalion].filter(Boolean) as string[]
}
function useAction() {
  const client = useQueryClient()
  const [error, setError] = useState("")
  const run = async (body: Record<string, unknown>) => {
    setError("")
    try {
      const out = await request("notices", body)
      await client.invalidateQueries({ queryKey: ["course", "notices"] })
      return out ?? true
    } catch (e) {
      setError(e instanceof TypeError ? "אין חיבור לרשת. נסו שוב" : (e as Error).message)
      return false
    }
  }
  return { run, error }
}
export function ImportantNotices({ go }: { go: (s: string) => void }) {
  const { data } = useQuery<{ id: string; title: string }[]>({
    queryKey: ["course", "notices", "important"],
    queryFn: () => request("notices?mode=important"),
    staleTime: 60000,
  })
  return (
    <section className="card stack">
      <h2>הודעות חשובות</h2>
      {!data?.length && <p>אין הודעות חשובות</p>}
      {data?.map((n) => (
        <button key={n.id} className="upcoming" onClick={() => go("notices")}>
          <span>חשוב</span>
          <b>{n.title}</b>
          <small>
            לוח המודעות
            <ArrowLeft className="ms-auto" size={16} />
          </small>
        </button>
      ))}
    </section>
  )
}
function Composer({ d, grants, post, done }: { d: Data; grants: string[]; post?: Notice; done?: () => void }) {
  const { run, error } = useAction()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(noticeForm),
    defaultValues: post
      ? { destination: post.audience, title: post.title, body: post.body, important: post.important }
      : { destination: grants[0] ?? "", title: "", body: "", important: false },
  })
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(async (v) => {
        if (await run({ op: "publish", id: post?.id ?? null, ...v, visible: post?.visible ?? true })) {
          if (!post) reset()
          done?.()
        }
      })}
    >
      <label>
        קהל יעד
        <select {...register("destination")} disabled={!!post}>
          {(post ? [post.audience] : grants).map((a) => (
            <option key={a} value={a}>
              {audienceName(a, d)} · {scopes[a.split(":")[0]]}
            </option>
          ))}
        </select>
        {errors.destination && <small className="danger">{errors.destination.message}</small>}
      </label>
      <label>
        כותרת
        <Input {...register("title")} maxLength={160} />
        {errors.title && <small className="danger">{errors.title.message}</small>}
      </label>
      <label>
        תוכן
        <textarea {...register("body")} maxLength={8000} rows={5} />
        {errors.body && <small className="danger">{errors.body.message}</small>}
      </label>
      <label className="row">
        <input type="checkbox" {...register("important")} />
        הודעה חשובה (מוצגת גם בדף הבית)
      </label>
      {error && <small className="danger">{error}</small>}
      <Button disabled={isSubmitting}>{post ? "שמירת שינויים" : "פרסום"}</Button>
    </form>
  )
}
function Post({ n, d, children }: { n: Notice; d: Data; children?: React.ReactNode }) {
  return (
    <article className={"card stack" + (n.visible ? "" : " past")}>
      <div className="row wrapline">
        <span className="tag">{audienceName(n.audience, d)}</span>
        {n.important && <span className="tag">חשוב</span>}
        {!n.visible && <span className="tag">מוסתרת</span>}
      </div>
      <h3>{n.title}</h3>
      <p className="excerpt" style={{ whiteSpace: "pre-wrap" }}>
        {n.body}
      </p>
      <small>
        {n.author_name} · {local(n.published_at, "dd.MM.yy · HH:mm")}
      </small>
      {children}
    </article>
  )
}
export default function Announcements({ d }: { d: Data }) {
  const [tab, setTab] = useState(0)
  const admin = d.roles.includes("admin")
  const { run, error } = useAction()
  const feed = useQuery<{ feed: Notice[]; grants: string[] }>({
    queryKey: ["course", "notices", "feed"],
    queryFn: () => request("notices"),
    staleTime: 30000,
  })
  const grants = feed.data?.grants ?? []
  const manage = useQuery<{ feed: Notice[] }>({
    queryKey: ["course", "notices", "manage"],
    queryFn: () => request("notices?mode=manage"),
    enabled: tab === 1,
  })
  const managing = admin || grants.length > 0
  return (
    <section className="narrow stack">
      <h1 className="row">
        <Megaphone /> לוח מודעות
      </h1>
      {managing && (
        <div className="tabs">
          {["הודעות", "ניהול ופרסום"].map((v, i) => (
            <button key={v} className={tab === i ? "active" : ""} onClick={() => setTab(i)}>
              {v}
            </button>
          ))}
        </div>
      )}
      {tab === 0 && (
        <>
          {feed.isLoading && <p>טוענים הודעות…</p>}
          {feed.isError && <p className="danger">טעינת ההודעות נכשלה</p>}
          {feed.data && !feed.data.feed.length && <p className="empty">אין הודעות עבורך כרגע</p>}
          {feed.data?.feed.map((n) => (
            <Post key={n.id} n={n} d={d} />
          ))}
        </>
      )}
      {tab === 1 && managing && (
        <>
          {grants.length > 0 ? (
            <details className="card" open>
              <summary>הודעה חדשה</summary>
              <Composer d={d} grants={grants} />
            </details>
          ) : (
            <p>אין לך הרשאת פרסום. אפשר להסתיר הודעות קיימות. הרשאות פרסום ניתנות דרך ניהול המערכת.</p>
          )}
          {error && <small className="danger">{error}</small>}
          {manage.data?.feed.map((n) => {
            const own = n.author === d.uid && grants.includes(n.audience)
            return (
              <Post key={n.id} n={n} d={d}>
                <div className="row wrapline">
                  {(own || n.visible) && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        run({ op: "publish", id: n.id, destination: n.audience, title: n.title, body: n.body, important: n.important, visible: !n.visible })
                      }
                    >
                      {n.visible ? <EyeOff size={16} /> : <Eye size={16} />}
                      {n.visible ? "הסתרה" : "הצגה"}
                    </Button>
                  )}
                </div>
                {own && (
                  <details>
                    <summary>עריכה</summary>
                    <Composer d={d} grants={grants} post={n} />
                  </details>
                )}
              </Post>
            )
          })}
          {manage.data && !manage.data.feed.length && <p className="empty">אין הודעות לניהול</p>}
        </>
      )}
    </section>
  )
}
export function PublishingGrants({ d }: { d: Data }) {
  const people = d.extra?.people ?? []
  const [person, setPerson] = useState(""),
    [search, find] = useState(""),
    [destination, setDestination] = useState("")
  const { run, error } = useAction()
  const grants = useQuery<Grant[]>({ queryKey: ["course", "notices", "grants"], queryFn: () => request("notices?mode=grants") })
  const chosen = people.find((p) => p.id === person)
  const options = chosen ? audiencesOf(chosen.team_id, d) : []
  const name = (id: string | null) => {
    const p = people.find((x) => x.id === id)
    return p ? p.first_name + " " + p.last_name : "משתמש"
  }
  return (
    <div className="stack">
      <p>הרשאת פרסום ניתנת במפורש לכל אדם ולכל קהל. תפקיד ניהולי לבדו אינו מאפשר פרסום. ניתן להעניק רק קהל שהאדם משתייך אליו.</p>
      <form
        className="card stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (person && destination && (await run({ op: "grant", person, destination, enabled: true }))) setDestination("")
        }}
      >
        <label>
          חיפוש לפי שם
          <Input value={search} onChange={(e) => find(e.target.value)} />
        </label>
        <label>
          משתמש
          <select
            value={person}
            onChange={(e) => {
              setPerson(e.target.value)
              setDestination("")
            }}
          >
            <option value="">בחירה</option>
            {people
              .filter((p) => p.active && (p.first_name + " " + p.last_name).includes(search))
              .slice(0, 50)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} · {d.teams.find((t) => t.id === p.team_id)?.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          קהל
          <select value={destination} onChange={(e) => setDestination(e.target.value)} disabled={!chosen}>
            <option value="">בחירה</option>
            {options.map((a) => (
              <option key={a} value={a}>
                {audienceName(a, d)} · {scopes[a.split(":")[0]]}
              </option>
            ))}
          </select>
        </label>
        {error && <small className="danger">{error}</small>}
        <Button disabled={!person || !destination}>הענקת הרשאה</Button>
      </form>
      <h2>הרשאות פעילות</h2>
      {grants.data && !grants.data.length && <p className="empty">אין הרשאות פרסום</p>}
      {grants.data?.map((g) => (
        <div className="card row" key={g.user_id + g.audience}>
          <span>
            {name(g.user_id)} · {audienceName(g.audience, d)}
          </span>
          <Button
            variant="ghost"
            className="ms-auto"
            aria-label="ביטול הרשאה"
            onClick={() => run({ op: "grant", person: g.user_id, destination: g.audience, enabled: false })}
          >
            <Trash2 size={16} />
          </Button>
        </div>
      ))}
    </div>
  )
}
