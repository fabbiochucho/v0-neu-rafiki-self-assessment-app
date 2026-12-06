// The look and greeting for a celebration day: Christmas, New Year, Easter, Eid, and a country's
// own days (independence, national, workers', children's ...). Worked out from the date and the
// country's public-holiday list (lib/season-server.ts). Same rules as the IMOYE app, with two
// changes: Christmas and Easter follow the country's own dates (Ethiopia and Egypt keep them on
// other days), and a national day wears the country's flag colours.
//
// United Nations and African Union days that matter to the people who use NeuRafiki are marked too
// (WORLD_DAYS); a country's own day comes first when both fall on one date.
//
// A day of mourning or remembrance never gets a greeting.
// Not done: weather seasons (rains, harmattan).

export type Holiday = { date: string; name: string }
export type Season = {
  key: "christmas" | "newyear" | "easter" | "eid" | "national" | "world"
  greeting: string
  line: string
  /** shown beside the greeting and in the fly-over; decoration only */
  emoji: string[]
  /** thread colours for the woven strips, in the order of THREADS */
  threads: string[]
  /** the greeting card: a pale background and a strong edge; the text stays dark */
  tint: string
  edge: string
}

/** The CSS variables the woven strips are drawn with (app/globals.css). */
export const THREADS = ["--thread-teal", "--thread-gold", "--thread-terracotta", "--thread-indigo", "--thread-charcoal", "--thread-green"] as const

/** Countries on the profile form (components/profiles/profile-form.tsx), with the clock that decides "today". */
export const COUNTRIES: Record<string, { code: string; name: string; zone: string; flag: string[] }> = {
  nigeria: { code: "NG", name: "Nigeria", zone: "Africa/Lagos", flag: ["#008751", "#FFFFFF", "#008751"] },
  kenya: { code: "KE", name: "Kenya", zone: "Africa/Nairobi", flag: ["#000000", "#BB0000", "#006600"] },
  "south-africa": { code: "ZA", name: "South Africa", zone: "Africa/Johannesburg", flag: ["#E03C31", "#007749", "#FFB81C", "#001489"] },
  ghana: { code: "GH", name: "Ghana", zone: "Africa/Accra", flag: ["#CE1126", "#FCD116", "#006B3F"] },
  uganda: { code: "UG", name: "Uganda", zone: "Africa/Kampala", flag: ["#000000", "#FCDC04", "#D90000"] },
  tanzania: { code: "TZ", name: "Tanzania", zone: "Africa/Dar_es_Salaam", flag: ["#1EB53A", "#FCD116", "#000000", "#00A3DD"] },
  ethiopia: { code: "ET", name: "Ethiopia", zone: "Africa/Addis_Ababa", flag: ["#078930", "#FCDD09", "#DA121A"] },
  morocco: { code: "MA", name: "Morocco", zone: "Africa/Casablanca", flag: ["#C1272D", "#006233", "#C1272D"] },
  egypt: { code: "EG", name: "Egypt", zone: "Africa/Cairo", flag: ["#CE1126", "#FFFFFF", "#000000"] },
}

