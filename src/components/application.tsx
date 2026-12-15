"use client"
import { useEffect, useState, useRef } from "react"
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Bell,
  NotebookPen,
  Compass,
  House,
  ListChecks,
  BookOpen,
  Layers3,
  Menu,
  LogOut,
  ChevronLeft,
  ArrowLeft,
  ShieldCheck,
  Users,
  Building2,
  Megaphone,
  Images,
  GraduationCap,
} from "lucide-react"
import dynamic from "next/dynamic"
import { Button } from "./ui/button"
import { Registration } from "./registration"
import { local, sunday } from "@/lib/time"
import { request, roles, Send } from "@/lib/client"
import type { Data } from "@/modules/data"
import { logout as signOut } from "@/app/logout"
import { disable as disablePush } from "@/lib/push"
import { Dashboard } from "./dashboard"
import { Coursework } from "./coursework"
import { ReminderBar } from "./reminders"
const Reminders = dynamic(() => import("./reminders"))
const Week = dynamic(() => import("./week"))
const Announcements = dynamic(() => import("./announcements"))
const Gallery = dynamic(() => import("./gallery"))
const Learning = dynamic(() => import("./learning"))
const Management = dynamic(() => import("./management"))
const nav = [
  ["home", "בית", House],
  ["task", "משימות", ListChecks],
  ["assignment", "מטלות", BookOpen],
  ["experience", "התנסויות", Layers3],
  ["more", "עוד", Menu],
] as const
const demos = [
  [1, "צוער"],
  [2, "ממ״ש"],
  [3, "סמ״פ"],
  [4, "מנהל מערכת"],
  [301, "הרשמה חדשה"],
] as const
type Result = Data | { state: "disabled" } | { state: "register" } | { state: "login"; demo: boolean }
function Brand() {
  return (
    <div className="brand">
      <Compass size={33} strokeWidth={1.8} />
      מצפן
    </div>
  )
}
export default function Application({ google }: { google: boolean }) {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      <Shell google={google} />
    </QueryClientProvider>
  )
}
function Shell({ google }: { google: boolean }) {
  const client = useQueryClient()
  const [view, setView] = useState("home"),
    [now, setNow] = useState(() => new Date()),
    [day, setDay] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const dirtyRef = useRef(false)
  const date = day || local(now),
    week = sunday(date)
  const section = ["manager", "admin", "profile"].includes(view) ? view : "main"
  const query = useQuery<Result>({
    queryKey: ["course", week, section],
    queryFn: () => request("data?week=" + week + "&view=" + section),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
    retry: 1,
  })
  const d = query.data
  useEffect(() => {
    if (location.search.includes("error=calendar")) window.setTimeout(() => setMessage("חיבור היומן בוטל או נכשל. נסו שוב"), 0)
    if (location.search.includes("error=drive")) window.setTimeout(() => setMessage("חיבור Google Drive בוטל או נכשל. נסו שוב"), 0)
    if (location.search.includes("drive=connected")) {
      window.setTimeout(() => {
        setMessage("Google Drive חובר")
        setView("gallery")
      }, 0)
      history.replaceState(null, "", "/")
    }
    // Opened from a reminder notification.
    if (new URLSearchParams(location.search).get("view") === "reminders") {
      window.setTimeout(() => setView("reminders"), 0)
      history.replaceState(null, "", "/")
    }
    if (location.search.includes("error=auth")) window.setTimeout(() => setMessage("הכניסה נכשלה. נסו שוב"), 0)
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js")
    const tick = setInterval(() => setNow(new Date()), 30000)
    const refresh = () => location.reload()
    const channel = new BroadcastChannel("matzpen-auth")
    channel.onmessage = refresh
    return () => {
      clearInterval(tick)
      channel.close()
    }
  }, [])
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(""), 4200)
      return () => clearTimeout(t)
    }
  }, [message])
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (d?.state === "ready" && view === "home" && params.has("calendar")) {
      const target = d.roles.includes("admin") ? "admin" : params.get("calendar")?.startsWith("team:") ? "manager" : "deputy"
      if (d.roles.includes(target)) {
        const timer = setTimeout(() => setView(target), 0)
        return () => clearTimeout(timer)
      }
    }
  }, [d, view])
  function go(v: string) {
    if (dirtyRef.current) {
      alert("יש לסיים את השמירה לפני המעבר")
      return
    }
    if (location.search) history.replaceState(null, "", "/")
    setMessage("")
    setView(v)
    setDay("")
    window.scrollTo(0, 0)
  }
  const send: Send = async (value, route = "action") => {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    try {
      if (value.op === "logout") {
        await disablePush().catch(() => undefined)
        if (!(await signOut())) throw Error("ההתנתקות נכשלה")
      } else await request(route, value)
      if (["login", "logout", "register"].includes(String(value.op))) {
        client.clear()
        const channel = new BroadcastChannel("matzpen-auth")
        channel.postMessage("changed")
        channel.close()
        location.replace("/")
        return true
      }
      await client.invalidateQueries({ queryKey: ["course"] })
      setMessage("השינויים נשמרו")
      return true
    } catch (e) {
      setMessage(e instanceof TypeError ? "אין חיבור לרשת. נסו שוב" : (e as Error).message)
      return false
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const toast = message && (
    <div className="toast" role="status">
      {message}
    </div>
  )
  const logout = (
    <Button variant="ghost" onClick={() => send({ op: "logout" })}>
      <LogOut size={18} />
      התנתקות
    </Button>
  )
  if (query.isError && !d)
    return (
      <main className="center">
        <h2>לא הצלחנו לטעון את הנתונים</h2>
        <Button onClick={() => query.refetch()}>ניסיון נוסף</Button>
      </main>
    )
  if (!d)
    return (
      <main className="center">
        <Brand />
        <span>טוענים את הנתונים…</span>
      </main>
    )
  if (d.state !== "ready")
    return (
      <main className="center login">
        {toast}
        <section className="entry">
          <div className="terrain welcome">
            <Brand />
            <h1>
              כל יום בקורס <br />
              מתחיל כאן.
            </h1>
            <p>הלוח שלך, המשימות וההתנסויות במקום אחד.</p>
          </div>
          <div className="entry-form stack" aria-busy={busy}>
            {d.state === "disabled" ? (
              <>
                <p>הגישה לחשבון זה נחסמה. יש לפנות למנהל המערכת.</p>
                {logout}
              </>
            ) : d.state === "register" ? (
              <>
                <Registration submit={(v) => send({ ...v, op: "register" })} />
                {logout}
              </>
            ) : d.demo ? (
              <>
                <span className="tag">סביבת הדגמה מקומית</span>
                <h2>באיזה תפקיד להיכנס?</h2>
                {demos.map(([n, label]) => (
                  <Button
                    disabled={busy}
                    key={n}
                    variant={n === 1 ? "default" : "outline"}
                    className="justify-between"
                    onClick={() => send({ op: "login", n })}
                  >
                    {label}
                    <ArrowLeft size={18} />
                  </Button>
                ))}
                <small>
                  קוד הזמנה לדוגמה · <bdi>MATZPEN-DEMO</bdi>
                </small>
              </>
            ) : google ? (
              <Button asChild>
                <a href="/api/google">כניסה באמצעות Google</a>
              </Button>
            ) : (
              <p>הכניסה אינה מוגדרת בסביבה זו.</p>
            )}
            <p className="legal-links">
              <a href="/privacy">מדיניות פרטיות</a>
              <a href="/terms">תנאי שימוש</a>
            </p>
          </div>
        </section>
      </main>
    )
  const color = d.company.color
  const rgb = color
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16))
  const bright = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 > 165
  const style = {
    "--company": color,
    "--accent": bright ? "#244441" : "color-mix(in srgb, " + color + " 74%, #111)",
    "--tint": "color-mix(in srgb, " + color + " 9%, #fafbfc)",
  } as React.CSSProperties
  return (
    <div style={style} className="shell">
      {toast}
      <header>
        <div className="wrap flex items-center justify-between">
          <Brand />
          <nav>
            {nav.map(([v, label, Icon]) => (
              <button key={v} className={view === v || (v === "more" && !nav.some((x) => x[0] === view)) ? "selected" : ""} onClick={() => go(v)}>
                <Icon size={21} />
                {label}
              </button>
            ))}
          </nav>
          <button className="membership" onClick={() => go("more")}>
            <i />
            {d.company.name} · {d.team.name}
          </button>
        </div>
      </header>
      <main className="wrap content" aria-busy={busy}>
        {view !== "reminders" && <ReminderBar uid={d.uid} now={now} go={go} />}
        {view === "reminders" ? (
          <Reminders d={d} now={now} />
        ) : view === "home" ? (
          <Dashboard {...{ d, now, date, setDay, go }} />
        ) : view === "gallery" ? (
          <Gallery d={d} />
        ) : view === "learning" ? (
          <Learning d={d} />
        ) : view === "notices" ? (
          <Announcements d={d} />
        ) : view === "week" ? (
          <Week dirtyRef={dirtyRef} uid={d.uid} key={d.uid} />
        ) : view === "more" ? (
          <section className="stack narrow">
            <h1>
              {d.profile.first_name} {d.profile.last_name}
            </h1>
            <p>
              {d.team.name} · פלוגת {d.company.name}
            </p>
            <button className="card row" onClick={() => go("week")}>
              <NotebookPen />
              השבוע שלי
              <ChevronLeft className="ms-auto" />
            </button>
            <button className="card row" onClick={() => go("learning")}>
              <GraduationCap />
              מרכז למידה
              <ChevronLeft className="ms-auto" />
            </button>
            <button className="card row" onClick={() => go("gallery")}>
              <Images />
              גלריה
              <ChevronLeft className="ms-auto" />
            </button>
            <button className="card row" onClick={() => go("notices")}>
              <Megaphone />
              לוח מודעות
              <ChevronLeft className="ms-auto" />
            </button>
            <button className="card row" onClick={() => go("reminders")}>
              <Bell />
              התזכורות שלי
              <ChevronLeft className="ms-auto" />
            </button>
            {["profile", ...d.roles.filter((r) => r !== "content")].map((v) => {
              const Icon = v === "admin" ? ShieldCheck : v === "deputy" ? Building2 : Users
              return (
                <button className="card row" key={v} onClick={() => go(v)}>
                  <Icon />
                  {roles[v] || "פרופיל ותפקידים"}
                  <ChevronLeft className="ms-auto" />
                </button>
              )
            })}
            {logout}
          </section>
        ) : ["task", "assignment", "experience"].includes(view) ? (
          <Coursework {...{ d, send, view }} key={view} />
        ) : (
          <Management d={d} send={send} view={view} key={view} />
        )}
      </main>
    </div>
  )
}
