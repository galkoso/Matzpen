import { useRef, useState } from "react"
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import { Images, ImageOff, Upload, RotateCcw, Check, X, Trash2, Film, HardDrive, Download } from "lucide-react"
import { request } from "@/lib/client"
import { derivatives } from "@/modules/media/derive"
import { status, upload, UploadError, type Reply, type Transport } from "@/modules/media/resumable"
import { local } from "@/lib/time"
import type { Data } from "@/modules/data"
import type { Tables } from "@/types/db"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
type Item = Omit<Tables<"media_files">, "uploader" | "fingerprint" | "provider" | "remote_id" | "stored_at" | "reviewed_by" | "reviewed_at"> & {
  thumbUrl: string | null
  previewUrl: string | null
}
type Page = {
  items: Item[]
  categories: Tables<"media_categories">[]
  enabled: boolean
  more: boolean
  mode?: string
  drive?: { provider: string | null; label?: string | null; problem?: string | null }
  usage?: { used: number; pending: number }
  quota?: { used: number; limit: number | null } | null
}
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "video/mp4", "video/quicktime", "video/webm"]
const LIMIT = { image: 25 * 1024 ** 2, video: 2 * 1024 ** 3 }
const statuses: Record<string, string> = { pending: "ממתין לאישור", approved: "אושר", rejected: "נדחה" }
export const size = (n: number) =>
  n >= 1024 ** 3 ? (n / 1024 ** 3).toFixed(1) + " ג״ב" : n >= 1024 ** 2 ? (n / 1024 ** 2).toFixed(1) + " מ״ב" : Math.ceil(n / 1024) + " ק״ב"
/** Samples the start, middle and end so large videos are fingerprinted without reading them whole. */
export async function fingerprint(file: Blob) {
  const piece = 4 * 1024 * 1024
  const parts =
    file.size <= piece * 3
      ? [file]
      : [file.slice(0, piece), file.slice(Math.floor(file.size / 2) - piece / 2, Math.floor(file.size / 2) + piece / 2), file.slice(-piece)]
  const bytes = await new Blob([String(file.size), ...parts]).arrayBuffer()
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("")
}
export function check(file: File) {
  if (!TYPES.includes(file.type)) return "סוג קובץ לא נתמך"
  if (file.size > (file.type.startsWith("video/") ? LIMIT.video : LIMIT.image)) return file.type.startsWith("video/") ? "וידאו עד 2 ג״ב" : "תמונה עד 25 מ״ב"
  return ""
}
/** PUTs one resumable chunk or status query. Google answers 308 with the received range. */
const send: Transport = (url, headers, body, progress) =>
  new Promise<Reply>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => progress(e.loaded)
    xhr.onload = () => resolve({ status: xhr.status, range: xhr.getResponseHeader("Range") })
    xhr.onerror = () => reject(new UploadError("network", "החיבור נקטע. אפשר להמשיך מהנקודה שנעצרה"))
    xhr.send(body)
  })
