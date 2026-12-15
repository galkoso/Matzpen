import { session } from "@/lib/server"
import { finishDrive } from "@/modules/media/server"
import { redirect } from "next/navigation"
export async function GET(req: Request) {
  let result = "error=drive"
  try {
    await finishDrive(await session(), new URL(req.url).searchParams)
    result = "drive=connected"
  } catch {
    /* Never log authorization codes or provider errors. */
  }
  redirect("/?" + result)
}
