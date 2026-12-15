import { useState, useEffect, useRef, useMemo } from "react"
import { Bell, Plus, AlarmClock, Trash2, Pencil } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { request } from "@/lib/client"
import * as push from "@/lib/push"
import { local, utc } from "@/lib/time"
import type { Data } from "@/modules/data"
import { Button } from "./ui/button"
type Reminder = {
  id: string
  kind: string
  target: string | null
  title: string | null
  fire_at: string | null
  target_at: string | null
  minutes_before: number | null
}
type Target = { id: string; title: string; starts: string; source?: string; all_day?: boolean }
const kinds: Record<string, string> = { event: "אירוע", task: "משימה", assignment: "מטלה" }
const stamp = (time: string) => local(time, "dd.MM.yy · HH:mm")
function useReminders(uid: string) {
  return useQuery<Reminder[]>({
    queryKey: ["course", "reminders", uid],
    queryFn: () => request("reminders"),
    gcTime: 0,
    staleTime: 30000,
    refetchOnWindowFocus: "always",
    refetchInterval: (q) => (q.state.data?.length ? 300000 : false),
  })
}
const pref = (uid: string) => "matzpen-browser-" + uid
export function ReminderBar({ uid, now, go }: { uid: string; now: Date; go: (s: string) => void }) {
  const { data } = useReminders(uid)
  const due = useMemo(() => data?.filter((x) => x.fire_at && Date.parse(x.fire_at) <= +now && Date.parse(x.fire_at) > +now - 86400000) ?? [], [data, now])
  const seen = useRef(new Set<string>())
  useEffect(() => {
    if (!("Notification" in window) || Notification.permission !== "granted" || localStorage.getItem(pref(uid)) !== "yes") return
    for (const r of due) {
      const key = r.id + r.fire_at
      if (seen.current.has(key) || +now - Date.parse(r.fire_at!) > 60000) continue
      seen.current.add(key)
      try {
        new Notification("מצפן · הגיעה תזכורת חדשה", { tag: r.id })
      } catch {
        /* Mobile browsers may require Web Push. In-app delivery remains available. */
      }
    }
  }, [due, now, uid])
  if (!due.length) return null
  return (
    <button className="card row notice" onClick={() => go("reminders")}>
      <Bell size={18} />
      תזכורות מהיממה האחרונה · {due.length}
    </button>
  )
}
function PushSettings() {
  const [mode, setMode] = useState<Awaited<ReturnType<typeof push.state>> | "loading">("loading")
  const [note, setNote] = useState("")
  useEffect(() => {
    push.state().then(setMode, () => setMode("unsupported"))
  }, [])
  if (mode === "loading" || mode === "unconfigured") return null
  return (
    <div className="stack">
      <b>התראות כשהאפליקציה סגורה</b>
      {mode === "unsupported" ? (
        <p>הדפדפן הזה אינו תומך בהתראות כשהאפליקציה סגורה. באייפון, הוסיפו את מצפן למסך הבית (iOS 16.4 ומעלה) ופתחו אותו משם.</p>
      ) : mode === "blocked" ? (
        <p>ההתראות חסומות בהגדרות הדפדפן. אפשר לאשר אותן מחדש בהגדרות האתר.</p>
      ) : (
        <>
          <p>{mode === "on" ? "המכשיר הזה יקבל התראה כשתזכורת מגיעה, גם כשמצפן סגור." : "קבלו התראה במכשיר הזה כשתזכורת מגיעה, גם כשמצפן סגור."}</p>
          <Button
            variant="outline"
            onClick={async () => {
              setNote("")
              try {
                if (mode === "on") await push.disable()
                else await push.enable()
                setMode(await push.state())
              } catch (e) {
                setNote((e as Error).message || "ההפעלה נכשלה")
              }
            }}
          >
            {mode === "on" ? "כיבוי התראות במכשיר זה" : "הפעלת התראות במכשיר זה"}
          </Button>
        </>
      )}
      {note && <small className="danger">{note}</small>}
      <small>ההתראה מציגה טקסט כללי בלבד. פרטי התזכורת נשארים באפליקציה.</small>
    </div>
  )
}
function BrowserSettings({ uid }: { uid: string }) {
  const [active, set] = useState(() => localStorage.getItem(pref(uid)) === "yes")
  const [note, info] = useState("")
  return (
    <details className="card">
      <summary>הגדרות התראות</summary>
      <div className="stack">
        <p>התזכורות מופיעות באפליקציה. כאן אפשר להפעיל התראות דפדפן כשהאפליקציה פתוחה, והתראות למכשיר כשהיא סגורה.</p>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              if (!active && (!("Notification" in window) || (await Notification.requestPermission()) !== "granted")) throw Error()
              if (!active) new Notification("מצפן · התראות הדפדפן הופעלו")
              localStorage.setItem(pref(uid), active ? "no" : "yes")
              set(!active)
              info("")
            } catch {
              info("התראות דפדפן חסומות או אינן נתמכות. התזכורות באפליקציה נשארות פעילות.")
            }
          }}
        >
          {active ? "כיבוי התראות דפדפן" : "הפעלת התראות דפדפן"}
        </Button>
        {note && <p role="status">{note}</p>}
        <PushSettings />
      </div>
    </details>
  )
}
function Form({ d, entry, close, save }: { d: Data; entry?: Reminder; close: () => void; save: (body: object) => Promise<void> }) {
  const [kind, choose] = useState(entry?.kind || "task"),
    [date, pick] = useState(local(entry?.target_at || new Date())),
    [selected, select] = useState(entry?.target || "")
  const [fixed, mode] = useState(entry?.minutes_before === null)
  const [error, setError] = useState("")
  const events = useQuery<Target[]>({
    queryKey: ["targets", d.uid, date],
    queryFn: () => request("reminders?date=" + date),
    enabled: kind === "event" && !!date,
    gcTime: 0,
  })
  const options =
    kind === "event"
      ? events.data || []
      : d.deadlines
          .filter((x) => x.team_id === d.team.id)
          .flatMap((x) => {
            const w = d.work.find((w) => w.id === x.item_id && w.kind === kind)
            return w ? [{ id: w.id, title: w.title, starts: x.due }] : []
          })
  const target = options.find((x) => x.id === selected)
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault()
        const values = new FormData(e.currentTarget),
          value = String(values.get("instant"))
        if (!target) return
        const instant = fixed ? utc(value) : null,
          minutes = fixed ? null : Number(values.get("minutes"))
        if (instant && local(instant, "yyyy-MM-dd'T'HH:mm") !== value) {
          setError("השעה אינה קיימת במעבר לשעון קיץ")
          return
        }
        if ((instant ? Date.parse(instant) : Date.parse(target.starts) - Number(minutes) * 60000) <= Date.now()) {
          setError("יש לבחור מועד תזכורת עתידי")
          return
        }
        save({ op: "save", id: entry?.id || null, kind, target: target.id, minutes, instant })
      }}
    >
      <h2>{entry ? "עריכת תזכורת" : "תזכורת חדשה"}</h2>
      <label>
        סוג פריט
        <select
          value={kind}
          onChange={(e) => {
            choose(e.target.value)
            select("")
          }}
        >
          {Object.entries(kinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {kind === "event" && (
        <>
          <label>
            תאריך האירוע
            <input
              type="date"
              value={date}
              required
              onChange={(e) => {
                pick(e.target.value)
                select("")
              }}
            />
          </label>
          {events.isError ? (
            <Button type="button" onClick={() => events.refetch()}>
              ניסיון טעינה נוסף
            </Button>
          ) : (
            !events.isFetching && !options.length && <p>אין אירועים ביום זה</p>
          )}
        </>
      )}
      <label>
        בחירת פריט
        <select value={selected} required onChange={(e) => select(e.target.value)}>
          <option value="">בחרו פריט</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title} · {stamp(o.starts)}
              {kind === "event" && !("source" in o && o.source) ? " · הדגמה" : ""}
            </option>
          ))}
        </select>
      </label>
      <label>
        מתי להזכיר?
        <select value={fixed ? "fixed" : "relative"} onChange={(e) => mode(e.target.value === "fixed")}>
          <option value="relative">לפני {kind === "event" ? "האירוע" : "מועד ההגשה"}</option>
          <option value="fixed">תאריך ושעה קבועים</option>
        </select>
      </label>
      {fixed ? (
        <label>
          מועד התזכורת
          <input type="datetime-local" required name="instant" defaultValue={entry?.fire_at ? local(entry.fire_at, "yyyy-MM-dd'T'HH:mm") : ""} />
        </label>
      ) : (
        <label>
          מספר דקות מראש
          <input name="minutes" type="number" min="0" max="525600" required defaultValue={entry?.minutes_before ?? 30} />
        </label>
      )}
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      <Button disabled={!target}>שמירת תזכורת</Button>
      <Button type="button" variant="outline" onClick={close}>
        ביטול
      </Button>
    </form>
  )
}
export default function Reminders({ d, now }: { d: Data; now: Date }) {
  const query = useReminders(d.uid),
    cache = useQueryClient()
  const [edit, set] = useState<Reminder | "new" | null>(null),
    [busy, lock] = useState(false),
    [message, show] = useState("")
  async function save(body: object) {
    if (busy) return
    lock(true)
    try {
      await request("reminders", body)
      await cache.invalidateQueries({ queryKey: ["course", "reminders", d.uid] })
      set(null)
      show("התזכורות עודכנו")
    } catch {
      show("הפעולה נכשלה. נסו שוב")
    } finally {
      lock(false)
    }
  }
  return (
    <section className="narrow stack" aria-busy={busy}>
      <h1>התזכורות שלי</h1>
      <BrowserSettings uid={d.uid} />
      {message && <p role="status">{message}</p>}
      {edit ? (
        <Form d={d} entry={edit === "new" ? undefined : edit} close={() => set(null)} save={save} />
      ) : (
        <Button
          onClick={() => {
            show("")
            set("new")
          }}
        >
          <Plus size={16} />
          הוספת תזכורת
        </Button>
      )}
      {query.isError ? (
        <Button onClick={() => query.refetch()}>ניסיון טעינה נוסף</Button>
      ) : !query.data ? (
        <p>טוענים…</p>
      ) : (
        !edit &&
        ["תזכורות קרובות", "תזכורות קודמות"].map((heading, i) => {
          const group = query.data.filter((x) => (!x.fire_at || Date.parse(x.fire_at) <= +now) === !!i)
          if (i) group.reverse()
          return (
            <div className="stack" key={heading}>
              <h2>{heading}</h2>
              {!group.length && <p>אין תזכורות להצגה</p>}
              {group.map((x) => (
                <article className="card stack" key={x.id}>
                  <span className="tag">{kinds[x.kind]}</span>
                  <h3>{x.title || "הפריט אינו זמין"}</h3>
                  {x.fire_at && (
                    <p className="row">
                      <AlarmClock size={18} />
                      {stamp(x.fire_at)} {x.minutes_before !== null && " · " + x.minutes_before + " דקות מראש"}
                    </p>
                  )}
                  <div className="row">
                    <Button
                      variant="outline"
                      onClick={() => {
                        set(x)
                        show("")
                        window.scrollTo(0, 0)
                      }}
                    >
                      <Pencil size={16} />
                      עריכה
                    </Button>
                    <Button variant="ghost" onClick={() => confirm("למחוק את התזכורת?") && save({ op: "remove", id: x.id })}>
                      <Trash2 size={16} />
                      מחיקה
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )
        })
      )}
    </section>
  )
}