async function attach(id: string, file: File) {
  const { thumb, preview } = await derivatives(file)
  if (!thumb) return
  const slots = await request("media", { op: "derive", id })
  const put = (url: string, body: Blob) => fetch(url, { method: "PUT", headers: { "Content-Type": "image/jpeg", "x-upsert": "true" }, body })
  await put(slots.thumb, thumb)
  if (preview && slots.preview) await put(slots.preview, preview)
  await request("media", { op: "derived", id })
}
type Saved = { id: string; url: string; headers: Record<string, string>; at: number }
const slot = (uid: string, print: string) => "matzpen-upload:" + uid + ":" + print
/** Remembers an open session so a retry or a reload continues instead of restarting. Sessions last a week. */
const sessions = {
  get(uid: string, print: string) {
    try {
      const v = JSON.parse(localStorage.getItem(slot(uid, print)) ?? "null") as Saved | null
      return v && Date.now() - v.at < 6 * 86400000 ? v : null
    } catch {
      return null
    }
  },
  set: (uid: string, print: string, v: Saved) => localStorage.setItem(slot(uid, print), JSON.stringify(v)),
  drop: (uid: string, print: string) => localStorage.removeItem(slot(uid, print)),
}
type Job = { key: string; file: File; state: "waiting" | "uploading" | "done" | "failed"; progress: number; error: string }
function Uploader({ d, categories, enabled }: { d: Data; categories: Page["categories"]; enabled: boolean }) {
  const client = useQueryClient()
  const today = local(new Date())
  const [jobs, setJobs] = useState<Job[]>([])
  const [day, setDay] = useState(today),
    [category, setCategory] = useState(""),
    [candidate, setCandidate] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const update = (key: string, patch: Partial<Job>) => setJobs((all) => all.map((j) => (j.key === key ? { ...j, ...patch } : j)))
  async function run(job: Job) {
    update(job.key, { state: "uploading", progress: 0, error: "" })
    let id = "",
      print = ""
    try {
      print = await fingerprint(job.file)
      const onProgress = (progress: number) => update(job.key, { progress })
      let saved = sessions.get(d.uid, print),
        from = 0
      if (saved)
        try {
          from = await status(saved.url, job.file.size, send)
        } catch {
          sessions.drop(d.uid, print)
          saved = null
        }
      if (!saved) {
        const meta = {
          name: job.file.name.replace(/[/\\]/g, "_").slice(0, 200),
          mime: job.file.type,
          size: job.file.size,
          fingerprint: print,
          day,
          category: category ? Number(category) : null,
          candidate,
        }
        const started = await request("media", { op: "begin", file: meta })
        saved = { id: started.id, url: started.upload.url, headers: started.upload.headers, at: Date.now() }
        sessions.set(d.uid, print, saved)
      }
      id = saved.id
      const headers = saved.headers
      await upload(saved.url, job.file, (url, h, body, p) => send(url, body ? { ...headers, ...h } : h, body, p), onProgress, from)
      await request("media", { op: "stored", id })
      // Thumbnails are best effort. The upload already succeeded.
      await attach(id, job.file).catch(() => undefined)
      sessions.drop(d.uid, print)
      update(job.key, { state: "done", progress: 1 })
    } catch (e) {
      if (id) await request("media", { op: "failed", id }).catch(() => undefined)
      // An expired or rejected session cannot be continued. Keep network interruptions resumable.
      if (print && !(e instanceof UploadError && e.code === "network")) sessions.drop(d.uid, print)
      update(job.key, { state: "failed", error: e instanceof TypeError ? "אין חיבור לרשת" : (e as Error).message })
    }
  }
  async function start(list: Job[]) {
    // Two uploads at a time keeps mobile connections responsive.
    const queue = [...list]
    await Promise.all(
      [0, 1].map(async () => {
        for (let job = queue.shift(); job; job = queue.shift()) await run(job)
      }),
    )
    client.invalidateQueries({ queryKey: ["course", "media"] })
  }
  if (!enabled) return <p className="card">העלאת מדיה אינה מוגדרת בסביבה זו. פנו למנהל המערכת.</p>
  return (
    <div className="stack">
      <p>מעלים רק תמונות וסרטונים שאושרו לצילום ולשיתוף. הקבצים נשמרים באחסון הגדודי ומוצגים לכולם רק לאחר אישור.</p>
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault()
          const files = [...(input.current?.files ?? [])]
          if (!files.length) return
          const added = files.map((file) => {
            const error = check(file)
            return { key: crypto.randomUUID(), file, state: error ? "failed" : "waiting", progress: 0, error } as Job
          })
          setJobs((all) => [...added, ...all])
          input.current!.value = ""
          start(added.filter((j) => j.state === "waiting"))
        }}
      >
        <label>
          קבצים (תמונות עד 25 מ״ב, וידאו עד 2 ג״ב)
          <Input ref={input} type="file" multiple accept={TYPES.join(",")} required />
        </label>
        <label>
          תאריך הצילום
          <Input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value || today)} />
        </label>
        <label>
          קטגוריה (לא חובה)
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">ללא</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="row">
          <input type="checkbox" checked={candidate} onChange={(e) => setCandidate(e.target.checked)} />
          מועמד לסרט הסיום
        </label>
        <small>
          השיוך ל{d.team.name}, לפלוגת {d.company.name} ולשבוע הקורס נקבע אוטומטית.
        </small>
        <Button>
          <Upload size={18} />
          העלאת הקבצים
        </Button>
      </form>
      {jobs.length > 0 && (
        <ul className="stack" aria-label="סטטוס העלאות">
          {jobs.map((j) => (
            <li key={j.key} className="card stack">
              <div className="row">
                <b className="truncate">
                  <bdi>{j.file.name}</bdi>
                </b>
                <small className="ms-auto">{size(j.file.size)}</small>
              </div>
              <progress value={j.progress} max={1} aria-label={"התקדמות " + j.file.name} />
              <div className="row">
                <small className={j.state === "failed" ? "danger" : ""}>
                  {j.state === "waiting"
                    ? "ממתין"
                    : j.state === "uploading"
                      ? "מעלה… " + Math.round(j.progress * 100) + "%"
                      : j.state === "done"
                        ? "הועלה וממתין לאישור"
                        : j.error}
                </small>
                {j.state === "failed" && !check(j.file) && (
                  <Button variant="outline" className="ms-auto" onClick={() => run(j).then(() => client.invalidateQueries({ queryKey: ["course", "media"] }))}>
                    <RotateCcw size={16} />
                    המשך העלאה
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
/** Gallery tiles use small device-made thumbnails. Moderators see the original, or the JPEG preview for HEIC. */
function Preview({ item, review }: { item: Item; review?: boolean }) {
  const original = "/api/media/file?id=" + item.id
  if (item.mime.startsWith("video/"))
    return <video src={original} poster={item.thumbUrl ?? undefined} controls preload={item.thumbUrl ? "none" : "metadata"} playsInline />
  const heif = item.mime === "image/heic" || item.mime === "image/heif"
  const full = heif ? item.previewUrl : original
  const shown = review ? (full ?? item.thumbUrl) : (item.thumbUrl ?? full)
  if (!shown)
    return (
      <a className="no-preview" href={original} download={item.name}>
        <ImageOff />
        אין תצוגה מקדימה בדפדפן זה · הורדה
      </a>
    )
  return (
    <a href={full ?? shown} target="_blank" rel="noopener noreferrer" aria-label={"פתיחת " + item.name}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private, permission-checked media cannot use the public image optimizer. */}
      <img src={shown} alt={item.name} loading="lazy" decoding="async" />
    </a>
  )
}
function useMedia(params: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v))
  return useInfiniteQuery<Page>({
    queryKey: ["course", "media", query.toString()],
    queryFn: ({ pageParam }) => request("media?" + query + (pageParam ? "&before=" + encodeURIComponent(String(pageParam)) : "")),
    initialPageParam: "",
    getNextPageParam: (last) => (last.more ? last.items.at(-1)?.created_at : undefined),
    staleTime: 30000,
  })
}
function Grid({ d, q, review, children }: { d: Data; q: ReturnType<typeof useMedia>; review?: boolean; children?: (item: Item) => React.ReactNode }) {
  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  const team = (id: number) => d.teams.find((t) => t.id === id)?.name
  if (q.isLoading) return <p>טוענים…</p>
  if (q.isError) return <p className="danger">הטעינה נכשלה</p>
  return (
    <>
      {!items.length && <p className="empty">אין פריטים להצגה</p>}
      <div className="media-grid">
        {items.map((item) => (
          <article key={item.id} className="card media-tile">
            <Preview item={item} review={review} />
            <div className="row wrapline">
              <span className="tag">שבוע {item.week}</span>
              {item.candidate && (
                <span className="tag">
                  <Film size={12} /> סרט הסיום
                </span>
              )}
              {item.status !== "approved" && <span className="tag">{statuses[item.status]}</span>}
              {item.upload !== "stored" && <span className="tag">{item.upload === "failed" ? "העלאה נכשלה" : "בהעלאה"}</span>}
            </div>
            <small>
              {item.uploader_name} · {team(item.team_id) ?? "צוות " + item.team_id} · {local(item.taken_on + "T12:00:00", "dd.MM.yy")}
            </small>
            {children?.(item)}
          </article>
        ))}
      </div>
      {q.hasNextPage && (
        <Button variant="outline" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
          טעינת עוד
        </Button>
      )}
    </>
  )
}
function Review({ d }: { d: Data }) {
  const client = useQueryClient()
  const [f, setF] = useState({ status: "pending", week: "", company: "", team: "", category: "", candidate: "" })
  const q = useMedia({ mode: "review", ...f })
  const first = q.data?.pages[0]
  const [error, setError] = useState("")
  const act = async (body: Record<string, unknown>, ask?: string) => {
    if (ask && !confirm(ask)) return
    setError("")
    try {
      const out = await request("media", body)
      if (out?.url) location.href = out.url
      await client.invalidateQueries({ queryKey: ["course", "media"] })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const select = (key: keyof typeof f, label: string, options: [string | number, string][]) => (
    <label>
      {label}
      <select value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
        {key !== "status" && <option value="">הכול</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
  const quota = first?.quota
  return (
    <div className="stack">
      {first && (
        <section className="card stack">
          <h2 className="row">
            <HardDrive /> אחסון
          </h2>
          <p>
            {first.drive?.provider === "google"
              ? "Google Drive · " + first.drive.label
              : first.drive?.provider === "mock"
                ? first.drive.label
                : "Google Drive אינו מחובר"}
            {first.drive?.problem === "reauth" && <b className="danger"> · נדרש חיבור מחדש</b>}
          </p>
          {quota?.limit ? (
            <>
              <progress value={quota.used} max={quota.limit} aria-label="נפח בשימוש" />
              <small>
                בשימוש {size(quota.used)} מתוך {size(quota.limit)} · מדיה של מצפן {size(first.usage?.used ?? 0)}
              </small>
            </>
          ) : (
            <small>הנפח הפנוי אינו זמין כרגע</small>
          )}
          <small>ממתינים לאישור: {first.usage?.pending ?? 0}</small>
          {first.mode === "google" &&
            (first.drive?.provider === "google" && first.drive.problem !== "reauth" ? (
              <Button variant="outline" onClick={() => act({ op: "drive", action: "disconnect" }, "לנתק את Google Drive? קבצים קיימים יישארו בחשבון.")}>
                ניתוק Google Drive
              </Button>
            ) : (
              <Button onClick={() => act({ op: "drive", action: "connect" })}>חיבור Google Drive</Button>
            ))}
          <form
            className="row wrapline"
            onSubmit={(e) => {
              e.preventDefault()
              const field = e.currentTarget.elements.namedItem("name") as HTMLInputElement
              act({ op: "category", name: field.value }).then(() => (field.value = ""))
            }}
          >
            <Input name="name" placeholder="קטגוריה חדשה" maxLength={60} required aria-label="קטגוריה חדשה" />
            <Button variant="outline">הוספה</Button>
          </form>
        </section>
      )}
      <div className="filters">
        {select("status", "סטטוס", Object.entries(statuses))}
        {select(
          "week",
          "שבוע",
          Array.from({ length: 20 }, (_, i) => [i + 1, "שבוע " + (i + 1)]),
        )}
        {select(
          "company",
          "פלוגה",
          d.companies.map((c) => [c.id, c.name]),
        )}
        {select(
          "team",
          "צוות",
          d.teams.filter((t) => !f.company || t.company_id === Number(f.company)).map((t) => [t.id, t.name]),
        )}
        {select(
          "category",
          "קטגוריה",
          (first?.categories ?? []).map((c) => [c.id, c.name]),
        )}
        {select("candidate", "סרט הסיום", [
          ["true", "מועמדים"],
          ["false", "לא מועמדים"],
        ])}
      </div>
      {error && <p className="danger">{error}</p>}
      <Grid d={d} q={q} review>
        {(item) => (
          <div className="row wrapline">
            {item.status !== "approved" && (
              <Button variant="outline" onClick={() => act({ op: "moderate", id: item.id, status: "approved" })}>
                <Check size={16} /> אישור
              </Button>
            )}
            {item.status === "pending" && (
              <Button variant="outline" onClick={() => act({ op: "moderate", id: item.id, status: "rejected" })}>
                <X size={16} /> דחייה
              </Button>
            )}
            <Button variant="outline" onClick={() => act({ op: "candidate", id: item.id, candidate: !item.candidate })}>
              <Film size={16} /> {item.candidate ? "הסרה מסרט הסיום" : "סימון לסרט הסיום"}
            </Button>
            <a className="text-action row" href={"/api/media/file?id=" + item.id} download={item.name}>
              <Download size={16} /> הורדה
            </a>
            <Button variant="ghost" aria-label="הסרה" onClick={() => act({ op: "moderate", id: item.id, status: "removed" }, "להסיר את הקובץ לצמיתות?")}>
              <Trash2 size={16} />
            </Button>
          </div>
        )}
      </Grid>
    </div>
  )
}
export default function Gallery({ d }: { d: Data }) {
  const admin = d.roles.includes("admin")
  const [tab, setTab] = useState(0)
  const [week, setWeek] = useState(""),
    [category, setCategory] = useState("")
  const gallery = useMedia({ mode: "gallery", week, category })
  const mine = useMedia({ mode: "mine" })
  const first = gallery.data?.pages[0]
  const tabs = ["גלריה", "העלאה", "ההעלאות שלי", ...(admin ? ["ניהול מדיה"] : [])]
  return (
    <section className="stack">
      <h1 className="row">
        <Images /> גלריה
      </h1>
      <div className="tabs wrapline">
        {tabs.map((v, i) => (
          <button key={v} className={tab === i ? "active" : ""} onClick={() => setTab(i)}>
            {v}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <div className="filters">
            <label>
              שבוע
              <select value={week} onChange={(e) => setWeek(e.target.value)}>
                <option value="">כל השבועות</option>
                {Array.from({ length: 20 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    שבוע {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <label>
              קטגוריה
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">הכול</option>
                {first?.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Grid d={d} q={gallery} />
        </>
      )}
      {tab === 1 && <Uploader d={d} categories={first?.categories ?? []} enabled={first?.enabled ?? false} />}
      {tab === 2 && <Grid d={d} q={mine} />}
      {tab === 3 && admin && <Review d={d} />}
    </section>
  )
}
