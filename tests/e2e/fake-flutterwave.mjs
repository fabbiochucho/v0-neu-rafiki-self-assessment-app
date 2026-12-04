// A stand-in for Flutterwave, for the end-to-end tests only (FLUTTERWAVE_TEST_BASE_URL points here).
// No money and no card details are involved, and nothing leaves the machine.
//   POST /v3/payments                  the app starts a payment: remembered, a made-up checkout link comes back
//   GET  /v3/transactions/:id/verify   what "Flutterwave says" about a payment (set by the test first)
//   POST /v3/transactions/:id/refund   the app asks for a refund: remembered
//   POST /e2e/transactions             the test says what a payment's verify reply is
//   GET  /e2e/state                    everything remembered, for the test to check
import { createServer } from "node:http"

const state = { payments: [], refunds: [], transactions: {} }
const send = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json" })
  res.end(JSON.stringify(body))
}

createServer((req, res) => {
  let raw = ""
  req.on("data", (c) => (raw += c))
  req.on("end", () => {
    const body = raw ? JSON.parse(raw) : {}
    const path = new URL(req.url, "http://x").pathname
    const tx = path.match(/^\/v3\/transactions\/([^/]+)\/(verify|refund)$/)
    if (req.method === "GET" && path === "/e2e/state") return send(res, 200, state)
    if (req.method === "POST" && path === "/e2e/transactions") {
      state.transactions[String(body.id)] = body
      return send(res, 200, { ok: true })
    }
    if (req.method === "POST" && path === "/v3/payments") {
      state.payments.push({ authorization: req.headers.authorization, ...body })
      return send(res, 200, { status: "success", data: { link: `http://127.0.0.1:4011/checkout/${body.tx_ref}` } })
    }
    if (tx && tx[2] === "verify" && req.method === "GET") {
      const known = state.transactions[tx[1]]
      return known ? send(res, 200, { status: "success", data: known }) : send(res, 404, { status: "error", message: "No transaction was found for this id" })
    }
    if (tx && tx[2] === "refund" && req.method === "POST") {
      state.refunds.push({ id: tx[1], ...body })
      return send(res, 200, { status: "success", data: { id: 555000 + state.refunds.length } })
    }
    send(res, 404, { status: "error", message: "not found" })
  })
}).listen(4011, "127.0.0.1", () => console.log("fake Flutterwave on http://127.0.0.1:4011"))
