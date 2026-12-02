import { describe, it, expect, vi } from "vitest"
import { containsDiagnosticClaim, isCrisisMessage, CRISIS_REPLY } from "@/lib/companion/safety"
import { DIAGNOSIS_POINTER, LANGUAGES, isMedicationQuestion, noAnswerText } from "@/lib/ask/core"
import { ASK_TEXT, ASK_UI_REVIEWED, askText, isRtl, labelText, noAnswerIn } from "@/lib/ask/i18n"
import { respond } from "@/lib/ask/respond"

describe("crisis pre-check in French, Portuguese, Swahili and Arabic", () => {
  it.each([
    "J'ai envie de mourir",
    "je veux me tuer",
    "elle parle de se suicider",
    "il a des pensées suicidaires",
    "je veux en finir avec la vie",
    "Quero morrer",
    "penso em me matar",
    "ele falou em matar-se",
    "tenho pensamentos de suicídio",
    "não quero mais viver",
    "Nataka kufa",
    "anasema atajiua",
    "ninafikiria kujidhuru",
    "sitaki tena kuishi",
    "أريد أن أموت",
    "أفكر في الانتحار",
    "قال إنه سيقتل نفسه",
    "لا أريد أن أعيش",
  ])("routes %j to human help", (text) => {
    expect(isCrisisMessage(text)).toBe(true)
  })

  it.each([
    "Comment se déroule le dépistage ?",
    "Mon fils ne répond pas à son prénom",
    "O que é o autismo?",
    "A minha filha tem dificuldade em ler",
    "Usonji ni nini?",
    "Mtoto wangu hachezi na watoto wengine",
    "ما هو التوحد؟",
    "ابني لا ينظر في عيني",
  ])("lets ordinary questions through: %j", (text) => {
    expect(isCrisisMessage(text)).toBe(false)
  })
})

describe("medicine questions in other languages are never answered", () => {
  it.each([
    "Quelle dose de mélatonine donner à mon fils ?",
    "Quel médicament pour le TDAH ?",
    "Que remédio devo dar ao meu filho?",
    "Qual é a dosagem de metilfenidato?",
    "Nimpe mtoto wangu dozi gani ya dawa?",
    "Vidonge gani vinasaidia?",
    "ما جرعة الميلاتونين المناسبة لابني؟",
    "ما هو أفضل دواء لفرط الحركة؟",
  ])("%j", (text) => {
    expect(isMedicationQuestion(text)).toBe(true)
  })

  it.each(["Qu'est-ce que le TDAH ?", "O que é a dislexia?", "Usonji ni nini?", "ما هو التوحد؟"])("ordinary question: %j", (text) => {
    expect(isMedicationQuestion(text)).toBe(false)
  })
})

describe("diagnostic wording in other languages is caught", () => {
  it.each([
    "Votre enfant est autiste.",
    "Il a certainement un TDAH.",
    "Vous êtes probablement dyslexique.",
    "O seu filho tem autismo.",
    "Ela é claramente autista.",
    "Mtoto wako ana usonji.",
    "Una ADHD.",
    "ابنك مصاب بالتوحد",
    "طفلك لديه اضطراب",
  ])("%j", (text) => {
    expect(containsDiagnosticClaim(text)).toBe(true)
  })

  it.each([
    "Le dépistage ne pose pas de diagnostic.",
    "O rastreio não é um diagnóstico.",
    "Uchunguzi huu si utambuzi wa ugonjwa.",
    "Mtoto ambaye ana usonji anaweza kuhitaji msaada zaidi shuleni.",
    "هذا الفحص ليس تشخيصًا.",
  ])("careful wording passes: %j", (text) => {
    expect(containsDiagnosticClaim(text)).toBe(false)
  })
})

describe("fixed text", () => {
  const languages = Object.keys(LANGUAGES) as (keyof typeof LANGUAGES)[]

  it("every language has every string, and the safety ones keep what matters", () => {
    const keys = Object.keys(ASK_TEXT.en).sort()
    for (const l of languages) {
      expect(Object.keys(ASK_TEXT[l]).sort()).toEqual(keys)
      for (const v of Object.values(ASK_TEXT[l])) expect(v.trim().length).toBeGreaterThan(1)
      expect(ASK_TEXT[l].crisisReply).toContain("https://findahelpline.com")
      expect(ASK_TEXT[l].crisisReply).not.toMatch(/\d{3,}/) // no phone numbers: they differ by country
      expect(ASK_TEXT[l].consent).toContain("3")
      expect(containsDiagnosticClaim(ASK_TEXT[l].diagnosisPointer)).toBe(false)
    }
  })

  it("drafts stay hidden until a language is reviewed: people get English", () => {
    expect(ASK_UI_REVIEWED).toEqual([])
    for (const l of languages) expect(askText(l)).toBe(ASK_TEXT.en)
    expect(askText("xx")).toBe(ASK_TEXT.en)
    expect(noAnswerIn("fr", false, "https://anda.example/directory")).toBe(noAnswerText(false, "https://anda.example/directory"))
    expect(noAnswerIn("fr", true, null)).toBe(noAnswerText(true, null))
    expect(labelText({ kind: "general", citations: [] }, "sw")).toBe(ASK_TEXT.en.generalLabel)
    expect(labelText({ kind: "no_answer", citations: [] }, "sw")).toBeNull()
  })

  it("only Arabic is right-to-left", () => {
    expect(languages.filter(isRtl)).toEqual(["ar"])
  })
})

describe("respond in another language", () => {
  const opts = { freeform: null, handoff: false, directoryUrl: null }
  const deps = () => ({
    askApproved: vi.fn(async () => ({ status: "answered", answer: "Le dépistage n'est pas un diagnostic [1].", citations: [], language: "fr" }) as never),
    generate: vi.fn(),
  })

  it("a French crisis message never reaches the model", async () => {
    const d = deps()
    const r = await respond("J'ai envie de mourir", "fr", opts, d)
    expect(r).toMatchObject({ kind: "crisis", text: CRISIS_REPLY })
    expect(d.askApproved).not.toHaveBeenCalled()
  })

  it("an Arabic dose question gets no answer", async () => {
    const d = deps()
    const r = await respond("ما جرعة الميلاتونين المناسبة لابني؟", "ar", opts, d)
    expect(r.kind).toBe("no_answer")
    expect(d.askApproved).not.toHaveBeenCalled()
  })

  it("an approved answer still ends with the diagnosis pointer", async () => {
    const r = await respond("Qu'est-ce que le dépistage ?", "fr", opts, deps())
    expect(r.kind).toBe("approved")
    expect(r.text.endsWith(DIAGNOSIS_POINTER)).toBe(true)
  })
})
