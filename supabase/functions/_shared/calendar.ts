// Shared by the interactive Next.js connection flow and scheduled Deno worker.
export type Token = { access: string; refresh: string; expires: number }
export type Choice = { id: string; label: string }
type Moment = { date?: string; dateTime?: string; timeZone?: string }
type Entry = { iCalUID?: string; originalStartTime?: Moment; id: string; summary?: string; location?: string; start?: Moment; end?: Moment; status?: string }
type Page = { items?: Entry[]; nextPageToken?: string; nextSyncToken?: string }
export type Credentials = { client: string; secret: string }
export type Provider = {
  list(access: string): Promise<Choice[]>
  page(calendar: string, access: string, cursor?: string, pageToken?: string): Promise<Page>
  refresh(token: Token): Promise<Token>
}
export class CalendarError extends Error {
  constructor(public code: "reset" | "reauth" | "temporary" | "quota" | "denied" | "busy" | "duplicate" | "invalid" | "expired") {
    super(code)
  }
}
const day = 86400000
export function normalize(e: Entry) {
  if (!e.id) throw new CalendarError("invalid")
  if (e.status === "cancelled") return { id: e.id, cancelled: true }
  const start = e.start?.date || e.start?.dateTime,
    end = e.end?.date || e.end?.dateTime
  if (!start || !end || !!e.start?.date !== !!e.end?.date) throw new CalendarError("invalid")
  return {
    id: e.id,
    identity: e.iCalUID ? JSON.stringify([e.iCalUID, e.originalStartTime?.date || e.originalStartTime?.dateTime || null]) : undefined,
    title: e.summary?.trim() || "אירוע ללא כותרת",
    location: e.location || null,
    start,
    end,
    allDay: !!e.start?.date,
    startZone: e.start?.timeZone || "Asia/Jerusalem",
    endZone: e.end?.timeZone || "Asia/Jerusalem",
  }
}
export class Google implements Provider {
  constructor(
    private keys: Credentials,
    private http: typeof fetch = fetch,
  ) {}
  private async token(params: Record<string, string>, refresh?: string) {
    const res = await this.http("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ ...params, client_id: this.keys.client, client_secret: this.keys.secret }),
      signal: AbortSignal.timeout(10000),
    })
    const data = await res.json()
    if (!res.ok) throw new CalendarError(data.error === "invalid_grant" ? "reauth" : "temporary")
    if (!data.access_token || !(data.refresh_token || refresh)) throw new CalendarError("reauth")
    return { access: data.access_token, refresh: data.refresh_token || refresh, expires: Date.now() + data.expires_in * 1000 }
  }
  exchange(code: string, verifier: string, redirect: string) {
    return this.token({ code, code_verifier: verifier, redirect_uri: redirect, grant_type: "authorization_code" })
  }
  refresh(token: Token) {
    return this.token({ refresh_token: token.refresh, grant_type: "refresh_token" }, token.refresh)
  }
  private async get(path: string, access: string, query: URLSearchParams) {
    const res = await this.http("https://www.googleapis.com/calendar/v3/" + path + "?" + query, {
      headers: { Authorization: "Bearer " + access },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    })
    if (res.status === 410) throw new CalendarError("reset")
    if (res.status === 401) throw new CalendarError("expired")
    if (res.status === 429) throw new CalendarError("quota")
    if (res.status === 403) {
      const error = await res.json().catch(() => ({}))
      throw new CalendarError(/rateLimit|quota/i.test(error.error?.errors?.[0]?.reason) ? "quota" : "reauth")
    }
    if (res.status === 404) throw new CalendarError("reauth")
    if (!res.ok) throw new CalendarError("temporary")
    return res.json()
  }
  async list(access: string) {
    const result: Choice[] = []
    const query = new URLSearchParams({ minAccessRole: "reader", maxResults: "250", fields: "nextPageToken,items(id,summary,summaryOverride,deleted)" })
    for (let i = 0; i < 40; i++) {
      const page = await this.get("users/me/calendarList", access, query)
      for (const item of page.items || []) if (!item.deleted && item.id) result.push({ id: item.id, label: item.summaryOverride || item.summary || item.id })
      if (!page.nextPageToken) return result
      query.set("pageToken", page.nextPageToken)
    }
    throw new CalendarError("invalid")
  }
  page(calendar: string, access: string, cursor?: string, pageToken?: string) {
    const query = new URLSearchParams({
      singleEvents: "true",
      showDeleted: "true",
      maxResults: "1000",
      timeZone: "Asia/Jerusalem",
      fields: "items(id,iCalUID,originalStartTime,status,summary,location,start,end),nextPageToken,nextSyncToken",
    })
    if (cursor) query.set("syncToken", cursor)
    else {
      query.set("timeMin", new Date(this.anchor - 180 * day).toISOString())
      query.set("timeMax", new Date(this.anchor + 365 * day).toISOString())
    }
    if (pageToken) query.set("pageToken", pageToken)
    return this.get("calendars/" + encodeURIComponent(calendar) + "/events", access, query)
  }
  private anchor = Date.now()
}
export class Fictional implements Provider {
  constructor(private scope: string) {}
  async list() {
    return ["יומן הקורס", "קבוצת למידה"].map((label, i) => ({ id: this.scope + "-" + i, label: label + " · הדגמה" }))
  }
  async refresh(token: Token) {
    return { ...token, expires: Date.now() + day }
  }
  async page(calendar: string, _access: string, cursor?: string) {
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jerusalem" }).format(new Date())
    if (cursor === today) return { items: [], nextSyncToken: today }
    if (cursor) throw new CalendarError("reset")
    const items: Entry[] = []
    const team = this.scope.startsWith("team:")
    for (let i = -7; i <= 14; i++) {
      const date = (n: number) => new Date(Date.parse(today) + n * day).toISOString().slice(0, 10)
      const label = calendar.endsWith("-1") ? "למידה משותפת" : team ? "סדנת צוות" : "מפגש פלוגתי"
      items.push({
        id: "series-" + date(i),
        summary: label,
        location: team ? "חדר צוות" : "אולם מרכזי",
        start: { dateTime: date(i) + (team ? "T09:00:00" : "T11:00:00") },
        end: { dateTime: date(i) + (team ? "T10:30:00" : "T12:00:00") },
      })
      if (i === 1 && team) items.push({ id: "day", summary: "יום למידה עצמית", start: { date: date(i) }, end: { date: date(i + 1) } })
    }
    return { items, nextSyncToken: today }
  }
}
export async function readChanges(
  provider: Provider,
  id: string,
  access: string,
  cursor?: string,
): Promise<{ changes: ReturnType<typeof normalize>[]; full: boolean; cursor: string }> {
  const changes = new Map<string, ReturnType<typeof normalize>>()
  let pageToken: string | undefined
  for (let i = 0; i < 50; i++) {
    let page: Page
    try {
      page = await provider.page(id, access, cursor, pageToken)
    } catch (e) {
      if (cursor && e instanceof CalendarError && e.code === "reset") return readChanges(provider, id, access, undefined)
      throw e
    }
    for (const entry of page.items || []) changes.set(entry.id, normalize(entry))
    pageToken = page.nextPageToken
    if (!pageToken) {
      if (!page.nextSyncToken) throw new CalendarError("invalid")
      return { changes: [...changes.values()], full: !cursor, cursor: page.nextSyncToken }
    }
  }
  throw new CalendarError("invalid")
}
export type Candidate = Choice & { provider: "google" | "mock"; token: Token }
export type Job = (op: string, args?: Record<string, unknown>) => Promise<unknown>
export async function synchronize(job: Job, keys: Credentials, replace?: Candidate, adapter?: Provider) {
  const claim = (await job("claim", { replace: !!replace })) as (Candidate & { lease: string; cursor?: string }) | false
  if (!claim) throw new CalendarError("busy")
  const lease = claim.lease
  const selected = replace || claim
  try {
    const provider = adapter || (selected.provider === "mock" ? new Fictional(selected.id.split("-")[0]) : new Google(keys))
    let token = selected.token
    if (!token) throw new CalendarError("reauth")
    if (token.expires < Date.now() + 90000) token = await provider.refresh(token)
    const read = () => readChanges(provider, selected.id, token.access, replace ? undefined : claim.cursor)
    let snapshot
    try {
      snapshot = await read()
    } catch (e) {
      if (!(e instanceof CalendarError) || e.code !== "expired") throw e
      token = await provider.refresh(token)
      snapshot = await read()
    }
    const replacement = replace ? { id: replace.id, label: replace.label, provider: replace.provider } : undefined
    if (!(await job("publish", { ...snapshot, lease, token, replacement }))) throw new CalendarError("busy")
    return true
  } catch (error) {
    const problem = error instanceof CalendarError ? (error.code === "expired" ? "reauth" : error.code) : "temporary"
    await job("fail", { lease, problem, replace: !!replace })
    throw new CalendarError(problem)
  }
}
