import { defineConfig } from "@playwright/test"
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 60000,
  use: { baseURL: "http://localhost:3100", viewport: { width: 390, height: 844 }, locale: "he-IL", timezoneId: "Asia/Jerusalem" },
  webServer: { command: "pnpm dev", url: "http://localhost:3100", reuseExistingServer: true, timeout: 90000 },
})
