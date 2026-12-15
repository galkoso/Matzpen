import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { session } from "@/lib/server"
export async function GET(req: Request) {
  const jar = await cookies(),
    q = new URL(req.url).searchParams
  let ok = false
  try {
    const { state, nonce, verifier } = JSON.parse(jar.get("oauth")?.value || "{}")
    jar.set("oauth", "", { path: "/api/google", maxAge: 0 })
    if (state && state === q.get("state") && q.get("code")) {
      const r = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID!,
          client_secret: process.env.GOOGLE_CLIENT_SECRET!,
          code: q.get("code")!,
          code_verifier: verifier,
          grant_type: "authorization_code",
          redirect_uri: process.env.APP_URL + "/api/google/callback",
        }),
      })
      const token = (await r.json()).id_token
      if (token && !("picture" in JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString())))
        ok = !(await (await session()).auth.signInWithIdToken({ provider: "google", token, nonce })).error
    }
  } catch {
    ok = false
  }
  redirect(ok ? "/" : "/?error=auth")
}
