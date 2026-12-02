// Fixed text for Ask and the companion's approved-answer replies, in the five Ask languages (spec 3.5).
// The model writes the answer itself in the person's language; this file is the text around it: labels,
// the diagnosis pointer, the crisis reply, and the form.
//
// French, Portuguese, Swahili and Arabic below are drafts (machine translation, 2026-12-02). A language's
// fixed text is shown only once a native speaker has checked it here and it's added to ASK_UI_REVIEWED.
// Until then people who pick that language get the answer in it and this text in English.
// Screening questions are separate and are never machine-translated (lib/assessment/screening-i18n.ts).
import {
  CONSENT_TEXT,
  DIAGNOSIS_POINTER,
  EDITORIAL_LABEL,
  GENERAL_LABEL,
  REFUSED_REPLY,
  isLang,
  labelFor,
  noAnswerText,
  type Lang,
  type Reply,
} from "@/lib/ask/core"
import { CRISIS_REPLY } from "@/lib/companion/safety"

/** Languages whose fixed text (this file) a native speaker has reviewed. English is always on. */
export const ASK_UI_REVIEWED: Lang[] = []

export const isRtl = (language: unknown) => language === "ar"

export interface AskText {
  generalLabel: string
  editorialLabel: string
  diagnosisPointer: string
  crisisReply: string
  refused: string
  noAnswer: string
  noAnswerHandoff: string
  /** Followed by the ANDA directory link. */
  directory: string
  consent: string
  aiNotice: string
  yourQuestion: string
  answerIn: string
  ask: string
  asking: string
  sources: string
  sendToClinician: string
  sent: string
}

const en: AskText = {
  generalLabel: GENERAL_LABEL,
  editorialLabel: EDITORIAL_LABEL,
  diagnosisPointer: DIAGNOSIS_POINTER,
  crisisReply: CRISIS_REPLY,
  refused: REFUSED_REPLY,
  noAnswer: noAnswerText(false, null),
  noAnswerHandoff: noAnswerText(true, null),
  directory: "You can also find support organisations near you in the ANDA directory:",
  consent: CONSENT_TEXT,
  aiNotice: "You're talking to an AI, not a person. It doesn't give a diagnosis.",
  yourQuestion: "Your question",
  answerIn: "Answer in",
  ask: "Ask",
  asking: "Finding an answer…",
  sources: "Sources",
  sendToClinician: "Send to a clinician",
  sent: "Sent. The answer will appear below when a clinician replies.",
}

const fr: AskText = {
  generalLabel:
    "Information générale — elle ne vient pas des sources approuvées par NeuRafiki. Veuillez vérifier auprès d'un professionnel.",
  editorialLabel:
    "Préparé par NeuRafiki à partir des recommandations d'agences de santé publique (OMS, CDC, NIH) et de recherches publiées. Pas encore relu par un clinicien.",
  diagnosisPointer:
    "Ceci n'est pas un diagnostic. Seul un professionnel qualifié peut poser un diagnostic, après une évaluation complète. Consultez-en un si vous avez des inquiétudes.",
  crisisReply:
    "Il semble que les choses soient très difficiles en ce moment, et vous méritez le soutien d'une personne. " +
    "Si vous ou quelqu'un d'autre êtes en danger immédiat, contactez tout de suite les services d'urgence de votre région. " +
    "Vous trouverez des lignes d'écoute gratuites et confidentielles dans votre pays sur https://findahelpline.com. " +
    "Si vous le pouvez, parlez à une personne de confiance de ce que vous ressentez.",
  refused: "Je ne peux pas vous aider sur ce point ici. Je peux expliquer le dépistage, les questions ou vos résultats.",
  noAnswer:
    "Je n'ai pas encore de réponse approuvée à cette question. Un professionnel qualifié est la bonne personne à qui la poser, " +
    "par exemple un pédiatre, un psychologue ou psychiatre pour enfants, ou un orthophoniste. " +
    "Un centre de santé ou un hôpital universitaire près de chez vous peut vous orienter.",
  noAnswerHandoff:
    "Je n'ai pas encore de réponse approuvée à cette question. Vous pouvez l'envoyer à un clinicien de NeuRafiki, qui vous répondra sur votre page Ask.",
  directory: "Vous pouvez aussi trouver des organisations de soutien près de chez vous dans l'annuaire ANDA :",
  consent:
    "Enregistrer cette question pour qu'un clinicien de NeuRafiki puisse y répondre. N'indiquez pas de noms ni d'autres détails permettant d'identifier quelqu'un. Elle est supprimée après 3 mois, ou plus tôt si vous la supprimez.",
  aiNotice: "Vous parlez à une IA, pas à une personne. Elle ne pose pas de diagnostic.",
  yourQuestion: "Votre question",
  answerIn: "Langue de la réponse",
  ask: "Demander",
  asking: "Recherche d'une réponse…",
  sources: "Sources",
  sendToClinician: "Envoyer à un clinicien",
  sent: "Envoyé. La réponse apparaîtra ci-dessous quand un clinicien aura répondu.",
}

