import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { GraduationCap, ExternalLink, Download, CheckCircle2, Circle, Pencil, Trash2 } from "lucide-react"
import { request, saveAs } from "@/lib/client"
import { course, local } from "@/lib/time"
import type { Data } from "@/modules/data"
import type { Tables } from "@/types/db"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
type Package = Tables<"knowledge_packages">
type Resource = Omit<Tables<"learning_resources">, "path">
type Library = { packages: Package[]; resources: Resource[]; reads: string[]; editor: boolean }
export const kinds: Record<string, string> = { pdf: "PDF", presentation: "מצגת", link: "קישור", reading: "חומר קריאה" }
const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
}
const packageForm = z.object({
  week: z.coerce.number<string>().int().min(1, "שבוע 1–99").max(99, "שבוע 1–99"),
  title: z.string().trim().min(1, "שדה חובה").max(160),
  description: z.string().trim().max(4000),
  published: z.boolean(),
})
export const resourceForm = z
  .object({
    package: z.string(),
    week: z.coerce.number<string>().int().min(1, "שבוע 1–99").max(99, "שבוע 1–99"),
    title: z.string().trim().min(1, "שדה חובה").max(160),
    description: z.string().trim().max(4000),
    kind: z.enum(["pdf", "presentation", "link", "reading"]),
    source: z.enum(["file", "url"]),
    url: z.string().trim().max(2048),
    published: z.boolean(),
  })
  .refine((v) => v.source !== "url" || /^https?:\/\/\S+$/.test(v.url), { path: ["url"], message: "כתובת חייבת להתחיל ב-http או https" })
