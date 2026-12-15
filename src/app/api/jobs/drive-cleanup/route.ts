import { run } from "@/modules/jobs/auth"
import { cleanDrive } from "@/modules/jobs/drive"
export function POST(req: Request) {
  return run(req, "drive-cleanup", () => cleanDrive())
}
