import { session } from "@/lib/server"
import { finish } from "@/modules/calendar/server"
import { redirect } from "next/navigation"
export async function GET(req: Request) {
  let result = "error=calendar"
  try {
    result = (await finish(await session(), new URL(req.url).searchParams)).toString()
  } catch {
    /* Never log authorization codes or provider errors. */
  }
  redirect("/?" + result)
}
