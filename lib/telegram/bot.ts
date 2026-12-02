// NeuRafiki on Telegram: a low-bandwidth way to ask questions (verified answers spec 3.4). Pure: no network,
// no database, so tests load it directly. Ported from CRAFT's telegramBot.ts.
//   /link CODE   link this chat to a NeuRafiki account (the code comes from the Account page, valid 10 minutes)
//   any text     a question, answered only from approved sources (never free-form)
//   /stop        unlink this chat
// No screenings here: they're long, the data is sensitive, and the web form already works on slow connections.
import { createHash, timingSafeEqual } from "node:crypto"
import { isLang, labelFor, type Lang, type Reply } from "@/lib/ask/core"

export const CODE_MINUTES = 10

export type Command = { name: "link" | "ask" | "stop" | "help" | "unknown"; arg: string }

export function parseCommand(text: string): Command {
  const m = /^\/(\w+)(?:@\w+)?\s*([\s\S]*)$/.exec(text.trim())
  if (!m) return { name: "ask", arg: text.trim() } // plain text is a question
  const name = m[1].toLowerCase()
  const arg = m[2].trim()
  // Telegram's "t.me/<bot>?start=CODE" link arrives as "/start CODE".
  if (name === "link" || (name === "start" && arg)) return { name: "link", arg }
  if (name === "start" || name === "help") return { name: "help", arg: "" }
  if (name === "ask" || name === "stop") return { name, arg }
  return { name: "unknown", arg }
}

export const HELP = [
  "NeuRafiki on Telegram",
  "Send a question and I'll answer only from sources NeuRafiki has checked and approved.",
  "You're talking to an AI, not a person. It doesn't give a diagnosis, and it isn't for emergencies: if someone is in danger, contact your local emergency services.",
  "/stop — unlink this chat",
].join("\n")

export const HOW_TO_LINK =
  "This chat isn't linked to a NeuRafiki account yet. Sign in to NeuRafiki, open Account, choose \"Link Telegram\" and send me the code like this: /link CODE"

/** Codes are compared by hash, so a database leak doesn't reveal usable codes. */
export const hashCode = (code: string) => createHash("sha256").update(code.trim().toUpperCase()).digest("hex")

/** Checks Telegram's X-Telegram-Bot-Api-Secret-Token header. No secret configured means every call is refused. */
export function secretMatches(given: string | null, want = process.env.TELEGRAM_WEBHOOK_SECRET ?? ""): boolean {
  if (!want || !given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(want)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Telegram tells us the app language ("fr", "pt-BR"); anything we don't support falls back to English. */
export function chatLanguage(code: unknown): Lang {
  const base = typeof code === "string" ? code.slice(0, 2).toLowerCase() : ""
  return isLang(base) ? base : "en"
}

/** Telegram messages are capped at 4096 characters. */
export const clip = (text: string, max = 3500) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`)

/** A reply as plain text: the label on its own line first, then the answer, then the sources. */
export function formatReply(r: Pick<Reply, "kind" | "text" | "citations">): string {
  const label = labelFor(r)
  const sources = r.citations.map((c) => `[${c.n}] ${c.title} (${c.publisher})${c.url ? ` ${c.url}` : ""}`)
  return clip([label, r.text, sources.length ? `Sources\n${sources.join("\n")}` : null].filter(Boolean).join("\n\n"))
}
