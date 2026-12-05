// A stand-in for ANDA, for the end-to-end tests only (NEXT_PUBLIC_ANDA_APP_URL points here).
// Nothing leaves the machine. It does not check the token's signature; it only reads its claims.
//   GET /api/federation/imoye-summary   remembered with the token's claims; a made-up summary comes back
//   GET /e2e/state                      everything remembered, for the test to check
import { createServer } from "node:http"

const calls = []
const send = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json" })
  res.end(JSON.stringify(body))
}

createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname
  if (req.method === "GET" && path === "/e2e/state") return send(res, 200, { calls })
  if (req.method === "GET" && path === "/api/federation/imoye-summary") {
    let claims = {}
    try {
      claims = JSON.parse(Buffer.from((req.headers.authorization ?? "").split(".")[1], "base64url").toString())
    } catch {}
    calls.push(claims)
    return send(res, 200, {
      product: "anda",
      learners: [
        {
          name: "E2E Learner",
          reports_30_days: 3,
          last_report: "2026-12-03",
          attendance: { present: 2, late: 1, left_early: 0, absent: 0 },
          working_on: ["Counts to 20"],
          mastered: ["Names five colours"],
          paused: 1,
          notes: "must not come through",
        },
      ],
    })
  }
  send(res, 404, { error: "not found" })
}).listen(4012, "127.0.0.1", () => console.log("fake ANDA on http://127.0.0.1:4012"))
