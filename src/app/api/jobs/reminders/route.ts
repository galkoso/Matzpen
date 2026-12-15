import { run } from "@/modules/jobs/auth"
import { deliver } from "@/modules/push"
export function POST(req: Request) {
  return run(req, "reminders", deliver)
}
