export type Summary = {
  scope: string
  status: "connected" | "disconnected" | "reauth" | "failed" | "syncing"
  synced: string | null
  provider: "google" | "mock" | null
}
export type Connection = Summary & { name: string; owner: string | null; label: string | null; problem: string | null; retry: string | null }
export type Selection = { scope: string; id: string; labels: string[] }
