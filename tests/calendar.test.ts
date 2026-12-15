import { it, expect, vi } from "vitest"
import { readChanges, Google, normalize } from "../supabase/functions/_shared/calendar"
it("restarts invalid cursors and publishes only after all pages arrive", async () => {
  const read = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 410 }))
    .mockResolvedValueOnce(Response.json({ items: [{ id: "a", status: "cancelled" }], nextPageToken: "p" }))
    .mockResolvedValueOnce(
      Response.json({ items: [{ id: "b", summary: "one", start: { date: "2026-10-24" }, end: { date: "2026-10-26" } }], nextSyncToken: "v2" }),
    )
  const result = await readChanges(new Google({ client: "test", secret: "test" }, read), "calendar", "token", "old")
  expect(result.full).toBe(true)
  expect(result.cursor).toBe("v2")
  expect(result.changes).toEqual([{ id: "a", cancelled: true }, expect.objectContaining({ id: "b", allDay: true })])
  expect(read.mock.calls[0][0]).toContain("syncToken=old")
  expect(read.mock.calls[1][0]).not.toContain("syncToken=")
  expect(read.mock.calls[2][0]).toContain("pageToken=p")
})
it("preserves distinct recurrence instances and exceptions", () => {
  const sample = { summary: "one", start: { dateTime: "2026-12-01T10:00:00+02:00" }, end: { dateTime: "2026-12-01T11:00:00+02:00" } }
  expect(normalize({ ...sample, id: "a" })).not.toEqual(normalize({ ...sample, id: "b" }))
  expect(normalize({ id: "a", status: "cancelled" })).toEqual({ id: "a", cancelled: true })
})
import { synchronize, CalendarError } from "../supabase/functions/_shared/calendar"
it("refreshes access once on a 401 and publishes only the replacement token", async () => {
  const responses = [new Response(null, { status: 401 }), Response.json({ access_token: "fresh", expires_in: 3600 }), Response.json({ nextSyncToken: "next" })]
  const adapter = new Google({ client: "id", secret: "secret" }, async () => responses.shift()!)
  const job = vi
    .fn()
    .mockResolvedValueOnce({ lease: "abc", id: "a", token: { access: "old", refresh: "rotate", expires: Date.now() + 200000 } })
    .mockResolvedValue(true)
  await synchronize(job, { client: "", secret: "" }, undefined, adapter)
  expect(job).toHaveBeenLastCalledWith("publish", expect.objectContaining({ token: expect.objectContaining({ access: "fresh", refresh: "rotate" }) }))
})
it.each([
  [429, "quota"],
  [503, "temporary"],
  [404, "reauth"],
])("keeps previous events on %i", async (status, reason) => {
  const job = vi
    .fn()
    .mockResolvedValueOnce({ lease: "abc", id: "a", token: { access: "old", refresh: "rotate", expires: Date.now() + 200000 } })
    .mockResolvedValue(true)
  const keys = { client: "", secret: "" }
  await expect(synchronize(job, keys, undefined, new Google(keys, async () => new Response(null, { status })))).rejects.toThrow(CalendarError)
  expect(job).toHaveBeenLastCalledWith("fail", { lease: "abc", problem: reason, replace: false })
  expect(job).toHaveBeenCalledTimes(2)
})
import { combine } from "../src/modules/calendar/combine"
it("merges a shared invitation across sources but preserves separate occurrences and unrelated events", () => {
  const common = { starts: "2026-12-15T09:00:00Z", ends: "2026-12-15T10:00:00Z", title: "one", occurrence: "shared", team_id: 1, company_id: null }
  const company = { ...common, company_id: 1, team_id: null }
  const events = combine([common, company, { ...company, occurrence: "other" }, { ...common, occurrence: null }, { ...company, occurrence: null }])
  expect(events).toHaveLength(4)
  expect(events[0].both).toBe(true)
})
it("exchanges an authorization code server-side and lists every readable calendar page", async () => {
  const mock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ access_token: "sample", refresh_token: "renew", expires_in: 3600 }))
    .mockResolvedValueOnce(Response.json({ items: [{ id: "1", summary: "first" }], nextPageToken: "second" }))
    .mockResolvedValueOnce(
      Response.json({
        items: [
          { id: "2", summary: "second" },
          { id: "3", deleted: true },
        ],
      }),
    )
  const google = new Google({ client: "client", secret: "secret" }, mock)
  const token = await google.exchange("code", "verifier", "https://example.test/callback")
  expect(mock.mock.calls[0][1].body.get("code_verifier")).toBe("verifier")
  expect(await google.list(token.access)).toEqual([
    { id: "1", label: "first" },
    { id: "2", label: "second" },
  ])
  expect(mock.mock.calls[2][0]).toContain("pageToken=second")
  expect(mock.mock.calls[1][1].headers.Authorization).toBe("Bearer sample")
})
it("requires reconnection after a revoked refresh grant", async () => {
  const google = new Google({ client: "client", secret: "secret" }, async () => Response.json({ error: "invalid_grant" }, { status: 400 }))
  await expect(google.refresh({ access: "old", refresh: "invalid", expires: 0 })).rejects.toThrow("reauth")
})
