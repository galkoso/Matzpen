import { Input } from "./ui/input"
import { useState } from "react"
import { Button } from "./ui/button"
import { utc, local } from "@/lib/time"
import type { Send, Props } from "@/lib/client"
import { request } from "@/lib/client"
import { Files } from "./coursework"
export function Editor({
  title,
  children,
  send,
  base,
  label = "שמירה",
}: {
  title: string
  children: React.ReactNode
  send: Send
  base: Record<string, unknown>
  label?: string
}) {
  return (
    <details className="card">
      <summary>{title}</summary>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget,
            values: Record<string, unknown> = { ...base }
          for (const [k, v] of new FormData(form)) values[k] = ["team", "company", "count"].includes(k) ? Number(v) : k === "due" ? utc(String(v)) : v
          if (await send(values)) {
            if (!base.id && !base.key) form.reset()
            ;(form.parentElement as HTMLDetailsElement).open = false
          }
        }}
      >
        {children}
        <Button>{label}</Button>
      </form>
    </details>
  )
}
export function Field({ name, label, value, type = "text" }: { name: string; label: string; value?: string | null; type?: string }) {
  return (
    <label>
      {label}
      {type === "area" ? (
        <textarea required name={name} defaultValue={value || ""} maxLength={5000} />
      ) : (
        <Input
          name={name}
          required={type !== "url"}
          defaultValue={value || ""}
          type={type}
          maxLength={type === "url" ? 2048 : 120}
          min={type === "number" ? 1 : undefined}
          max={type === "number" ? 100 : undefined}
        />
      )}
    </label>
  )
}
export function Upload({ d, send, id, kind }: Props & { id: string; kind: string }) {
  const [status, set] = useState("")
  return (
    <div className="stack">
      <Files d={d} id={id} />
      {d.attachments
        .filter((x) => x.item_id === id || x.experience_id === id)
        .map((f) => (
          <Button variant="outline" key={f.path} onClick={() => confirm("להסיר את הקובץ?") && send({ op: "detach", path: f.path }, "files")}>
            הסרת {f.name}
          </Button>
        ))}
      <label>
        צירוף PDF עד 10 מ״ב
        <Input
          type="file"
          accept="application/pdf"
          disabled={status === "מעלה…"}
          onChange={async (e) => {
            const input = e.currentTarget,
              file = input.files?.[0]
            if (!file) return
            try {
              if (file.type !== "application/pdf" || file.size > 10485760 || !file.name.toLowerCase().endsWith(".pdf")) throw Error()
              set("מעלה…")
              const { url, path } = await request("files", { op: "upload" })
              const response = await fetch(url, { method: "PUT", body: file, headers: { "Content-Type": "application/pdf" } })
              if (!response.ok) throw Error()
              await send({ op: "attach", path, id, kind, name: file.name }, "files")
              set("")
            } catch {
              set("העלאה נכשלה. בדקו את הקובץ ונסו שוב")
            } finally {
              input.value = ""
            }
          }}
        />
      </label>
      <small>{status}</small>
    </div>
  )
}
export function Content({ d, send }: Props) {
  return (
    <>
      {(["task", "assignment", "experience"] as const).map((kind) => {
        const exp = kind === "experience",
          label = exp ? "התנסות" : kind === "task" ? "משימה" : "מטלה"
        const items = exp ? d.experiences : d.work.filter((w) => w.kind === kind)
        return (
          <section className="stack" key={kind}>
            <h2>{exp ? "התנסויות" : kind === "task" ? "משימות" : "מטלות"}</h2>
            {[undefined, ...items].map((x) => (
              <div key={x?.id || "new"}>
                <Editor title={x?.title || "הוספת " + label} base={{ op: exp ? "experience" : "work", kind, id: x?.id }} send={send}>
                  <Field name="title" label="כותרת" value={x?.title} />
                  <Field
                    name={exp ? "objectives" : "description"}
                    label={exp ? "מטרות" : "תיאור"}
                    type="area"
                    value={x && ("objectives" in x ? x.objectives : x.description)}
                  />
                  <Field name="instructions" label="הנחיות" type="area" value={x?.instructions} />
                  {exp ? (
                    <Field name="notes" label="דגשים" type="area" value={x && "notes" in x ? x.notes : ""} />
                  ) : (
                    <>
                      <Field name="url" type="url" label="קישור (רשות)" value={x && "url" in x ? x.url : ""} />
                      {!x && <Field name="due" label="מועד הגשה לכל הצוותים" type="datetime-local" />}
                    </>
                  )}
                </Editor>
                {x && (
                  <details className="files">
                    <summary>קבצים · {x.title}</summary>
                    <Upload d={d} send={send} id={x.id} kind={exp ? "experience" : "work"} />
                  </details>
                )}
              </div>
            ))}
          </section>
        )
      })}
    </>
  )
}
export function Deadlines({ d, send, team }: Props & { team: number }) {
  const e = d.extra!
  return (
    <>
      {d.deadlines
        .filter((x) => x.team_id === team)
        .map((x) => (
          <div key={x.item_id + x.due + team}>
            <Editor
              title={d.work.find((w) => w.id === x.item_id)?.title + " · " + local(x.due, "dd.MM HH:mm")}
              base={{ op: "deadline", team, id: x.item_id, previous: x.due }}
              send={send}
            >
              <Field name="due" label="מועד הגשה" type="datetime-local" value={local(x.due, "yyyy-MM-dd'T'HH:mm")} />
            </Editor>
            <details className="files">
              <summary>היסטוריית שינויים</summary>
              {!e.history.some((h) => h.item_id === x.item_id && h.team_id === team) && <p>אין שינויים</p>}
              {e.history
                .filter((h) => h.item_id === x.item_id && h.team_id === team)
                .map((h) => {
                  const u = e.people.find((p) => p.id === h.actor)
                  return (
                    <p key={h.id}>
                      {local(h.changed_at!, "dd.MM.yy HH:mm")} · {u ? u.first_name + " " + u.last_name : "מנהל מערכת"} ·{" "}
                      {h.previous ? local(h.previous, "dd.MM HH:mm") : "מועד ראשוני"} ← {local(h.due, "dd.MM HH:mm")}
                    </p>
                  )
                })}
            </details>
          </div>
        ))}
    </>
  )
}
