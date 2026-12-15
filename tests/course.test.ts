import { expect, it } from "vitest"
import { course } from "../src/lib/time"
it("starts week two on Sunday after a partial week", () => {
  expect(course("2026-12-13", "2026-12-10", "2026-12-20")).toEqual({ day: 4, week: 2, left: 7 })
})
import { utc, local } from "../src/lib/time"
it("handles missing, future and finished courses", () => {
  expect(course("2026-01-01")).toContain("טרם")
  expect(course("2026-01-01", "2026-01-02", "2026-01-05")).toContain("טרם")
  expect(course("2026-01-06", "2026-01-02", "2026-01-05")).toContain("הסתיים")
  expect(course("2026-01-05", "2026-01-02", "2026-01-05")).toMatchObject({ left: 0 })
})
it("resolves summer and winter offsets", () => {
  expect(utc("2026-07-01T10:00")).toBe("2026-07-01T07:00:00.000Z")
  expect(local("2026-12-01T22:00:00Z")).toBe("2026-12-02")
})
