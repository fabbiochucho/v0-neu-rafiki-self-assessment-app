import { describe, it, expect } from "vitest"
import { HELP, chatLanguage, clip, formatReply, hashCode, parseCommand, secretMatches } from "@/lib/telegram/bot"
import { EDITORIAL_LABEL } from "@/lib/ask/core"

describe("telegram bot", () => {
  it("reads commands; plain text is a question", () => {
    expect(parseCommand("What is a screening?")).toEqual({ name: "ask", arg: "What is a screening?" })
    expect(parseCommand("/ask  What is ADHD? ")).toEqual({ name: "ask", arg: "What is ADHD?" })
    expect(parseCommand("/link ab12cd")).toEqual({ name: "link", arg: "ab12cd" })
    expect(parseCommand("/start AB12CD")).toEqual({ name: "link", arg: "AB12CD" }) // t.me/<bot>?start=CODE
    expect(parseCommand("/start")).toEqual({ name: "help", arg: "" })
    expect(parseCommand("/stop@NeuRafikiBot")).toEqual({ name: "stop", arg: "" })
    expect(parseCommand("/screen")).toMatchObject({ name: "unknown" })
  })

  it("the webhook secret must be set and must match exactly", () => {
    expect(secretMatches("s3cret", "s3cret")).toBe(true)
    expect(secretMatches("s3cres", "s3cret")).toBe(false)
    expect(secretMatches("s3cret-longer", "s3cret")).toBe(false)
    expect(secretMatches(null, "s3cret")).toBe(false)
    expect(secretMatches("", "")).toBe(false) // nothing configured: refuse everything
  })

  it("link codes are hashed the same way whatever the case or spacing", () => {
    expect(hashCode(" ab12cd ")).toBe(hashCode("AB12CD"))
    expect(hashCode("AB12CD")).not.toContain("AB12CD")
  })

  it("uses the chat's language only when Ask supports it", () => {
    expect(chatLanguage("pt-BR")).toBe("pt")
    expect(chatLanguage("ar")).toBe("ar")
    expect(chatLanguage("de")).toBe("en")
    expect(chatLanguage(undefined)).toBe("en")
  })

  it("puts the review label first and lists the sources", () => {
    const text = formatReply({
      kind: "approved",
      text: "Screening is not a diagnosis [1].",
      citations: [
        { n: 1, source_key: "k", title: "Screening basics", publisher: "CDC", url: "https://example.org/s", heading: null, review: "editorial" },
      ],
    })
    expect(text.startsWith(EDITORIAL_LABEL)).toBe(true)
    expect(text).toContain("[1] Screening basics (CDC) https://example.org/s")
    expect(formatReply({ kind: "no_answer", text: "No approved answer.", citations: [] })).toBe("No approved answer.")
  })

  it("stays inside Telegram's message limit and says it's an AI", () => {
    expect(clip("x".repeat(5000)).length).toBeLessThanOrEqual(3500)
    expect(HELP).toContain("an AI, not a person")
  })
})