const LOOK = {
  christmas: { emoji: ["🎄", "🎁", "⭐", "🎄", "🎁", "✨", "🎄"], threads: ["#1F6B3A", "#D4A23C", "#A3271F", "#A3271F", "#14401F", "#1F6B3A"], tint: "#FBEDEA", edge: "#A3271F" },
  newyear: { emoji: ["🎆", "✨", "🎉", "🎇", "✨", "🎊", "🎆"], threads: ["#3B4A8C", "#E8B966", "#D4A23C", "#232838", "#2B2420", "#3B4A8C"], tint: "#ECEEF7", edge: "#3B4A8C" },
  easter: { emoji: ["🥚", "🐣", "🥚", "🌷", "🥚", "🐥", "🥚"], threads: ["#8E7CC3", "#E8B966", "#F3C6D3", "#6B579E", "#5E8A4A", "#5E8A4A"], tint: "#F2EEF9", edge: "#6B579E" },
  eid: { emoji: ["🌙", "⭐", "✨", "🌙", "⭐", "✨", "🌙"], threads: ["#1F6B3A", "#D4A23C", "#2F8674", "#1F6B3A", "#232838", "#2F8674"], tint: "#EAF4EE", edge: "#1F6B3A" },
  national: { emoji: ["🎉", "🎊", "🎉", "✨", "🎊", "🎉", "🎊"], threads: ["#1F6B3A", "#D4A23C", "#B85F41", "#1F6B3A", "#2B2420", "#B85F41"], tint: "#FFF8E6", edge: "#8A6414" },
  world: { emoji: ["🌍"], threads: ["#4B92DB", "#FFFFFF", "#2F6FB3", "#4B92DB", "#232838", "#5E8A4A"], tint: "#EAF3FB", edge: "#2F6FB3" },
} as const

