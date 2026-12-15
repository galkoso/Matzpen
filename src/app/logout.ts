"use server"
import { session } from "@/lib/server"
export async function logout() {
  const db = await session()
  const { error } = await db.auth.signOut({ scope: "local" })
  return !error
}