const pt: AskText = {
  generalLabel: "Informação geral — não vem das fontes aprovadas pela NeuRafiki. Confirme com um profissional.",
  editorialLabel:
    "Preparado pela NeuRafiki a partir de orientações de agências de saúde pública (OMS, CDC, NIH) e de investigação publicada. Ainda não revisto por um clínico.",
  diagnosisPointer:
    "Isto não é um diagnóstico. Só um profissional qualificado pode fazer um diagnóstico, depois de uma avaliação completa. Procure um se tiver preocupações.",
  crisisReply:
    "Parece que as coisas estão muito difíceis neste momento, e você merece o apoio de uma pessoa. " +
    "Se você ou outra pessoa estiver em perigo imediato, contacte já os serviços de emergência da sua zona. " +
    "Pode encontrar linhas de apoio gratuitas e confidenciais no seu país em https://findahelpline.com. " +
    "Se puder, fale com alguém de confiança sobre o que está a sentir.",
  refused: "Não posso ajudar com isso aqui. Posso explicar o rastreio, as perguntas ou os seus resultados.",
  noAnswer:
    "Ainda não tenho uma resposta aprovada para essa pergunta. Um profissional qualificado é a pessoa certa a quem perguntar, " +
    "como um pediatra, um psicólogo ou psiquiatra infantil, ou um terapeuta da fala. " +
    "Um centro de saúde ou hospital universitário perto de si pode encaminhá-lo.",
  noAnswerHandoff:
    "Ainda não tenho uma resposta aprovada para essa pergunta. Pode enviá-la a um clínico da NeuRafiki, que responderá na sua página Ask.",
  directory: "Também pode encontrar organizações de apoio perto de si no diretório da ANDA:",
  consent:
    "Guardar esta pergunta para que um clínico da NeuRafiki possa responder. Não inclua nomes nem outros detalhes que identifiquem alguém. É apagada após 3 meses, ou antes se a apagar.",
  aiNotice: "Está a falar com uma IA, não com uma pessoa. Ela não faz diagnósticos.",
  yourQuestion: "A sua pergunta",
  answerIn: "Língua da resposta",
  ask: "Perguntar",
  asking: "A procurar uma resposta…",
  sources: "Fontes",
  sendToClinician: "Enviar a um clínico",
  sent: "Enviado. A resposta aparecerá abaixo quando um clínico responder.",
}

const sw: AskText = {
  generalLabel: "Taarifa ya jumla — haitoki kwenye vyanzo vilivyoidhinishwa na NeuRafiki. Tafadhali thibitisha na mtaalamu.",
  editorialLabel:
    "Imeandaliwa na NeuRafiki kutokana na miongozo ya mashirika ya afya ya umma (WHO, CDC, NIH) na utafiti uliochapishwa. Bado haijapitiwa na daktari.",
  diagnosisPointer:
    "Huu si utambuzi wa ugonjwa. Ni mtaalamu aliyehitimu pekee anayeweza kutoa utambuzi, baada ya tathmini kamili. Tafadhali mwone mtaalamu ikiwa una wasiwasi.",
  crisisReply:
    "Inaonekana mambo ni magumu sana kwa sasa, na unastahili msaada kutoka kwa mtu. " +
    "Ikiwa wewe au mtu mwingine yuko hatarini sasa hivi, tafadhali wasiliana na huduma za dharura za eneo lako mara moja. " +
    "Unaweza kupata namba za msaada za bure na za siri katika nchi yako kwenye https://findahelpline.com. " +
    "Ukiweza, zungumza na mtu unayemwamini kuhusu unavyojisikia.",
  refused: "Siwezi kusaidia na hilo hapa. Ninaweza kueleza uchunguzi, maswali, au matokeo yako.",
  noAnswer:
    "Bado sina jibu lililoidhinishwa kwa swali hilo. Mtaalamu aliyehitimu ndiye mtu sahihi wa kumuuliza, " +
    "kama daktari wa watoto, mwanasaikolojia au daktari wa akili wa watoto, au mtaalamu wa matamshi na lugha. " +
    "Kliniki au hospitali ya rufaa iliyo karibu nawe inaweza kukuelekeza.",
  noAnswerHandoff:
    "Bado sina jibu lililoidhinishwa kwa swali hilo. Unaweza kutuma swali lako kwa daktari wa NeuRafiki, ambaye atajibu kwenye ukurasa wako wa Ask.",
  directory: "Unaweza pia kupata mashirika ya msaada yaliyo karibu nawe kwenye orodha ya ANDA:",
  consent:
    "Hifadhi swali hili ili daktari wa NeuRafiki aweze kulijibu. Usiweke majina au maelezo mengine yanayoweza kumtambulisha mtu. Linafutwa baada ya miezi 3, au mapema ukilifuta.",
  aiNotice: "Unazungumza na AI, si mtu. Haitoi utambuzi wa ugonjwa.",
  yourQuestion: "Swali lako",
  answerIn: "Lugha ya jibu",
  ask: "Uliza",
  asking: "Inatafuta jibu…",
  sources: "Vyanzo",
  sendToClinician: "Tuma kwa daktari",
  sent: "Limetumwa. Jibu litaonekana hapa chini daktari atakapojibu.",
}

