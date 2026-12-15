// Only identical occurrences from opposite sources can represent a shared invitation.
export function combine<T extends { starts: string; ends: string; occurrence: string | null; team_id: number | null }>(events: T[]) {
  const result: (T & { both: boolean })[] = []
  const seen = new Map<string, number>()
  for (const e of events) {
    const key = JSON.stringify([e.occurrence, e.starts, e.ends])
    const index = e.occurrence ? seen.get(key) : undefined
    if (index !== undefined && !!result[index].team_id !== !!e.team_id && !result[index].both) {
      result[index].both = true
      continue
    }
    if (e.occurrence) seen.set(key, result.length)
    result.push({ ...e, both: false })
  }
  return result
}
