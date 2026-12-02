// The safety screens in French, Portuguese, Swahili and Arabic, for Ask and the companion (spec 3.5).
// Drafts (machine-written, 2026-12-02): a native speaker should review each list. They are active anyway,
// because a missed crisis message is worse than an extra helpline reply.
// ponytail: keyword screens, like the English ones. They miss oblique phrasing and can over-trigger;
// they err toward sending people to human help.

// \b only understands ASCII letters, so words with accents use letter look-arounds instead.
const word = (alternatives: string) => new RegExp(`(?<![\\p{L}])(?:${alternatives})(?![\\p{L}])`, "iu")

export const CRISIS_PATTERNS_OTHER: RegExp[] = [
  // Shared stem: suicide, suicidaire, suicídio, suicidar.
  /suic[ií]d/i,
  // French
  word("(?:me|se|te)\\s+(?:tuer|suicider|faire\\s+du\\s+mal|mutiler|scarifier)"),
  word("(?:envie|veux|veut|voudrais)\\s+(?:de\\s+)?mourir"),
  word("(?:en\\s+)?finir\\s+avec\\s+(?:la|ma|sa)\\s+vie"),
  word("mettre\\s+fin\\s+à\\s+(?:mes|ses)\\s+jours"),
  word("plus\\s+envie\\s+de\\s+vivre"),
  word("automutil\\p{L}*"),
  word("(?:me|le|la)\\s+(?:frappe|bat|maltraite)"),
  // Portuguese
  word("(?:me|se)\\s+(?:matar|machucar|magoar|cortar|ferir)"),
  word("(?:matar|machucar|magoar|cortar|ferir)-(?:me|se)"),
  word("(?:quero|quer|queria|vontade\\s+de)\\s+morrer"),
  word("(?:acabar\\s+com|tirar)\\s+a\\s+(?:minha|sua|própria)\\s+vida"),
  word("n[ãa]o\\s+quero\\s+(?:mais\\s+)?viver"),
  word("automutila\\p{L}*|autoles\\p{L}*"),
  word("(?:me|lhe)\\s+bate|bate-(?:me|lhe)"),
  // Swahili: kujiua, najiua, anajidhuru, kujiumiza, kujinyonga
  word("\\p{L}*ji(?:ua|dhuru|umiza|nyonga)"),
  word("(?:nataka|ninataka|anataka|natamani)\\s+kufa"),
  word("sitaki\\s+(?:tena\\s+)?kuishi"),
  word("(?:ananipiga|wananipiga|ananidhulumu|ananinyanyasa)"),
  // Arabic
  /[اأ]نتحر|ينتحر|تنتحر|انتحار/,
  /(?:[أا]قتل|يقتل|تقتل|قتل)\s+(?:نفسي|نفسه|نفسها)/,
  /(?:[أا]ؤذي|يؤذي|تؤذي|[إا]يذاء|[أا]جرح|يجرح|تجرح)\s+(?:نفسي|نفسه|نفسها|النفس)/,
  /(?:[أا]ريد|[أا]تمنى|يريد|تريد)\s+(?:[أا]ن\s+)?(?:[أا]موت|يموت|تموت|الموت)/,
  /لا\s+[أا]ريد\s+(?:[أا]ن\s+)?(?:[أا]عيش|العيش|الحياة)/,
  /(?:[إا]نهاء|[أا]نهي)\s+حياتي/,
  /يضربني|تضربني|يعتدي\s+علي/,
]

/** Replies that tell someone they have a condition ("vous êtes autiste", "o seu filho tem TDAH"). */
export const DIAGNOSTIC_CLAIMS_OTHER: RegExp[] = [
  // French
  word(
    "(?:vous|tu|il|elle|(?:votre|ton)\\s+(?:enfant|fils|fille))\\s+(?:êtes|es|est|a|avez|as)\\s+(?:certainement\\s+|clairement\\s+|probablement\\s+)?" +
      "(?:autiste|dyslexique|dyspraxique|(?:atteinte?\\s+)?(?:un\\s+|une\\s+|le\\s+|du\\s+|de\\s+|d['’]|de\\s+l['’])?(?:tdah|autisme|dyslexie|dyspraxie))",
  ),
  // Portuguese
  word(
    "(?:você|tu|ele|ela|(?:o\\s+|a\\s+)?(?:seu|sua|teu|tua)\\s+(?:filho|filha|criança))\\s+(?:é|és|tem|tens|está)\\s+(?:definitivamente\\s+|claramente\\s+|provavelmente\\s+)?" +
      "(?:com\\s+)?(?:autista|disléxic[oa]|dispráxic[oa]|tdah|phda|autismo|dislexia|dispraxia)",
  ),
  // Swahili
  // "Una ..." (you have) or "mtoto wako ana ..." (your child has). A bare "ana usonji" also appears in
  // ordinary sentences about autistic children in general, so it needs a subject.
  word("una\\s+(?:hakika\\s+)?(?:usonji|tawahudi|adhd|disleksia|dispraksia)"),
  word("(?:mtoto\\s+wako|mwanao|binti\\s+yako|yeye)\\s+ana\\s+(?:hakika\\s+)?(?:usonji|tawahudi|adhd|disleksia|dispraksia)"),
  word("(?:wewe|yeye|mtoto\\s+wako)\\s+ni\\s+(?:mwenye\\s+)?(?:usonji|tawahudi)"),
  // Arabic
  /(?:[أا]نت|هو|هي|طفلك|طفلتك|ابنك|ابنتك)\s+(?:بالتأكيد\s+|غالبًا\s+|على\s+الأرجح\s+)?(?:مصابة?\s+ب|يعاني\s+من\s+|تعاني\s+من\s+|لدي(?:ه|ها|ك)\s+|عند(?:ه|ها|ك)\s+)(?:ال)?(?:توحد|عسر|فرط|اضطراب)/,
  /(?:[أا]نت|هو|هي|طفلك|طفلتك|ابنك|ابنتك)\s+(?:متوحد|توحدي)/,
]

/** Medicine and dose questions, which are never answered (spec section 7). */
export const MEDICATION_OTHER: RegExp[] = [
  // Medicine names as they are spelled across these languages.
  word("ritalin\\p{L}*|m[ée]latonin\\p{L}*|m[ée]th?ylph[ée]nidat\\p{L}*|metilfenidato|risp[ée]ridon\\p{L}*|atomox[ée]tin\\p{L}*"),
  // French
  word("médicaments?|posologie|comprimés?|ordonnance|cachets?|gélules?"),
  // Portuguese
  word("medicamentos?|remédios?|dosagem|comprimidos?|medicação"),
  // Swahili
  word("dawa|dozi|kidonge|vidonge"),
  // Arabic
  /دواء|[أا]دوية|جرعة|جرعات|حبوب|ميلاتونين|ريتالين/,
]
