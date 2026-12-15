import { test, expect, Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { createClient } from "@supabase/supabase-js"
import { seal } from "../scripts/crypto.mjs"
process.loadEnvFile(".env.local")
if (process.env.SUPABASE_URL !== "http://127.0.0.1:56421") throw Error("Local only")
const root = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY!)
const click = (p: Page, name: string) => p.getByRole("button", { name, exact: true }).first().click()
async function screenshot(p: Page, name: string) {
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: "test-results/screens/" + name + ".png", fullPage: true })
}
async function login(p: Page, name: string) {
  await p.goto("/")
  await click(p, name)
  await expect(p.getByText("לוח זמנים")).toBeVisible()
}
test("mobile dashboard, schedule, tasks, assignments, details and session", async ({ page: p }) => {
  await login(p, "צוער")
  await screenshot(p, "dashboard")
  await click(p, "שבועי")
  await expect(p.locator(".week-heading")).toHaveCount(7)
  await click(p, "הבא")
  await click(p, "יומי")
  await click(p, "היום")
  await click(p, "משימות")
  await screenshot(p, "tasks")
  await click(p, "סמן כבוצע")
  await click(p, "בוצעו")
  await click(p, "ביטול ביצוע")
  await expect(p.getByText("אין פריטים להצגה")).toBeVisible()
  await click(p, "מטלות")
  await screenshot(p, "assignments")
  await click(p, "התנסויות")
  await p.locator("summary").first().click()
  await screenshot(p, "experiences")
  await click(p, "עוד")
  await click(p, "פרופיל ותפקידים")
  await expect(p.getByText("התפקידים שלי")).toBeVisible()
  await click(p, "עוד")
  await click(p, "התנתקות")
  await expect(p.getByText("הרשמה חדשה")).toBeVisible()
})
test("responsive Hebrew layout and core accessibility", async ({ page: p }) => {
  await login(p, "צוער")
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [360, 800],
    [768, 1024],
    [1440, 960],
  ]) {
    await p.setViewportSize({ width, height })
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.dir === "rtl")).toBe(true)
    await screenshot(p, "layout-" + width)
  }
  const violations = (await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
})
for (const [name, file, heading] of [
  ["ממ״ש", "manager", "ניהול צוות 1"],
  ["סמ״פ", "deputy", "סמ״פ · פלוגת ארבל"],
  ["מנהל מערכת", "admin", "ניהול מערכת"],
]) {
  test(file + " management", async ({ page: p }) => {
    await login(p, name)
    await click(p, "עוד")
    await click(p, name)
    await expect(p.getByRole("heading", { name: heading })).toBeVisible()
    await screenshot(p, file)
    if (file === "manager") {
      await click(p, "מועדי הגשה")
      const details = p.locator("details.card").first()
      await details.locator("summary").click()
      const input = details.locator("input"),
        previous = await input.inputValue()
      await input.fill(previous.slice(0, 11) + "12:34")
      await click(p, "שמירה")
      await expect(p.getByRole("status").first()).toBeVisible()
      await p.locator("details.card").filter({ hasText: "12:34" }).first().locator("summary").click()
      await p.locator("input:visible").first().fill(previous)
      await click(p, "שמירה")
      await expect(p.locator("details.card").filter({ hasText: "12:34" })).toHaveCount(0)
    }
    if (file === "admin") {
      await click(p, "הזמנות")
      await p.getByText("יצירת קודי הזמנה").click()
      await click(p, "שמירה")
      await expect(p.getByText("השינויים נשמרו")).toBeVisible()
      await click(p, "הצגת קוד")
      await expect(p.getByText("העתקה")).toBeVisible()
      await click(p, "תוכן")
      await p.getByText("הוספת התנסות").click()
      const title = "בדיקת דפדפן " + Date.now()
      try {
        for (const field of ["כותרת", "מטרות", "הנחיות", "דגשים"])
          await p.getByLabel(field, { exact: true }).filter({ visible: true }).first().fill(title, { timeout: 3000 })
        await click(p, "שמירה")
        await expect(p.getByText(title, { exact: true }).first()).toBeVisible()
      } finally {
        await root.from("experiences").delete().eq("title", title)
      }
    }
  })
}
test("new user registers once and returns without a code", async ({ page: p }) => {
  const id = "00000000-0000-4000-8000-000000000301"
  test.skip(!!(await root.from("profiles").select().eq("id", id).maybeSingle()).data, "Local demo identity already registered")
  const code = crypto.randomUUID(),
    { hash, cipher } = seal(code)
  await root.from("invitations").insert({ team_id: 1, digest: hash, cipher })
  try {
    await p.goto("/")
    await click(p, "הרשמה חדשה")
    await expect(p.getByText("הצטרפות לקורס")).toBeVisible()
    await screenshot(p, "registration")
    await p.getByLabel("שם פרטי").fill("טל")
    await p.getByLabel("שם משפחה").fill("בדיקה")
    await p.getByLabel("קוד הזמנה").fill(code)
    await click(p, "השלמת הרשמה")
    await expect(p.getByText("שלום, טל")).toBeVisible()
    await p.reload()
    await expect(p.getByText("שלום, טל")).toBeVisible()
  } finally {
    await root.from("audit").delete().eq("actor", id)
    await root.from("invitations").delete().eq("digest", hash)
    await root.from("profiles").delete().eq("id", id)
    await root.from("attempts").delete().eq("actor", id)
  }
})
test("manager confirms the calendar, sees scoped events and disconnects", async ({ page: p }) => {
  await login(p, "ממ״ש")
  await click(p, "עוד")
  await click(p, "ממ״ש")
  await click(p, "יומנים")
  await expect(p.getByRole("heading", { name: "ניהול יומנים" })).toBeVisible()
  const status = await (await p.request.get("/api/calendar")).json()
  test.skip(!!status.connections[0].provider, "Preserve an existing connection")
  try {
    await click(p, "חיבור יומן הדגמה")
    await p.getByLabel("בחירת יומן").selectOption("0")
    await screenshot(p, "calendar-selection")
    await click(p, "אישור וסנכרון")
    await expect(p.getByText("מחובר", { exact: true })).toBeVisible()
    await screenshot(p, "calendar-connected")
    await click(p, "סנכרון עכשיו")
    await expect(p.getByText("הסנכרון הושלם")).toBeVisible()
    await click(p, "בית")
    await expect(p.getByText("סדנת צוות")).toBeVisible()
    await screenshot(p, "calendar-day")
    await click(p, "שבועי")
    await expect(p.locator(".week-heading")).toHaveCount(7)
    await click(p, "עוד")
    await click(p, "ממ״ש")
    await click(p, "יומנים")
    p.once("dialog", (dialog) => dialog.accept())
    await click(p, "ניתוק")
    await expect(p.getByText("לא מחובר", { exact: true })).toBeVisible()
  } finally {
    await p.request.post("/api/calendar", { headers: { origin: "http://localhost:3100" }, data: { op: "disconnect", scope: "team:1" } })
  }
})
test("administrator sees all slots and filters the calendar list", async ({ page: p }) => {
  await login(p, "מנהל מערכת")
  await click(p, "עוד")
  await click(p, "מנהל מערכת")
  await click(p, "יומנים")
  await expect(p.locator("article")).toHaveCount(26)
  await p.getByRole("searchbox").fill("צוות 21")
  await expect(p.locator("article")).toHaveCount(1)
  await screenshot(p, "calendar-admin")
})
test("private journal saves corrections, rejects concurrent edits and recovers a weekly draft", async ({ page: p, context }) => {
  const user = "00000000-0000-4000-8000-000000000001"
  await login(p, "צוער")
  const open = async (page: Page) => {
    await click(page, "עוד")
    await click(page, "השבוע שלי")
    await expect(page.getByLabel("יומן אישי")).toBeVisible()
  }
  await open(p)
  const key = await p.evaluate(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jerusalem" }).format(new Date()))
  const date = new Date(key)
  date.setUTCDate(date.getUTCDate() - date.getUTCDay())
  const week = date.toISOString().slice(0, 10)
  test.skip(!!(await root.from("notes").select().eq("owner_id", user).in("on_date", [key, week])).data?.length, "preserve existing notes")
  try {
    const other = await context.newPage()
    await other.goto("/")
    await open(other)
    await p.getByLabel("יומן אישי").fill("למדתי להקשיב")
    await click(p, "הוספת אירוע אישי")
    await p.getByLabel("תוספת אישית").fill("תרגול אישי")
    await expect(p.getByText("נשמר", { exact: true })).toBeVisible()
    await screenshot(p, "journal")
    await other.getByLabel("יומן אישי").fill("טיוטה ישנה")
    await expect(other.getByText("קיימת גרסה חדשה יותר")).toBeVisible()
    await other.close()
    await click(p, "סכמ״ש")
    await expect(p.getByText("למדתי להקשיב")).toBeVisible()
    await expect(p.getByText("תוספת · תרגול אישי")).toBeVisible()
    await p.getByLabel("סיכום שבועי").fill("סיכום בדיקה")
    await expect(p.getByText("נשמר", { exact: true })).toBeVisible()
    await screenshot(p, "summary")
    await click(p, "הקודם")
    await expect(p.getByLabel("סיכום שבועי")).toHaveValue("")
    await click(p, "הבא")
    await expect(p.getByLabel("סיכום שבועי")).toHaveValue("סיכום בדיקה")
  } finally {
    await root.from("notes").delete().eq("owner_id", user).eq("kind", "day").eq("on_date", key)
    await root.from("notes").delete().eq("owner_id", user).eq("kind", "week").eq("on_date", week)
  }
})
test("create, edit and delete a personal reminder", async ({ page: p }) => {
  await login(p, "צוער")
  const owner = "00000000-0000-4000-8000-000000000001"
  test.skip(!!(await root.from("reminders").select("id").eq("owner_id", owner)).data?.length, "preserve existing reminders")
  await click(p, "עוד")
  await click(p, "התזכורות שלי")
  try {
    await click(p, "הוספת תזכורת")
    await p.getByLabel("סוג פריט").selectOption("assignment")
    await p.getByLabel("בחירת פריט").selectOption({ index: 1 })
    await p.getByLabel("מתי להזכיר?").selectOption("fixed")
    await p.getByLabel("מועד התזכורת").fill("2098-03-30T09:00")
    await click(p, "שמירת תזכורת")
    await expect(p.getByText(/30.03.98/)).toBeVisible()
    await click(p, "עריכה")
    await p.getByLabel("מועד התזכורת").fill("2098-04-01T12:00")
    await click(p, "שמירת תזכורת")
    await expect(p.getByText(/01.04.98/)).toBeVisible()
    await screenshot(p, "reminders")
    p.once("dialog", (d) => d.accept())
    await click(p, "מחיקה")
    await expect(p.getByRole("article")).toHaveCount(0)
  } finally {
    await root.from("reminders").delete().eq("owner_id", owner).eq("kind", "assignment").gte("fixed_at", "2098-03-30").lt("fixed_at", "2098-04-02")
  }
})
test("administrator publishes and hides a team announcement shown on the cadet dashboard", async ({ page: p, browser }) => {
  const title = "הודעת בדיקה " + Date.now()
  try {
    await login(p, "מנהל מערכת")
    await click(p, "עוד")
    await click(p, "לוח מודעות")
    await expect(p.getByText("ברוכים הבאים למצפן")).toBeVisible()
    await click(p, "ניהול ופרסום")
    await p.getByLabel("קהל יעד").selectOption("team:1")
    await p.getByLabel("כותרת").first().fill(title)
    await p.getByLabel("תוכן").first().fill("תוכן לבדיקה")
    await p.getByLabel("הודעה חשובה (מוצגת גם בדף הבית)").first().check()
    await click(p, "פרסום")
    await expect(p.getByRole("heading", { name: title })).toBeVisible()
    await screenshot(p, "announcements-manage")
    const cadet = await (await browser.newContext()).newPage()
    await login(cadet, "צוער")
    await expect(cadet.getByText(title)).toBeVisible()
    await screenshot(cadet, "announcements-dashboard")
    await cadet.getByText(title).click()
    await expect(cadet.getByRole("heading", { name: "לוח מודעות" })).toBeVisible()
    await expect(cadet.getByText("תוכן לבדיקה")).toBeVisible()
    await expect(cadet.getByRole("button", { name: "ניהול ופרסום" })).toHaveCount(0)
    await screenshot(cadet, "announcements-feed")
    const post = p.getByRole("article").filter({ hasText: title })
    await post.getByRole("button", { name: "הסתרה" }).click()
    await expect(post.getByText("מוסתרת")).toBeVisible()
    await cadet.reload()
    await click(cadet, "עוד")
    await click(cadet, "לוח מודעות")
    await expect(cadet.getByText("ברוכים הבאים למצפן")).toBeVisible()
    await expect(cadet.getByText(title)).toHaveCount(0)
  } finally {
    await root.from("announcements").delete().eq("title", title)
  }
})
