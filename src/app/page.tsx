import Application from "@/components/application"
import { demo } from "@/lib/server"
import { connection } from "next/server"
export default async function Page() {
  await connection()
  return <Application google={!demo() && !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET} />
}
