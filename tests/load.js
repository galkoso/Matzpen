import http from "k6/http"
import { check, sleep } from "k6"
export default function () {
  if (writeId) {
    const r = http.post(endpoint.split("/api/")[0] + "/api/action", JSON.stringify({ op: "complete", id: writeId, done: __ITER % 2 === 0 }), {
      headers: { Cookie: tokens[__VU - 1], Origin: "http://localhost:3100", "Content-Type": "application/json" },
    })
    check(r, { "completion write": (v) => v.status === 200 && v.body === "true" })
    sleep(0.5)
    return
  }
  const res = http.get(endpoint, { headers: { Cookie: tokens[__VU - 1] } })
  check(res, { "authenticated dashboard": (r) => r.status === 200 && r.json("state") === "ready" && r.json("uid").endsWith(String(__VU).padStart(12, "0")) })
  sleep(0.5)
}
