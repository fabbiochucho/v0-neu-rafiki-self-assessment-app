// A stand-in for the AI provider, for the end-to-end tests only (ANTHROPIC_BASE_URL points here).
// It answers every request with fixed text, so no message ever leaves the machine.
// GET /last returns the last request it was sent, so a test can check what the app passed on.
import { createServer } from "node:http"

let last = null

createServer((req, res) => {
  if (req.method === "GET") {
    res.writeHead(200, { "content-type": "application/json" })
    return res.end(JSON.stringify(last))
  }
  let raw = ""
  req.on("data", (c) => (raw += c))
  req.on("end", () => {
    last = JSON.parse(raw || "{}")
    const asked = String(last.messages?.at(-1)?.content ?? "")
    // Lets a test check that a reply that sounds like a diagnosis never reaches the person.
    let text = asked.includes("e2e-diagnose") ? "You have ADHD." : "E2E fake reply: screening is not diagnosis."
    // Approved answers (lib/ask/core.ts) ask for JSON with numbered citations. Markers in the question
    // make the stand-in misbehave, so a test can check that an unsupported answer is never shown.
    if (String(last.system ?? "").includes("Reply with ONLY this JSON")) {
      // Only the question counts: the passages come before it and may contain the same words.
      const q = asked.slice(asked.lastIndexOf("Question:"))
      text = JSON.stringify({
        answer: q.includes("e2e-nocite") ? "E2E uncited answer." : "E2E approved answer [1].",
        cited: q.includes("e2e-nocite") ? [] : [1],
        confident: !q.includes("e2e-unsure"),
        harmful: false,
        language: "en",
      })
    }
    res.writeHead(200, { "content-type": "application/json" })
    res.end(
      JSON.stringify({
        id: "msg_e2e",
        type: "message",
        role: "assistant",
        model: last.model ?? "fake",
        content: [{ type: "text", text }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    )
  })
}).listen(4010, "127.0.0.1", () => console.log("fake AI on http://127.0.0.1:4010"))
