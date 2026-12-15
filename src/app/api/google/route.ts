import { randomBytes, createHash } from "node:crypto"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
const digest = (v: string) => createHash("sha256").update(v).digest("hex")
export async function GET() {
  const client_id = process.env.GOOGLE_CLIENT_ID
  if (!client_id || !process.env.GOOGLE_CLIENT_SECRET) redirect("/?error=auth")
  const [state, nonce, verifier] = Array.from({ length: 3 }, () => randomBytes(32).toString("base64url"))
  ;(await cookies()).set("oauth", JSON.stringify({ state, nonce, verifier }), {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    maxAge: 600,
    path: "/api/google",
  })
  const query = new URLSearchParams({
    client_id,
    redirect_uri: process.env.APP_URL + "/api/google/callback",
    response_type: "code",
    scope: "openid email",
    state,
    nonce: digest(nonce),
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  })
  redirect("https://accounts.google.com/o/oauth2/v2/auth?" + query)
}
