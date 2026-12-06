import { todaySeason } from "@/lib/season-server"
import { FestiveFall } from "./festive-fall"

/** The greeting card for a celebration day; nothing on an ordinary day. On the home page and the dashboard. */
export async function SeasonGreeting({ className = "" }: { className?: string }) {
  const s = await todaySeason()
  if (!s) return null
  return (
    <>
      <FestiveFall pieces={s.emoji} />
      <section
        aria-label="Today's celebration"
        className={`flex items-center gap-4 rounded-lg border-l-4 px-5 py-4 ${className}`}
        // Fixed colours, so the card reads the same in light and dark: dark text on a pale tint.
        style={{ background: s.tint, borderColor: s.edge, color: "#2B2420" }}
      >
        <span aria-hidden="true" className="text-3xl leading-none">{s.emoji[0]}</span>
        <div>
          <p className="font-display text-xl font-semibold">{s.greeting}</p>
          <p className="text-sm">{s.line}</p>
        </div>
      </section>
    </>
  )
}
