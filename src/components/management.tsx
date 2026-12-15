import { Calendars } from "./calendars"
import { PublishingGrants } from "./announcements"
import { useState } from "react"
import { Button } from "./ui/button"
import { Props, request, scopes, roles } from "@/lib/client"
import { local } from "@/lib/time"
import { Content, Deadlines, Editor, Field } from "./forms"
import type { Tables } from "@/types/db"
function Positions({ d, send, user }: Props & { user: string }) {
  const e = d.extra!
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault()
        const values = new FormData(event.currentTarget).getAll("pos").map((v) => {
          const [position, scope] = String(v).split(":")
          return { position: Number(position), scope }
        })
        send({ op: "positions", user, values })
      }}
    >
      {e.positions.map((p) => (
        <fieldset key={p.id}>
          <legend>{p.name}</legend>
          <div className="row wrapline">
            {Object.entries(scopes).map(([scope, name]) => (
              <label className="row" key={scope}>
                <input
                  type="checkbox"
                  name="pos"
                  defaultChecked={e.selected.some((s) => s.user_id === user && s.position_id === p.id && s.scope === scope)}
                  value={p.id + ":" + scope}
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Button>שמירת תפקידים</Button>
    </form>
  )
}
function Member({ p, d, send, admin }: { p: Tables<"profiles">; admin: boolean } & Props) {
  const e = d.extra!
  const positions = e.selected.filter((x) => x.user_id === p.id).map((x) => e.positions.find((y) => y.id === x.position_id)?.name + " · " + scopes[x.scope])
  const name = p.first_name + " " + p.last_name
  return !admin ? (
    <div className="card">
      <b>{name}</b>
      <p>{positions.join(", ") || "ללא תפקיד נוסף"}</p>
    </div>
  ) : (
    <details className="card">
      <summary>
        {name} · {d.teams.find((t) => t.id === p.team_id)?.name} {!p.active && "· חסום"}
      </summary>
      <div className="stack">
        <p>{positions.join(", ")}</p>
        {p.id !== d.uid && (
          <>
            <label>
              שיוך לצוות
              <select
                value={p.team_id}
                onChange={(ev) => {
                  if (confirm("שינוי צוות יסיר הרשאות ניהול מקומיות. להמשיך?"))
                    send({ op: "profile", user: p.id, active: p.active, team: Number(ev.target.value) })
                }}
              >
                {d.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="outline" onClick={() => send({ op: "profile", user: p.id, team: p.team_id, active: !p.active })}>
              {p.active ? "חסימת גישה" : "הפעלת גישה"}
            </Button>
            {Object.entries(roles).map(([role, name]) => {
              const has = e.roles.some((x) => x.user_id === p.id && x.role === role)
              return (
                <Button variant="outline" key={role} onClick={() => send({ op: "role", user: p.id, role, grant: !has })}>
                  {has ? "ביטול הרשאת " : "אישור הרשאת "}
                  {name}
                </Button>
              )
            })}
          </>
        )}
        <details>
          <summary>עריכת תפקידים</summary>
          <Positions d={d} send={send} user={p.id} />
        </details>
      </div>
    </details>
  )
}
function Code({ id, send, admin }: Pick<Props, "send"> & { id: string; admin: boolean }) {
  const [code, set] = useState(""),
    [note, noteSet] = useState("")
  return (
    <div className="row wrapline">
      {code ? (
        <>
          <bdi>{code}</bdi>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code)
                noteSet("הועתק")
              } catch {
                noteSet("יש להעתיק ידנית")
              }
            }}
          >
            העתקה
          </Button>
          <button onClick={() => set("")}>הסתרה</button>
        </>
      ) : (
        <Button
          onClick={async () => {
            try {
              set(await request("action", { op: "reveal", id }))
              noteSet("")
            } catch {
              noteSet("הקוד אינו זמין")
            }
          }}
        >
          הצגת קוד
        </Button>
      )}
      {admin && (
        <Button variant="outline" onClick={() => confirm("לבטל את הקוד?") && send({ op: "revoke", id })}>
          ביטול קוד
        </Button>
      )}
      {note}
    </div>
  )
}
function Organization({ d, send }: Props) {
  return (
    <>
      <Editor title="תאריכי הקורס" base={{ op: "course" }} send={send}>
        <Field type="date" name="starts" label="התחלה" value={d.dates.starts} />
        <Field type="date" name="ends" label="סיום" value={d.dates.ends} />
      </Editor>
      <h2>פלוגות</h2>
      {[undefined, ...d.companies].map((c) => (
        <Editor key={c?.id || 0} title={c?.name || "הוספת פלוגה"} base={{ op: "company", key: c?.id }} send={send}>
          <Field name="name" label="שם פלוגה" value={c?.name} />
          <Field name="color" label="צבע" type="color" value={c?.color} />
        </Editor>
      ))}
      <h2>צוותים</h2>
      {[undefined, ...d.teams].map((t) => (
        <Editor
          key={t?.id || 0}
          title={t ? t.name + " · " + d.companies.find((c) => c.id === t.company_id)?.name : "הוספת צוות"}
          base={{ op: "team", key: t?.id }}
          send={send}
        >
          <Field name="name" label="שם צוות" value={t?.name} />
          <label>
            פלוגה
            <select name="company" defaultValue={t?.company_id}>
              {d.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </Editor>
      ))}
      <h2>תפקידים</h2>
      {[undefined, ...d.extra!.positions].map((p) => (
        <Editor key={p?.id || 0} title={p?.name || "הוספת תפקיד"} base={{ op: "position", key: p?.id }} send={send}>
          <Field name="name" label="שם תפקיד" value={p?.name} />
        </Editor>
      ))}
    </>
  )
}
export default function Management({ d, send, view }: Props & { view: string }) {
  const [tab, change] = useState(() => (location.search.includes("calendar=") ? (view === "admin" ? 5 : 3) : 0)),
    [team, pick] = useState(0),
    [company, setCompany] = useState(0),
    [status, filter] = useState(""),
    [search, find] = useState(""),
    [size, more] = useState(25)
  const admin = view === "admin",
    e = d.extra
  if (view === "deputy" && d.roles.includes(view))
    return (
      <section className="narrow stack">
        <h1>סמ״פ · פלוגת {d.company.name}</h1>
        <Calendars view={view} />
        <p>הצוותים בפלוגה שלך</p>
        {d.teams
          .filter((t) => t.company_id === d.company.id)
          .map((t) => (
            <div key={t.id} className="card">
              {t.name}
            </div>
          ))}
      </section>
    )
  if (!e || (view !== "profile" && !d.roles.includes(view))) return <p>אין הרשאה</p>
  if (view === "profile")
    return (
      <section className="narrow stack">
        <h1>
          {d.profile.first_name} {d.profile.last_name}
        </h1>
        <p>
          {d.team.name} · פלוגת {d.company.name}
        </p>
        <div className="card stack">
          <h2>התפקידים שלי</h2>
          <Positions d={d} send={send} user={d.uid} />
        </div>
      </section>
    )
  const teams = d.teams.filter((t) => !company || t.company_id === company)
  const allowed = (id: number) => (admin ? (!team || team === id) && teams.some((t) => t.id === id) : id === d.team.id)
  const people = e.people.filter((p) => allowed(p.team_id) && (p.first_name + " " + p.last_name).includes(search))
  const codes = e.codes.filter((c) => allowed(c.team_id) && (!status || status === (c.redeemed_at ? "נוצל" : c.revoked_at ? "בוטל" : "פעיל")))
  return (
    <section className="narrow stack">
      <h1>{admin ? "ניהול מערכת" : "ניהול " + d.team.name}</h1>
      <div className="tabs wrapline">
        {["חברים", "הזמנות", "מועדי הגשה", ...(admin ? ["מסגרות וקורס", "תוכן"] : []), "יומנים", ...(admin ? ["הרשאות פרסום"] : [])].map((v, i) => (
          <button
            className={i === tab ? "active" : ""}
            key={v}
            onClick={() => {
              change(i)
              pick(0)
              setCompany(0)
              more(25)
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {admin && tab < 3 && (
        <div className="row wrapline">
          <label>
            פלוגה
            <select
              value={company}
              onChange={(ev) => {
                setCompany(+ev.target.value)
                pick(0)
              }}
            >
              <option value="0">כל הפלוגות</option>
              {d.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            צוות
            <select value={team || (tab === 2 ? teams[0]?.id : 0)} onChange={(ev) => pick(+ev.target.value)}>
              {tab !== 2 && <option value="0">כל הצוותים</option>}
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {tab === 0 && (
        <>
          <label>
            חיפוש לפי שם
            <input type="search" value={search} onChange={(ev) => find(ev.target.value)} />
          </label>
          <small>{people.length} חברים</small>
          {people.slice(0, size).map((p) => (
            <Member key={p.id} {...{ p, d, send, admin }} />
          ))}
          {size < people.length && <Button onClick={() => more(size + 25)}>הצגת עוד</Button>}
        </>
      )}
      {tab === 1 && (
        <>
          {admin && (
            <Editor title="יצירת קודי הזמנה" base={{ op: "generate" }} send={send}>
              <label>
                צוות יעד
                <select name="team" defaultValue={team || teams[0]?.id}>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <Field name="count" label="מספר קודים (עד 100)" type="number" value="1" />
            </Editor>
          )}
          <label>
            מצב קוד
            <select value={status} onChange={(ev) => filter(ev.target.value)}>
              <option value="">הכול</option>
              {["פעיל", "נוצל", "בוטל"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {!codes.length && <p>אין קודים להצגה</p>}
          {codes.map((c) => {
            const u = e.people.find((x) => x.id === c.redeemed_by)
            return (
              <div key={c.id} className="card stack">
                <b>{d.teams.find((t) => t.id === c.team_id)?.name}</b>
                {c.redeemed_at ? (
                  "נוצל · " + (u ? u.first_name + " " + u.last_name : "משתמש") + " · " + local(c.redeemed_at, "dd.MM.yy HH:mm")
                ) : c.revoked_at ? (
                  "בוטל"
                ) : (
                  <Code id={c.id} send={send} admin={admin} />
                )}
              </div>
            )
          })}
        </>
      )}
      {tab === 2 && <Deadlines d={d} send={send} team={admin ? team || teams[0]?.id : d.team.id} />}
      {tab === 3 && admin && <Organization d={d} send={send} />}
      {tab === (admin ? 5 : 3) && <Calendars view={view} />}
      {tab === 4 && admin && <Content d={d} send={send} />}
      {tab === 6 && admin && <PublishingGrants d={d} />}
    </section>
  )
}