const ar: AskText = {
  generalLabel: "معلومات عامة — ليست من مصادر NeuRafiki المعتمدة. يُرجى التحقق منها مع مختص.",
  editorialLabel:
    "أعدّته NeuRafiki استنادًا إلى إرشادات هيئات الصحة العامة (منظمة الصحة العالمية، CDC، NIH) وأبحاث منشورة. لم يراجعه طبيب مختص بعد.",
  diagnosisPointer: "هذا ليس تشخيصًا. لا يمكن إلا لمختص مؤهل أن يشخّص الحالة بعد تقييم كامل. يُرجى مراجعة مختص إذا كانت لديك مخاوف.",
  crisisReply:
    "يبدو أن الأمور صعبة جدًا الآن، وأنت تستحق الدعم من شخص. " +
    "إذا كنت أنت أو أي شخص آخر في خطر مباشر، يُرجى الاتصال بخدمات الطوارئ المحلية الآن. " +
    "يمكنك العثور على خطوط مساعدة مجانية وسرية في بلدك على https://findahelpline.com. " +
    "إن استطعت، تحدّث إلى شخص تثق به وأخبره بما تشعر به.",
  refused: "لا أستطيع المساعدة في ذلك هنا. يمكنني شرح الفحص أو الأسئلة أو نتائجك.",
  noAnswer:
    "ليس لديّ إجابة معتمدة عن هذا السؤال بعد. المختص المؤهل هو الشخص المناسب لسؤاله، " +
    "مثل طبيب الأطفال، أو أخصائي نفسي أو طبيب نفسي للأطفال، أو أخصائي النطق واللغة. " +
    "يمكن لعيادة محلية أو مستشفى جامعي أن يحيلك.",
  noAnswerHandoff: "ليس لديّ إجابة معتمدة عن هذا السؤال بعد. يمكنك إرسال سؤالك إلى طبيب مختص في NeuRafiki، وسيرد في صفحة Ask الخاصة بك.",
  directory: "يمكنك أيضًا العثور على منظمات دعم قريبة منك في دليل ANDA:",
  consent:
    "احفظ هذا السؤال ليتمكن طبيب مختص في NeuRafiki من الإجابة عنه. لا تذكر أسماء أو تفاصيل أخرى تحدد هوية أي شخص. يُحذف بعد 3 أشهر، أو قبل ذلك إذا حذفته.",
  aiNotice: "أنت تتحدث إلى ذكاء اصطناعي، لا إلى شخص. وهو لا يقدّم تشخيصًا.",
  yourQuestion: "سؤالك",
  answerIn: "لغة الإجابة",
  ask: "اسأل",
  asking: "جارٍ البحث عن إجابة…",
  sources: "المصادر",
  sendToClinician: "أرسل إلى طبيب مختص",
  sent: "تم الإرسال. ستظهر الإجابة أدناه عندما يرد الطبيب.",
}

/** Every language's text, drafts included, for reviewers and tests. Use askText() to show text to people. */
export const ASK_TEXT: Record<Lang, AskText> = { en, fr, pt, sw, ar }

/** The fixed text to show: the language's own once reviewed, English otherwise. */
export function askText(language: unknown): AskText {
  return isLang(language) && ASK_UI_REVIEWED.includes(language) ? ASK_TEXT[language] : en
}

/** The language of the fixed text actually shown, for `lang` and `dir` on the element that holds it. */
export const askTextLanguage = (language: unknown): Lang => (isLang(language) && ASK_UI_REVIEWED.includes(language) ? language : "en")

/** The label above a reply (general information, or not yet reviewed by a clinician), or null. */
export function labelText(r: Pick<Reply, "kind" | "citations">, language: unknown): string | null {
  const label = labelFor(r)
  if (!label) return null
  const t = askText(language)
  return label === GENERAL_LABEL ? t.generalLabel : t.editorialLabel
}

/** What to say when there's no approved answer, in the person's language once it's reviewed. */
export function noAnswerIn(language: unknown, handoff: boolean, directoryUrl: string | null): string {
  const t = askText(language)
  if (handoff) return t.noAnswerHandoff
  return t.noAnswer + (directoryUrl ? ` ${t.directory} ${directoryUrl}` : "")
}
