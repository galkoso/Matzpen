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
