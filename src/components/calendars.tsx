import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarPlus, RefreshCw, Unplug, CalendarCheck, CalendarDays } from "lucide-react"
import { request } from "@/lib/client"
import { local } from "@/lib/time"
import type { Connection, Selection, Summary } from "@/modules/calendar/types"
import { Button } from "./ui/button"
const statuses = { connected: "מחובר", disconnected: "לא מחובר", reauth: "נדרש חיבור מחדש", syncing: "בסנכרון", failed: "הסנכרון נכשל" }
const problems: Record<string, string> = {
  quota: "מגבלת בקשות בשירות היומן",
  reauth: "ההרשאה אינה בתוקף",
  temporary: "שירות היומן אינו זמין כרגע",
  invalid: "התקבל מידע לא תקין",
  duplicate: "היומן מחובר למסגרת אחרת",
}
type Setup = { mode: "mock" | "off" | "google"; connections: Connection[] }
const kind = (scope: string) => (scope.startsWith("team:") ? "צוות" : "פלוגה")
const date = (s: string) => local(s, "dd.MM.yyyy · HH:mm")
export function Freshness({ calendars, now }: { calendars: Summary[]; now: Date }) {
  const connected = calendars.filter((c) => c.provider)
  const stale = connected.some((c) => c.status === "failed" || c.status === "reauth" || !c.synced || now.getTime() - Date.parse(c.synced) > 900000)
  return (
    <div className="sync-info">
      {!connected.length ? (
        <small>אין יומנים מחוברים</small>
      ) : (
        <>
          {connected.map((c) => (
            <small key={c.scope}>
              <CalendarCheck size={15} />
              {kind(c.scope)} · סנכרון אחרון {c.synced ? date(c.synced) : "טרם הושלם"}
            </small>
          ))}
          {stale && (
            <p role="status" className="danger">
              ייתכן שלוח הזמנים אינו מעודכן
            </p>
          )}
        </>
      )}
    </div>
  )
}
export function Calendars({ view }: { view: string }) {
  const cache = useQueryClient()
  const [selection, setSelection] = useState<Selection>()
  const [busy, setBusy] = useState(""),
    [message, setMessage] = useState(""),
    [filter, setFilter] = useState("")
  const query = useQuery<Setup>({ queryKey: ["calendars"], queryFn: () => request("calendar"), gcTime: 0, retry: 1 })
  const params = new URLSearchParams(location.search)
  const scope = params.get("calendar"),
    id = params.get("selection")
  const resumed = useQuery<Selection>({
    queryKey: ["pending", scope, id],
    queryFn: () => request("calendar", { op: "options", scope, id }),
    enabled: !!scope && !!id,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const pending = selection || resumed.data
  function cancel() {
    setSelection(undefined)
    if (scope) history.replaceState(null, "", "/")
  }
  async function act(c: Connection, op: string, index?: number) {
    if (busy) return
    if (op === "disconnect" && !confirm("לנתק את היומן ולהסיר את האירועים שלו מלוח הזמנים?")) return
    setBusy(c.scope)
    setMessage("")
    try {
      const res = await request("calendar", { op, scope: c.scope, id: pending?.id, index })
      if (res.url) {
        location.assign(res.url)
        return
      }
      if (op === "start") {
        setSelection(res)
        return
      }
      cancel()
      setMessage(op === "disconnect" ? "היומן נותק" : "הסנכרון הושלם")
      await cache.invalidateQueries({ queryKey: ["course"] })
    } catch (e) {
      setMessage(e instanceof TypeError ? "אין חיבור לרשת. נסו שוב" : (e as Error).message)
      if (op === "connect") cancel()
    } finally {
      setBusy("")
      await query.refetch()
    }
  }
  if (query.isError) return <Button onClick={() => query.refetch()}>ניסיון נוסף לטעינת היומנים</Button>
  if (!query.data) return <p>טוענים יומנים…</p>
  const { mode, connections } = query.data
  const list = connections.filter((c) => view === "admin" || (view === "manager" ? c.scope.startsWith("team:") : c.scope.startsWith("company:")))
  const visible = list.filter((c) => !filter || c.name.includes(filter) || c.label?.includes(filter) || c.owner?.includes(filter))
  return (
    <section className="stack">
      <div className="row">
        <CalendarDays />
        <h2>ניהול יומנים</h2>
        <Button variant="ghost" className="ms-auto" onClick={() => query.refetch()}>
          רענון
        </Button>
      </div>
      {mode === "mock" ? (
        <p>סביבת הדגמה · היומנים והאירועים פיקטיביים. אין חיבור ל־Google.</p>
      ) : mode === "off" ? (
        <p>חיבור Google Calendar לא הוגדר בסביבה זו.</p>
      ) : (
        <p>הרשאת קריאה בלבד. רק האירועים מהיומן שייבחר יוצגו לחברי המסגרת.</p>
      )}
      {view === "admin" && (
        <>
          <p>
            {list.filter((c) => c.status === "connected").length} מתוך {list.length} יומנים מחוברים
          </p>
          <label>
            חיפוש מסגרת, אחראי או יומן
            <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </label>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {resumed.isError && <p className="danger">תוקף הבחירה פג. התחילו מחדש</p>}
      {!visible.length && <p>לא נמצאו יומנים</p>}
      {visible
        .sort((a, b) => Number(b.scope === pending?.scope) - Number(a.scope === pending?.scope))
        .map((c) => (
          <article className="card stack" key={c.scope}>
            <div className="row wrapline">
              <h3>
                {kind(c.scope) === "פלוגה" ? "פלוגת " : ""}
                {c.name}
              </h3>
              <span className="tag ms-auto">{busy === c.scope ? "בתהליך…" : statuses[c.status]}</span>
            </div>
            {c.label && (
              <>
                <b>{c.label}</b>
                <small>אחריות · {c.owner}</small>
              </>
            )}
            {c.synced && <small>סנכרון אחרון · {date(c.synced)}</small>}
            {c.problem && <p className="danger">{problems[c.problem] || "הסנכרון נכשל"}</p>}
            {c.provider && c.status === "failed" && c.retry && <small>ניסיון חוזר החל מ־{date(c.retry)}</small>}
            {pending?.scope === c.scope ? (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  act(c, "connect", Number(new FormData(e.currentTarget).get("index")))
                }}
              >
                {pending.labels.length ? (
                  <>
                    <label>
                      בחירת יומן
                      <select name="index" defaultValue="" required>
                        <option value="" disabled>
                          בחרו יומן
                        </option>
                        {pending.labels.map((x, i) => (
                          <option value={i} key={i}>
                            {x}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p>
                      האירועים יוצגו לכל חברי ה{kind(c.scope)}. {c.provider && "היומן הקיים יוחלף לאחר סנכרון מוצלח."}
                    </p>
                    <Button disabled={!!busy}>אישור וסנכרון</Button>
                  </>
                ) : (
                  <p>אין יומנים זמינים בחשבון</p>
                )}
                <Button type="button" variant="outline" onClick={cancel}>
                  ביטול
                </Button>
              </form>
            ) : (
              <div className="row wrapline">
                {mode !== "off" && (
                  <Button disabled={!!busy} onClick={() => act(c, "start")}>
                    <CalendarPlus size={17} />
                    {c.status === "reauth" ? "חיבור מחדש" : c.provider ? "החלפת יומן" : mode === "mock" ? "חיבור יומן הדגמה" : "חיבור Google Calendar"}
                  </Button>
                )}
                {c.provider && (
                  <>
                    {c.status !== "reauth" && (
                      <Button variant="outline" disabled={!!busy || c.status === "syncing"} onClick={() => act(c, "sync")}>
                        <RefreshCw size={16} />
                        סנכרון עכשיו
                      </Button>
                    )}
                    <Button variant="ghost" disabled={!!busy} onClick={() => act(c, "disconnect")}>
                      <Unplug size={16} />
                      ניתוק
                    </Button>
                  </>
                )}
              </div>
            )}
          </article>
        ))}
    </section>
  )
}
