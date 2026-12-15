import { differenceInCalendarDays, parseISO, startOfWeek, addDays, format } from "date-fns"
import { formatInTimeZone, fromZonedTime } from "date-fns-tz"
import { he } from "date-fns/locale"
export const zone = "Asia/Jerusalem"
export const local = (d: string | Date, pattern = "yyyy-MM-dd") => formatInTimeZone(d, zone, pattern, { locale: he })
export const utc = (s: string) => fromZonedTime(s, zone).toISOString()
export const shift = (day: string, n: number) => format(addDays(parseISO(day), n), "yyyy-MM-dd")
export const sunday = (day: string) => format(startOfWeek(parseISO(day), { weekStartsOn: 0 }), "yyyy-MM-dd")
export function course(today: string, start?: string | null, end?: string | null) {
  if (!start || !end) return "תאריכי הקורס טרם נקבעו"
  if (today < start) return "הקורס טרם התחיל"
  if (today > end) return "הקורס הסתיים"
  const diff = (a: string, b: string) => differenceInCalendarDays(parseISO(a), parseISO(b))
  return { day: diff(today, start) + 1, week: 1 + diff(sunday(today), sunday(start)) / 7, left: diff(end, today) }
}
