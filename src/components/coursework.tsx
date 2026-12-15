import { useState } from "react"
import { Check, Undo2, FileText, ExternalLink, ChevronDown } from "lucide-react"
import { local } from "@/lib/time"
import { request, Props, saveAs } from "@/lib/client"
import { Button } from "./ui/button"
import type { Data } from "@/modules/data"
export function Files({ d, id }: { d: Data; id: string }) {
  const [error, set] = useState(false)
  return (
    <>
      {d.attachments
        .filter((f) => f.item_id === id || f.experience_id === id)
        .map((f) => (
          <Button
            key={f.path}
            variant="outline"
            onClick={async () => {
              try {
                await saveAs(await request("files", { op: "download", path: f.path }), f.name)
              } catch {
                set(true)
              }
            }}
          >
            <FileText size={18} />
            {f.name}
          </Button>
        ))}
      {error && <p role="alert">לא ניתן להוריד את הקובץ. נסו שוב</p>}
    </>
  )
}
export function Coursework({ d, view, send }: Props & { view: string }) {
  const [filter, set] = useState(0),
    [reverse, sort] = useState(false)
  if (view === "experience")
    return (
      <section className="narrow stack">
        <h1>התנסויות</h1>
        {!d.experiences.length && <p>אין התנסויות להצגה</p>}
        {d.experiences.map((x) => (
          <details className="card" key={x.id}>
            <summary>
              {x.title}
              <ChevronDown />
            </summary>
            <div className="stack">
              <h3>מטרות</h3>
              <p>{x.objectives}</p>
              <h3>הנחיות</h3>
              <p>{x.instructions}</p>
              <h3>דגשים</h3>
              <p>{x.notes}</p>
              <Files d={d} id={x.id} />
            </div>
          </details>
        ))}
      </section>
    )
  const list = d.deadlines
    .filter((x) => x.team_id === d.team.id)
    .map((x) => ({
      w: d.work.find((w) => w.id === x.item_id)!,
      due: x.due,
      done: d.done.some((c) => c.item_id === x.item_id),
      late: new Date(x.due) < new Date(),
    }))
    .filter(({ w, done, late }) => w.kind === view && [true, !done, done, !done && late][filter])
  return (
    <section className="narrow stack">
      <h1>{view === "task" ? "משימות" : "מטלות"}</h1>
      <div className="row wrapline">
        <div className="tabs">
          {["הכול", "פתוחות", "בוצעו", "באיחור"].map((x, i) => (
            <button key={x} className={i === filter ? "active" : ""} onClick={() => set(i)}>
              {x}
            </button>
          ))}
        </div>
        <button className="text-action" onClick={() => sort(!reverse)}>
          לפי מועד {reverse ? "↑" : "↓"}
        </button>
      </div>
      {!list.length && <p className="empty">אין פריטים להצגה</p>}
      {(reverse ? list.reverse() : list).map(({ w, due, done, late }) => (
        <article className="card stack" key={w.id}>
          <span className={done ? "tag" : late ? "tag danger" : "tag"}>
            {done ? "בוצע" : late ? "באיחור" : "פתוח"} · {local(due, "dd.MM.yyyy · HH:mm")}
          </span>
          <h2>{w.title}</h2>
          <p>{w.description}</p>
          <p>{w.instructions}</p>
          {w.url && (
            <a className="text-action row" href={w.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} />
              פתיחת קישור
            </a>
          )}
          <Files d={d} id={w.id} />
          <Button className="self-start" variant={done ? "outline" : "default"} onClick={() => send({ op: "complete", id: w.id, done: !done })}>
            {done ? <Undo2 size={17} /> : <Check size={17} />}
            {done ? "ביטול ביצוע" : "סמן כבוצע"}
          </Button>
        </article>
      ))}
    </section>
  )
}
