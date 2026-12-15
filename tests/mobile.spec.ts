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
function png(seed: number, w = 160, h = 120) {
  const { deflateSync, crc32 } = require("node:zlib") as typeof import("node:zlib")
  const chunk = (type: string, data: Buffer) => {
    const out = Buffer.alloc(12 + data.length)
    out.writeUInt32BE(data.length, 0)
    out.write(type, 4, "ascii")
    data.copy(out, 8)
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
    return out
  }
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3
      raw[o] = (x * 255) / w
      raw[o + 1] = (seed * 70 + y * 2) % 256
      raw[o + 2] = 160 - (y * 120) / h
    }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0)
  head.writeUInt32BE(h, 4)
  head.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}
test("cadet uploads several photos with progress, administrator moderates and the course sees approved media", async ({ page: p, browser }) => {
  const stamp = Date.now()
  const names = ["מסע-" + stamp + ".png", "טקס-" + stamp + ".png"]
  try {
    await login(p, "צוער")
    await click(p, "עוד")
    await click(p, "גלריה")
    await click(p, "העלאה")
    await p.getByLabel("קבצים (תמונות עד 25 מ״ב, וידאו עד 2 ג״ב)").setInputFiles([
      { name: names[0], mimeType: "image/png", buffer: png(stamp % 7) },
      { name: names[1], mimeType: "image/png", buffer: png((stamp % 7) + 2) },
      { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
    ])
    await p.getByLabel("מועמד לסרט הסיום").check()
    await click(p, "העלאת הקבצים")
    await expect(p.getByText("הועלה וממתין לאישור")).toHaveCount(2)
    await expect(p.getByText("סוג קובץ לא נתמך")).toBeVisible()
    await screenshot(p, "gallery-upload")
    await click(p, "ההעלאות שלי")
    await expect(p.getByRole("article").filter({ hasText: "ממתין לאישור" })).toHaveCount(2)
    await click(p, "גלריה")
    await expect(p.locator(`img[alt="${names[0]}"]`)).toHaveCount(0)

    const admin = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
    await login(admin, "מנהל מערכת")
    await click(admin, "עוד")
    await click(admin, "גלריה")
    await click(admin, "ניהול מדיה")
    await expect(admin.getByText("אחסון הדגמה מקומי")).toBeVisible()
    for (const name of names) await expect(admin.locator(`img[alt="${name}"]`)).toBeVisible()
    await admin.evaluate(() => Promise.all([...document.images].map((i) => ((i.loading = "eager"), i.decode().catch(() => undefined)))))
    await screenshot(admin, "gallery-review")
    await admin
      .getByRole("article")
      .filter({ has: admin.locator(`img[alt="${names[0]}"]`) })
      .getByRole("button", { name: "אישור" })
      .click()
    await admin
      .getByRole("article")
      .filter({ has: admin.locator(`img[alt="${names[1]}"]`) })
      .getByRole("button", { name: "דחייה" })
      .click()
    await expect(admin.locator(`img[alt="${names[0]}"]`)).toHaveCount(0)
    await admin.getByLabel("סטטוס").selectOption("approved")
    await admin.getByLabel("סרט הסיום").selectOption("true")
    await expect(admin.locator(`img[alt="${names[0]}"]`)).toBeVisible()

    const manager = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
    await login(manager, "ממ״ש")
    await click(manager, "עוד")
    await click(manager, "גלריה")
    const approved = manager.locator(`img[alt="${names[0]}"]`)
    await expect(approved).toBeVisible()
    await expect.poll(() => approved.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(160)
    // The gallery serves the device-made thumbnail; the moderator saw the original.
    await expect(approved).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/thumbs\/t\//)
    await expect(manager.locator(`img[alt="${names[1]}"]`)).toHaveCount(0)
    await screenshot(manager, "gallery")
  } finally {
    const { data } = await root.from("media_files").select("id").in("name", names)
    await root.storage.from("media").remove((data ?? []).map((r) => "uploads/" + r.id))
    await root.storage.from("thumbs").remove((data ?? []).map((r) => "t/" + r.id + ".jpg"))
    await root.from("media_files").delete().in("name", names)
  }
})
test("administrator publishes a knowledge package and the cadet opens it and tracks reading", async ({ page: p, browser }) => {
  const title = "חבילת הובלה " + Date.now()
  try {
    await login(p, "מנהל מערכת")
    await click(p, "עוד")
    await click(p, "מרכז למידה")
    await click(p, "ניהול תוכן")
    await p.getByText("חבילת ידע חדשה").click()
    await p.getByLabel("שם החבילה").fill(title)
    await p.getByLabel("תיאור").first().fill("חומרי הכנה לשבוע ההובלה")
    await p.getByLabel("מפורסם").first().check()
    await click(p, "שמירת חבילה")
    await expect(p.getByRole("heading", { name: title })).toBeVisible()
    await p.getByText("חומר חדש").click()
    const form = p.locator("details", { hasText: "חומר חדש" })
    await form.getByLabel("חבילת ידע").selectOption((await form.getByLabel("חבילת ידע").locator("option", { hasText: title }).getAttribute("value"))!)
    await form.getByLabel("כותרת").fill("מאמר על הנעת צוות")
    await form.getByLabel("סוג").selectOption("reading")
    await form.getByLabel("מקור").selectOption("url")
    await form.getByLabel("קישור", { exact: true }).fill("https://he.wikipedia.org/wiki/מוטיבציה")
    await form.getByLabel("מפורסם").check()
    await click(p, "שמירת חומר")
    await expect(p.locator("section.package", { hasText: title }).getByRole("heading", { name: "מאמר על הנעת צוות" })).toBeVisible()
    await form.getByLabel("חבילת ידע").selectOption((await form.getByLabel("חבילת ידע").locator("option", { hasText: title }).getAttribute("value"))!)
    await form.getByLabel("כותרת").fill("מצגת פתיחה")
    await form.getByLabel("סוג").selectOption("pdf")
    await form.getByLabel(/^קובץ/).setInputFiles({ name: "פתיחה.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj\n%%EOF") })
    await form.getByLabel("מפורסם").check()
    await click(p, "שמירת חומר")
    const pack = p.locator("section.package", { hasText: title })
    await expect(pack.getByRole("heading", { name: "מצגת פתיחה" })).toBeVisible()
    await expect(pack.getByRole("heading", { name: "מאמר על הנעת צוות" })).toBeVisible()
    await screenshot(p, "learning-editor")

    const cadet = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
    await login(cadet, "צוער")
    await click(cadet, "עוד")
    await click(cadet, "מרכז למידה")
    const section = cadet.locator("section.package", { hasText: title })
    await expect(section).toBeVisible()
    await expect(cadet.getByRole("button", { name: "ניהול תוכן" })).toHaveCount(0)
    await expect(section.getByRole("link", { name: "פתיחת הקישור" })).toHaveAttribute("href", "https://he.wikipedia.org/wiki/מוטיבציה")
    const download = cadet.waitForEvent("download")
    await section.getByRole("button", { name: "הורדת פתיחה.pdf" }).click()
    expect((await download).suggestedFilename()).toBe("פתיחה.pdf")
    const item = section.getByRole("article").filter({ hasText: "מצגת פתיחה" })
    await item.getByRole("button", { name: "סימון כנקרא" }).click()
    await expect(item.getByRole("button", { name: "נקרא · ביטול" })).toBeVisible()
    await screenshot(cadet, "learning")
    await item.getByRole("button", { name: "נקרא · ביטול" }).click()
    await expect(item.getByRole("button", { name: "סימון כנקרא" })).toBeVisible()
  } finally {
    const { data: pack } = await root.from("knowledge_packages").select("id").eq("title", title)
    const ids = (pack ?? []).map((x) => x.id)
    const { data: files } = await root.from("learning_resources").select("path").in("package_id", ids)
    await root.storage.from("learning").remove((files ?? []).flatMap((f) => (f.path ? [f.path] : [])))
    await root.from("learning_resources").delete().in("package_id", ids)
    await root.from("knowledge_packages").delete().in("id", ids)
  }
})
test("an interrupted large video upload continues from where it stopped", async ({ page: p }) => {
  const name = "וידאו-" + Date.now() + ".mp4"
  const video = Buffer.alloc(20 * 1024 * 1024)
  video.write("\0\0\0\x18ftypmp42", 0, "latin1")
  video.writeUInt32BE(Date.now() % 2 ** 32, 64)
  const ranges: string[] = []
  let dropped = false
  await p.route("**/api/media/session?**", async (route) => {
    const range = route.request().headers()["content-range"]
    ranges.push(range)
    // Simulate losing the connection on the second chunk.
    if (!dropped && range.startsWith("bytes 8388608-")) {
      dropped = true
      return route.abort("connectionreset")
    }
    return route.continue()
  })
  try {
    await login(p, "צוער")
    await click(p, "עוד")
    await click(p, "גלריה")
    await click(p, "העלאה")
    await p.getByLabel("קבצים (תמונות עד 25 מ״ב, וידאו עד 2 ג״ב)").setInputFiles({ name, mimeType: "video/mp4", buffer: video })
    await click(p, "העלאת הקבצים")
    await expect(p.getByText("החיבור נקטע. אפשר להמשיך מהנקודה שנעצרה")).toBeVisible()
    await expect(p.getByLabel("התקדמות " + name)).toHaveAttribute("value", "0.4")
    await screenshot(p, "gallery-resume")
    const before = ranges.length
    await click(p, "המשך העלאה")
    await expect(p.getByText("הועלה וממתין לאישור")).toBeVisible()
    expect(ranges.slice(before)).toEqual(["bytes */20971520", "bytes 8388608-16777215/20971520", "bytes 16777216-20971519/20971520"])
  } finally {
    const { data } = await root.from("media_files").select("id").eq("name", name)
    await root.storage.from("media").remove((data ?? []).map((r) => "uploads/" + r.id))
    await root.storage.from("thumbs").remove((data ?? []).map((r) => "t/" + r.id + ".jpg"))
    await root.from("media_files").delete().eq("name", name)
  }
})
test("cadet turns on reminder notifications for this device and sign-out removes it", async ({ page: p, context }) => {
  const owner = "00000000-0000-4000-8000-000000000001"
  test.skip(!!(await root.from("push_subscriptions").select("id").eq("user_id", owner)).data?.length, "preserve existing devices")
  await context.grantPermissions(["notifications"])
  // Headless Chromium has no push service and reports notifications as denied. Stub those browser pieces only.
  await p.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { get: () => "granted" })
    Notification.requestPermission = async () => "granted"
    let sub: object | null = null
    const make = () => ({
      endpoint: "http://127.0.0.1:9/push/e2e",
      toJSON: () => ({ endpoint: "http://127.0.0.1:9/push/e2e", keys: { p256dh: "B" + "A".repeat(86), auth: "C".repeat(22) } }),
      unsubscribe: async () => ((sub = null), true),
    })
    PushManager.prototype.subscribe = async () => (sub = make()) as unknown as PushSubscription
    PushManager.prototype.getSubscription = async () => sub as unknown as PushSubscription
  })
  try {
    await login(p, "צוער")
    await click(p, "עוד")
    await click(p, "התזכורות שלי")
    await p.getByText("הגדרות התראות").click()
    await expect(p.getByText("התראות כשהאפליקציה סגורה")).toBeVisible()
    await click(p, "הפעלת התראות במכשיר זה")
    await expect(p.getByRole("button", { name: "כיבוי התראות במכשיר זה" })).toBeVisible()
    await expect
      .poll(async () => (await root.from("push_subscriptions").select("endpoint").eq("user_id", owner)).data?.map((x) => x.endpoint))
      .toEqual(["http://127.0.0.1:9/push/e2e"])
    await screenshot(p, "push-settings")
    await click(p, "עוד")
    await click(p, "התנתקות")
    await expect(p.getByText("באיזה תפקיד להיכנס?")).toBeVisible()
    expect((await root.from("push_subscriptions").select("id").eq("user_id", owner)).data).toHaveLength(0)
  } finally {
    await root.from("push_subscriptions").delete().eq("user_id", owner)
  }
})
test("public privacy and terms pages are linked from sign-in and include Google's Limited Use statement", async ({ page: p }) => {
  await p.goto("/")
  await p.getByRole("link", { name: "מדיניות פרטיות" }).click()
  await expect(p.getByRole("heading", { name: "מדיניות פרטיות", level: 1 })).toBeVisible()
  await expect(p.getByText(/adheres to the Google API Services User Data Policy, including the Limited Use requirements/)).toBeVisible()
  await screenshot(p, "privacy")
  await p.getByRole("link", { name: /תנאי שימוש/ }).click()
  await expect(p.getByRole("heading", { name: "תנאי שימוש", level: 1 })).toBeVisible()
  expect((await new AxeBuilder({ page: p }).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([])
})