/** Fixed-date United Nations and African Union days: month-day, the day's name, and one line. */
export const WORLD_DAYS: Record<string, [string, string]> = {
  "02-21": ["International Mother Language Day", "Every language a child hears at home is worth keeping."],
  "03-08": ["International Women's Day", "Thank you to the women who care, teach and lead."],
  "03-21": ["World Down Syndrome Day", "Celebrating people with Down syndrome and everyone who loves them."],
  "04-02": ["World Autism Awareness Day", "Celebrating autistic people, today and every day."],
  "04-07": ["World Health Day", "Good health starts with being understood."],
  "05-15": ["International Day of Families", "Thank you to every family finding its own way."],
  "05-25": ["Africa Day", "Celebrating the continent and its people."],
  "06-16": ["Day of the African Child", "Every child deserves to be seen and supported."],
  "08-12": ["International Youth Day", "Celebrating young people and their ideas."],
  "09-08": ["International Literacy Day", "Everyone learns to read in their own way and time."],
  "10-05": ["World Teachers' Day", "Thank you to the teachers who notice and support."],
  "10-10": ["World Mental Health Day", "Looking after your mind matters. Be kind to yourself today."],
  "10-24": ["United Nations Day", "A day for working together across countries."],
  "11-20": ["World Children's Day", "Every child deserves to be seen and supported."],
  "12-03": ["International Day of Persons with Disabilities", "Celebrating disabled people, and a world that includes everyone."],
  "12-10": ["Human Rights Day", "Dignity and rights belong to everyone."],
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
const shift = (day: string, n: number) => iso(new Date(Date.parse(day) + n * 86400000))

/** Easter Sunday (Western churches) for a year, as YYYY-MM-DD. */
export function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), dayOfMonth = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${String(month).padStart(2, "0")}-${String(dayOfMonth).padStart(2, "0")}`
}

const SOLEMN = /memorial|remembrance|mourning|genocide|martyr|good friday|downfall/i
const OWN_DAY = /independence|republic|national|freedom|democracy|unity|union|liberation|heroes|founders|madaraka|jamhuri|mashujaa|workers|labou?r|may day|women|children|youth|africa day|victory|new year|enkutatash/i

// Where Eid is a public holiday, of the countries above.
const EID = ["NG", "KE", "GH", "UG", "TZ", "ET", "MA", "EG"]
const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { timeZone: "UTC", month: "numeric", day: "numeric" })

/**
 * Which Eid a day (YYYY-MM-DD) is, by the Umm al-Qura calendar that Node carries:
 * 1 Shawwal is Eid al-Fitr, 10 Dhu al-Hijjah is Eid al-Adha. Used because the
 * holiday list has Eid for Egypt only (checked 6 December 2026).
 * ponytail: the calculated date. Where the day waits for a local moon sighting it can
 * be kept one day later; an announced-dates source is the upgrade if that matters.
 */
export function eidOn(day: string): string | null {
  const parts = hijri.formatToParts(new Date(day + "T12:00:00Z"))
  const md = `${parts.find((p) => p.type === "month")?.value}-${parts.find((p) => p.type === "day")?.value}`
  return md === "10-1" ? "Eid al-Fitr" : md === "12-10" ? "Eid al-Adha" : null
}

/**
 * The celebration for a day, or null on an ordinary day.
 * `holidays` is the country's public-holiday list for that year; empty when the country is not
 * known (a signed-out visitor), and then only the days kept almost everywhere show.
 * `country` is a key of COUNTRIES, or "".
 */
export function season(day: string, holidays: Holiday[], country = ""): Season | null {
  const year = Number(day.slice(0, 4)), md = day.slice(5)
  const mine = holidays.filter((h) => h.date.startsWith(String(year)))
  const known = mine.length > 0
  const place = COUNTRIES[country]
  const make = (key: Season["key"], greeting: string, line: string): Season => ({ key, greeting, line, ...LOOK[key], emoji: [...LOOK[key].emoji], threads: [...LOOK[key].threads] })

  if (md === "01-01") return make("newyear", "Happy New Year", `Welcome to ${year}. A fresh start for everyone.`)
  if (md === "12-31") return make("newyear", "Happy New Year's Eve", `The last day of ${year}. Thank you for everything you did this year.`)

  const todays = mine.filter((h) => h.date === day && !SOLEMN.test(h.name))

  // 25 December where the country keeps it then (or the country isn't known); another date where the list says so.
  if (!known || mine.some((h) => /christmas/i.test(h.name) && h.date.slice(5) === "12-25")) {
    if (md === "12-25") return make("christmas", "Merry Christmas", "Wishing you and your family a joyful day.")
    if (md === "12-26") return make("christmas", "Happy Boxing Day", "A day to rest and share.")
    if (md >= "12-18" && md <= "12-24") {
      const left = 25 - Number(md.slice(3))
      return make("christmas", "Christmas is coming", left === 1 ? "Tomorrow is Christmas Day." : `${left} days to Christmas Day.`)
    }
    if (md >= "12-27" && md <= "12-30") return make("christmas", "Season's greetings", "Enjoy the holidays.")
  } else if (todays.some((h) => /christmas/i.test(h.name))) {
    return make("christmas", "Merry Christmas", "Wishing you and your family a joyful day.")
  }

  // Easter Sunday is rarely a public holiday itself, so it is found from the days around it.
  const on = (re: RegExp) => mine.find((h) => re.test(h.name))?.date
  const sunday = !known
    ? easter(year)
    : (on(/easter sunday/i) ?? (on(/good friday/i) ? shift(on(/good friday/i)!, 2) : on(/easter monday/i) ? shift(on(/easter monday/i)!, -1) : null))
  if (sunday) {
    if (day === sunday) return make("easter", "Happy Easter", "Wishing you and your family a joyful day.")
    if (day === shift(sunday, 1)) return make("easter", "Happy Easter Monday", "Enjoy the holiday.")
  }

  // The list's own Eid where it has one; otherwise the calendar's, where Eid is a public holiday.
  const eid = todays.find((h) => /\beid\b|\bid[ -]?(al|el|ul)/i.test(h.name))?.name ?? (place && EID.includes(place.code) ? eidOn(day) : null)
  if (eid) return make("eid", "Eid Mubarak", `Today is ${eid}. Wishing you and your family a blessed day.`)
  const own = todays.find((h) => OWN_DAY.test(h.name))
  if (own) {
    const s = make("national", `Happy ${own.name}`, place ? `Celebrating with everyone in ${place.name}.` : "A day to celebrate together.")
    // The strips take the flag's colours, repeated to fill the six threads.
    if (place) s.threads = THREADS.map((_, i) => place.flag[i % place.flag.length])
    return s
  }
  // A world day, unless the country is in mourning today.
  const world = WORLD_DAYS[md]
  if (world && !mine.some((h) => h.date === day && SOLEMN.test(h.name))) return make("world", world[0], world[1])
  return null
}