function useLibrary() {
  return useQuery<Library>({ queryKey: ["course", "learning"], queryFn: () => request("learning"), staleTime: 60000 })
}
function useSave() {
  const client = useQueryClient()
  const [error, setError] = useState("")
  return {
    error,
    save: async (body: Record<string, unknown>) => {
      setError("")
      try {
        const out = await request("learning", body)
        await client.invalidateQueries({ queryKey: ["course", "learning"] })
        return out ?? true
      } catch (e) {
        setError(e instanceof TypeError ? "אין חיבור לרשת" : (e as Error).message)
        return false
      }
    },
  }
}
function PackageEditor({ item, week, done }: { item?: Package; week: number; done?: () => void }) {
  const { save, error } = useSave()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(packageForm),
    defaultValues: { week: String(item?.week ?? week), title: item?.title ?? "", description: item?.description ?? "", published: item?.published ?? false },
  })
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(async (v) => {
        if (await save({ op: "package", id: item?.id ?? null, ...v })) {
          if (!item) reset()
          done?.()
        }
      })}
    >
      <label>
        שבוע
        <Input type="number" min={1} max={99} {...register("week")} />
        {errors.week && <small className="danger">{errors.week.message}</small>}
      </label>
      <label>
        שם החבילה
        <Input {...register("title")} maxLength={160} />
        {errors.title && <small className="danger">{errors.title.message}</small>}
      </label>
      <label>
        תיאור
        <textarea {...register("description")} maxLength={4000} rows={3} />
      </label>
      <label className="row">
        <input type="checkbox" {...register("published")} />
        מפורסם
      </label>
      {error && <small className="danger">{error}</small>}
      <Button disabled={isSubmitting}>שמירת חבילה</Button>
    </form>
  )
}
function ResourceEditor({ item, packages, week, done }: { item?: Resource; packages: Package[]; week: number; done?: () => void }) {
  const { save, error } = useSave()
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState("")
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resourceForm),
    defaultValues: {
      package: item?.package_id ?? "",
      week: String(item?.week ?? week),
      title: item?.title ?? "",
      description: item?.description ?? "",
      kind: (item?.kind ?? "pdf") as "pdf",
      source: (item?.url ? "url" : "file") as "file" | "url",
      url: item?.url ?? "",
      published: item?.published ?? false,
    },
  })
  const source = useWatch({ control, name: "source" })
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(async (v) => {
        setFileError("")
        let path: string | null = null
        if (v.source === "file" && file) {
          const ext = EXT[file.type]
          if (!ext || file.size > 25 * 1024 * 1024) return setFileError("PDF, מצגת או מסמך Word עד 25 מ״ב")
          try {
            const slot = await request("learning", { op: "upload", ext })
            const res = await fetch(slot.url, { method: "PUT", headers: { "Content-Type": slot.type }, body: file })
            if (!res.ok) throw Error()
            path = slot.path
          } catch {
            return setFileError("העלאת הקובץ נכשלה. נסו שוב")
          }
        } else if (v.source === "file" && !item?.file_name) return setFileError("יש לבחור קובץ")
        const ok = await save({
          op: "resource",
          id: item?.id ?? null,
          package: v.package || null,
          week: v.week,
          title: v.title,
          description: v.description,
          kind: v.kind,
          url: v.source === "url" ? v.url : null,
          path,
          name: file ? file.name.replace(/[/\\]/g, "_").slice(0, 160) : null,
          published: v.published,
        })
        if (ok) {
          if (!item) reset()
          setFile(null)
          done?.()
        }
      })}
    >
      <label>
        חבילת ידע
        <select {...register("package")}>
          <option value="">ללא חבילה</option>
          {packages.map((p) => (
            <option key={p.id} value={p.id}>
              שבוע {p.week} · {p.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        שבוע (חומר בתוך חבילה מקבל את שבוע החבילה)
        <Input type="number" min={1} max={99} {...register("week")} />
        {errors.week && <small className="danger">{errors.week.message}</small>}
      </label>
      <label>
        כותרת
        <Input {...register("title")} maxLength={160} />
        {errors.title && <small className="danger">{errors.title.message}</small>}
      </label>
      <label>
        תיאור
        <textarea {...register("description")} maxLength={4000} rows={3} />
      </label>
      <label>
        סוג
        <select {...register("kind")}>
          {Object.entries(kinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        מקור
        <select {...register("source")}>
          <option value="file">קובץ</option>
          <option value="url">קישור חיצוני</option>
        </select>
      </label>
      {source === "url" ? (
        <label>
          קישור
          <Input dir="ltr" type="url" {...register("url")} />
          {errors.url && <small className="danger">{errors.url.message}</small>}
        </label>
      ) : (
        <label>
          {item?.file_name ? "החלפת הקובץ " + item.file_name + " (לא חובה)" : "קובץ (PDF, מצגת או Word עד 25 מ״ב)"}
          <Input type="file" accept={Object.keys(EXT).join(",")} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {fileError && <small className="danger">{fileError}</small>}
        </label>
      )}
      <label className="row">
        <input type="checkbox" {...register("published")} />
        מפורסם
      </label>
      {error && <small className="danger">{error}</small>}
      <Button disabled={isSubmitting}>{isSubmitting ? "שומרים…" : "שמירת חומר"}</Button>
    </form>
  )
}
function Row({ r, read, lib, editing }: { r: Resource; read: boolean; lib: Library; editing: boolean }) {
  const { save, error } = useSave()
  const [open, setOpen] = useState(false)
  return (
    <article className={"card stack" + (r.published ? "" : " past")}>
      <div className="row wrapline">
        <span className="tag">{kinds[r.kind]}</span>
        {!r.published && <span className="tag">טיוטה</span>}
        {read && <span className="tag">נקרא</span>}
      </div>
      <h3>{r.title}</h3>
      {r.description && <p style={{ whiteSpace: "pre-wrap" }}>{r.description}</p>}
      <div className="row wrapline">
        {r.url ? (
          <Button asChild variant="outline">
            <a href={r.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} />
              פתיחת הקישור
            </a>
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={async () => {
              // A signed one-minute link, saved under the original Hebrew filename.
              const url = await save({ op: "open", id: r.id })
              if (typeof url === "string") await saveAs(url, r.file_name ?? "material").catch(() => alert("ההורדה נכשלה. נסו שוב"))
            }}
          >
            <Download size={16} />
            הורדת {r.file_name ?? "הקובץ"}
          </Button>
        )}
        {r.published && (
          <Button variant={read ? "default" : "outline"} aria-pressed={read} onClick={() => save({ op: "read", id: r.id, done: !read })}>
            {read ? <CheckCircle2 size={16} /> : <Circle size={16} />}
            {read ? "נקרא · ביטול" : "סימון כנקרא"}
          </Button>
        )}
        {editing && (
          <>
            <Button variant="ghost" aria-label={"עריכת " + r.title} onClick={() => setOpen(!open)}>
              <Pencil size={16} />
            </Button>
            <Button variant="ghost" aria-label={"מחיקת " + r.title} onClick={() => confirm("למחוק את החומר?") && save({ op: "delete", id: r.id })}>
              <Trash2 size={16} />
            </Button>
          </>
        )}
      </div>
      {error && <small className="danger">{error}</small>}
      {open && <ResourceEditor item={r} packages={lib.packages} week={r.week} done={() => setOpen(false)} />}
    </article>
  )
}
export default function Learning({ d }: { d: Data }) {
  const q = useLibrary()
  const { save } = useSave()
  const stats = course(local(new Date()), d.dates.starts, d.dates.ends)
  const current = typeof stats === "string" ? 1 : stats.week
  const [week, setWeek] = useState("")
  const [editing, setEditing] = useState(false)
  const [editPackage, setEditPackage] = useState("")
  const lib = q.data
  if (q.isLoading) return <p>טוענים…</p>
  if (!lib) return <p className="danger">טעינת מרכז הלמידה נכשלה</p>
  const weeks = [...new Set([...lib.packages.map((p) => p.week), ...lib.resources.map((r) => r.week)])].sort((a, b) => a - b)
  const shown = (w: number) => !week || Number(week) === w
  const visible = lib.resources.filter((r) => r.published)
  const read = visible.filter((r) => lib.reads.includes(r.id)).length
  return (
    <section className="narrow stack">
      <h1 className="row">
        <GraduationCap /> מרכז למידה
      </h1>
      <div className="row wrapline">
        <label>
          שבוע
          <select value={week} onChange={(e) => setWeek(e.target.value)}>
            <option value="">כל השבועות</option>
            {weeks.map((w) => (
              <option key={w} value={w}>
                שבוע {w}
                {w === current ? " (השבוע)" : ""}
              </option>
            ))}
          </select>
        </label>
        {visible.length > 0 && (
          <small className="ms-auto">
            קראת {read} מתוך {visible.length}
          </small>
        )}
      </div>
      {lib.editor && (
        <Button variant={editing ? "default" : "outline"} onClick={() => setEditing(!editing)}>
          <Pencil size={16} />
          {editing ? "סיום עריכה" : "ניהול תוכן"}
        </Button>
      )}
      {editing && (
        <>
          <details className="card">
            <summary>חבילת ידע חדשה</summary>
            <PackageEditor week={current} />
          </details>
          <details className="card">
            <summary>חומר חדש</summary>
            <ResourceEditor packages={lib.packages} week={current} />
          </details>
        </>
      )}
      {!weeks.some(shown) && <p className="empty">אין חומרי למידה להצגה</p>}
      {weeks.filter(shown).map((w) => {
        const loose = lib.resources.filter((r) => r.week === w && !r.package_id)
        return (
          <div key={w} className="stack">
            <h2>שבוע {w}</h2>
            {lib.packages
              .filter((p) => p.week === w)
              .map((p) => (
                <section key={p.id} className={"card stack package" + (p.published ? "" : " past")}>
                  <div className="row wrapline">
                    <span className="tag">חבילת ידע</span>
                    {!p.published && <span className="tag">טיוטה</span>}
                    {editing && (
                      <span className="ms-auto row">
                        <Button variant="ghost" aria-label={"עריכת " + p.title} onClick={() => setEditPackage(editPackage === p.id ? "" : p.id)}>
                          <Pencil size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={"מחיקת " + p.title}
                          onClick={() => confirm("למחוק את החבילה? החומרים בה יחזרו לטיוטה.") && save({ op: "delete", id: p.id })}
                        >
                          <Trash2 size={16} />
                        </Button>
                      </span>
                    )}
                  </div>
                  <h3>{p.title}</h3>
                  {p.description && <p style={{ whiteSpace: "pre-wrap" }}>{p.description}</p>}
                  {editPackage === p.id && <PackageEditor item={p} week={p.week} done={() => setEditPackage("")} />}
                  {lib.resources
                    .filter((r) => r.package_id === p.id)
                    .map((r) => (
                      <Row key={r.id} r={r} read={lib.reads.includes(r.id)} lib={lib} editing={editing} />
                    ))}
                </section>
              ))}
            {loose.map((r) => (
              <Row key={r.id} r={r} read={lib.reads.includes(r.id)} lib={lib} editing={editing} />
            ))}
          </div>
        )
      })}
    </section>
  )
}
