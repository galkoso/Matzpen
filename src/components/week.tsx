import { useState, useEffect, useRef, useCallback } from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Copy, LockKeyhole, Plus } from "lucide-react"
import { local, shift, sunday, utc } from "@/lib/time"
import { request } from "@/lib/client"
import { type Draft, type Change, type WeekData, eventsForDay, record, adjustment } from "@/modules/week"
import { Button } from "./ui/button"
function changesFor(data: WeekData, date: string) {
  const changes = data.notes.find((n) => n.kind === "day" && n.on_date === date)?.adjustments
  return adjustment.array().safeParse(changes).data ?? []
}
function Editor({ initial, events, dirtyRef, reload }: { reload: () => void; initial: Draft; events: WeekData["events"]; dirtyRef: React.RefObject<boolean> }) {
  const [draft, set] = useState(initial),
    [status, show] = useState<"saved" | "waiting" | "saving" | "failed" | "conflict">("saved")
  const [copy, copied] = useState("")
  const latest = useRef(initial)
  const [revision, updateRevision] = useState(initial.revision)
  const locked = useRef(false)
  function edit(patch: Partial<Draft>) {
    latest.current = { ...latest.current, ...patch }
    set(latest.current)
    dirtyRef.current = true
    copied("")
    if (!locked.current && status !== "conflict") show("waiting")
  }
  const save = useCallback(async () => {
    if (locked.current) return
    locked.current = true
    show("saving")
    const sent = latest.current
    try {
      const res = await fetch("/api/week", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...sent, revision }),
        signal: AbortSignal.timeout(15000),
      })
      if (res.status === 409) {
        show("conflict")
        return
      }
      if (!res.ok) throw Error()
      updateRevision((await res.json()).revision)
      dirtyRef.current = sent !== latest.current
      show(dirtyRef.current ? "waiting" : "saved")
    } catch {
      show("failed")
    } finally {
      locked.current = false
    }
  }, [dirtyRef, revision])
  useEffect(() => {
    if (status !== "waiting") return
    const t = setTimeout(save, 650)
    return () => clearTimeout(t)
  }, [draft, status, save])
  const daily = draft.kind === "day"
  const entries = record(eventsForDay(events, draft.date), draft.changes)
  function update(item: Change, patch: Partial<Change>) {
    const next = { ...item, ...patch }
    const rest = draft.changes.filter((c) => c.key !== item.key)
    edit({ changes: [...rest, next] })
  }
  return (
    <section className="card stack">
      <div className="row wrapline">
        <h2>{daily ? "תיעוד יומי" : "סכמ״ש"}</h2>
        <span className="tag ms-auto" role="status">
          {
            {
              saved: revision ? "נשמר" : "טיוטה חדשה",
              waiting: "ממתין לשמירה",
              saving: "שומר…",
              failed: "השמירה נכשלה",
              conflict: "קיימת גרסה חדשה יותר",
            }[status]
          }
        </span>
      </div>
      {daily && <small>איך היה לי היום? מה למדתי ומה ארצה לשפר?</small>}
      <textarea
        aria-label={daily ? "יומן אישי" : "סיכום שבועי"}
        className="journal"
        maxLength={20000}
        placeholder={daily ? "מה היה משמעותי עבורי היום?" : "מה אני לוקח מהשבוע הזה?"}
        value={draft.body}
        onChange={(e) => edit({ body: e.target.value })}
      />
      {status === "failed" && <Button onClick={save}>ניסיון שמירה נוסף</Button>}
      {(status === "conflict" || status === "failed") && (
        <>
          <p role="alert">הטיוטה שלך לא נדרסה. העתיקו אותה לפני טעינת הגרסה השמורה.</p>
          <Button
            variant="outline"
            onClick={() => {
              if (confirm("לטעון את הגרסה השמורה ולוותר על העריכה המקומית?")) {
                dirtyRef.current = false
                reload()
              }
            }}
          >
            טעינת הגרסה השמורה
          </Button>
        </>
      )}
      <div className="row wrapline">
        {status === "waiting" && <Button onClick={save}>שמירה עכשיו</Button>}
        {(!daily || status === "conflict" || status === "failed") && (
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText([draft.body, ...draft.changes.map((c) => (c.missed ? "לא התקיים · " : "") + c.title)].join("\n"))
                copied("הועתק")
              } catch {
                copied("לא ניתן להעתיק. יש לסמן את הטקסט ולהעתיק ידנית")
              }
            }}
          >
            <Copy size={16} />
            העתקה
          </Button>
        )}
        {copy}
      </div>
      {daily && (
        <>
          <h3>היום שלי בפועל</h3>
          <small>השינויים יופיעו רק אצלך, בלי לשנות את לוח הזמנים המשותף.</small>
          {entries.map((x) => (
            <div className="personal-event stack" key={x.key}>
              {x.original && <small>בתכנון · {x.original}</small>}
              <input
                aria-label={x.original ? "תיקון אישי" : "תוספת אישית"}
                maxLength={500}
                value={x.title}
                placeholder="מה הוספת ליום שלך?"
                onChange={(e) => update(x, { title: e.target.value })}
              />
              <div className="row wrapline">
                {x.original && (
                  <label className="row">
                    <input type="checkbox" checked={x.missed} onChange={(e) => update(x, { missed: e.target.checked })} />
                    לא התקיים
                  </label>
                )}
                {draft.changes.some((c) => c.key === x.key) && (
                  <Button variant="ghost" onClick={() => edit({ changes: draft.changes.filter((c) => c.key !== x.key) })}>
                    {x.original ? "ביטול תיקון" : "הסרה"}
                  </Button>
                )}
              </div>
            </div>
          ))}
          <Button
            variant="outline"
            disabled={draft.changes.length >= 100}
            onClick={() => edit({ changes: [...draft.changes, { key: crypto.randomUUID(), title: "", original: "", missed: false }] })}
          >
            <Plus size={16} />
            הוספת אירוע אישי
          </Button>
        </>
      )}
    </section>
  )
}
export default function Week({ uid, dirtyRef }: { uid: string; dirtyRef: React.RefObject<boolean> }) {
  const [date, pick] = useState(() => local(new Date())),
    [weekly, toggle] = useState(false)
  const start = sunday(date),
    key = weekly ? start : date
  const [version, bump] = useState(0)
  const query = useQuery<WeekData>({
    queryKey: ["private-week", uid, start, version],
    queryFn: () => request("week?date=" + start),
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault()
    }
    window.addEventListener("beforeunload", guard)
    return () => window.removeEventListener("beforeunload", guard)
  }, [dirtyRef])
  const open = useCallback(
    (day: string, week = weekly) => {
      if (dirtyRef.current) {
        alert("יש לסיים את השמירה לפני המעבר")
        return
      }
      pick(day)
      toggle(week)
      bump((n) => n + 1)
    },
    [dirtyRef, weekly],
  )
  const data = query.data
  const kind = weekly ? "week" : "day"
  const saved = data?.notes.find((n) => n.kind === kind && n.on_date === key)
  return (
    <section className="narrow stack">
      <h1>השבוע שלי</h1>
      <small>
        <LockKeyhole size={15} />
        פרטי · רק לך יש גישה לתוכן
      </small>
      <div className="tabs">
        {["תיעוד יומי", "סכמ״ש"].map((name, i) => (
          <button key={name} className={weekly === !!i ? "active" : ""} onClick={() => open(date, !!i)}>
            {name}
          </button>
        ))}
      </div>
      <div className="row wrapline week-nav">
        <button aria-label="הקודם" onClick={() => open(shift(date, weekly ? -7 : -1))}>
          <ChevronRight />
        </button>
        <b>{weekly ? local(utc(start), "dd.MM") + " – " + local(utc(shift(start, 6)), "dd.MM.yyyy") : local(utc(date), "EEEE, dd.MM.yyyy")}</b>
        <button aria-label="הבא" onClick={() => open(shift(date, weekly ? 7 : 1))}>
          <ChevronLeft />
        </button>
        <button className="ms-auto text-action" onClick={() => open(local(new Date()))}>
          היום
        </button>
      </div>
      {query.isError ? (
        <Button onClick={() => query.refetch()}>ניסיון טעינה נוסף</Button>
      ) : !data ? (
        <p>טוענים את השבוע…</p>
      ) : (
        <>
          <Editor
            reload={() => bump((n) => n + 1)}
            key={kind + key}
            dirtyRef={dirtyRef}
            events={data.events}
            initial={{ owner: uid, kind, date: key, body: saved?.body || "", revision: saved?.revision || 0, changes: weekly ? [] : changesFor(data, date) }}
          />
          {weekly &&
            Array.from({ length: 7 }, (_, i) => shift(start, i)).map((day) => {
              const entry = data.notes.find((n) => n.kind === "day" && n.on_date === day)
              const items = record(eventsForDay(data.events, day), changesFor(data, day))
              return (
                <article className="card stack" key={day}>
                  <div className="row">
                    <h3>{local(utc(day), "EEEE, dd.MM")}</h3>
                    <Button variant="ghost" className="ms-auto" value={day} onClick={(e) => open(e.currentTarget.value, false)}>
                      עריכת יום
                    </Button>
                  </div>
                  {items.map((x) => (
                    <div key={x.key}>
                      {x.missed && <span className="tag">לא התקיים</span>}
                      {x.original && x.original !== x.title && (
                        <small>
                          <s>{x.original}</s>
                        </small>
                      )}
                      <p>
                        {!x.original ? "תוספת · " : ""}
                        {x.title}
                      </p>
                    </div>
                  ))}
                  <p className="excerpt">{entry?.body || "אין תיעוד ליום זה"}</p>
                </article>
              )
            })}
        </>
      )}
    </section>
  )
}
