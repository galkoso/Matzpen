import { Freshness } from "./calendars"
import { ImportantNotices } from "./announcements"
import { useState } from "react"
import { MapPin, ChevronLeft, ChevronRight, Check, CalendarDays, ArrowLeft, Clock3 } from "lucide-react"
import { course, local, sunday, shift, utc } from "@/lib/time"
import type { Data } from "@/modules/data"
export function Dashboard({ d, now, date, setDay, go }: { d: Data; now: Date; date: string; setDay: (s: string) => void; go: (s: string) => void }) {
  const [weekly, toggle] = useState(false)
  const today = local(now),
    stats = course(today, d.dates.starts, d.dates.ends)
  const days = Array.from({ length: 7 }, (_, i) => shift(sunday(date), i))
  const [fixtures, showFixtures] = useState(false)
  const connected = d.calendars.some((c) => c.provider)
  const next = d.events.find((e) => new Date(e.starts) > now)
  const pending = d.deadlines.filter((x) => x.team_id === d.team.id && !d.done.some((y) => y.item_id === x.item_id) && new Date(x.due) >= now).slice(0, 4)
  return (
    <>
      <div className="intro">
        <div>
          <p>{local(now, "EEEE, d בMMMM yyyy")}</p>
          <h1>שלום, {d.profile.first_name}</h1>
        </div>
        {(d.calendars.some((c) => c.provider === "mock") || fixtures) && <span className="tag">נתוני הדגמה</span>}
      </div>
      <div className="dashboard">
        <section className="card schedule">
          <div className="row">
            <h2>לוח זמנים</h2>
            <div className="tabs ms-auto">
              {["יומי", "שבועי"].map((v, i) => (
                <button key={v} className={weekly === !!i ? "active" : ""} onClick={() => toggle(!!i)}>
                  {v}
                </button>
              ))}
            </div>
          </div>
          <Freshness calendars={d.calendars} now={now} />
          {!connected && d.events.length > 0 && (
            <button className="text-action" onClick={() => showFixtures(!fixtures)}>
              {fixtures ? "הסתרת לוח לדוגמה" : "הצגת לוח לדוגמה"}
            </button>
          )}
          <div className="row month">
            <button aria-label="הקודם" onClick={() => setDay(shift(date, weekly ? -7 : -1))}>
              <ChevronRight />
            </button>
            <b>{local(utc(date), "MMMM yyyy")}</b>
            <button aria-label="הבא" onClick={() => setDay(shift(date, weekly ? 7 : 1))}>
              <ChevronLeft />
            </button>
            <button className="ms-auto text-action" onClick={() => setDay("")}>
              היום
            </button>
          </div>
          <div className="days">
            {days.map((day, i) => (
              <button
                key={day}
                onClick={() => {
                  setDay(day)
                  toggle(false)
                }}
                className={day === date ? "picked" : day === today ? "today" : ""}
              >
                <span>{"אבגדהוש"[i]}</span>
                <b>{+day.slice(-2)}</b>
              </button>
            ))}
          </div>
          {(weekly ? days : [date]).map((day) => {
            const list = !connected && !fixtures ? [] : d.events.filter((e) => local(e.starts) <= day && local(new Date(+new Date(e.ends) - 1)) >= day)
            return (
              <div key={day}>
                {weekly && <h3 className="week-heading">{local(utc(day), "EEEE, d.M")}</h3>}
                {!list.length && <p className="empty">אין אירועים ליום זה</p>}
                {list.map((e) => {
                  const past = new Date(e.ends) <= now,
                    active = !past && new Date(e.starts) <= now
                  return (
                    <div className={"event " + (active ? "live" : past ? "past" : "")} key={e.id}>
                      <div>
                        {e.all_day ? (
                          <b>כל היום</b>
                        ) : (
                          <>
                            <b>{local(e.starts, "HH:mm")}</b>
                            <small>{local(e.ends, "HH:mm")}</small>
                          </>
                        )}
                      </div>
                      <span className="dot">{past && <Check size={12} />}</span>
                      <div className="event-inner">
                        <div>
                          <strong>{e.title}</strong>
                          {
                            <small>
                              {e.location && (
                                <>
                                  <MapPin size={13} />
                                  {e.location} ·{" "}
                                </>
                              )}
                              <span className={e.team_id ? "team-source" : "company-source"}>{e.both ? "צוותי ופלוגתי" : e.team_id ? "צוותי" : "פלוגתי"}</span>
                            </small>
                          }
                        </div>
                        {active ? <span className="tag">עכשיו</span> : next?.id === e.id ? <span className="tag">הבא</span> : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </section>
        <aside className="stack">
          <section className="terrain stats">
            <p>
              <CalendarDays size={19} />
              הקורס שלי
            </p>
            {typeof stats === "string" ? (
              <h3>{stats}</h3>
            ) : (
              <>
                <h2>
                  שבוע {stats.week} <span> / יום {stats.day}</span>
                </h2>
                <progress value={stats.day} max={stats.day + stats.left} />
                <p>נותרו {stats.left} ימים לסיום הקורס</p>
              </>
            )}
          </section>
          <ImportantNotices go={go} />
          <section className="card stack">
            <h2>מועדי הגשה קרובים</h2>
            {!pending.length && <p>אין מועדי הגשה קרובים</p>}
            {pending.map((x) => {
              const w = d.work.find((y) => y.id === x.item_id)!
              return (
                <button key={x.item_id} className="upcoming" onClick={() => go(w.kind)}>
                  <span>{w.kind === "task" ? "משימה" : "מטלה"}</span>
                  <b>{w.title}</b>
                  <small>
                    <Clock3 size={14} />
                    {local(x.due, "dd.MM · HH:mm")}
                    <ArrowLeft className="ms-auto" size={16} />
                  </small>
                </button>
              )
            })}
          </section>
        </aside>
      </div>
    </>
  )
}
