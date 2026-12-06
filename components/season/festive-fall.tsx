"use client"

import { useEffect, useState } from "react"

/**
 * A few emoji fall down the page once, the first time a celebration is seen in this browser tab.
 * Decoration only: hidden from screen readers, never blocks a click, lasts under four seconds, and
 * does not play at all when the device asks for reduced motion (.festive-fall in globals.css).
 */
export function FestiveFall({ pieces }: { pieces: string[] }) {
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    try {
      if (sessionStorage.getItem("festive-seen")) return
      sessionStorage.setItem("festive-seen", "1")
    } catch {
      return // storage is blocked: skip the decoration
    }
    // Starts only in the browser, after the storage check.
    setPlaying(true)
    const done = setTimeout(() => setPlaying(false), 4000)
    return () => clearTimeout(done)
  }, [])
  if (!playing) return null
  return (
    <div aria-hidden="true" className="festive-fall">
      {pieces.map((p, i) => (
        <span key={i} style={{ left: `${((i + 0.5) / pieces.length) * 100}%`, animationDelay: `${(i % 4) * 0.25}s`, fontSize: `${1.9 + (i % 3) * 0.4}rem` }}>
          {p}
        </span>
      ))}
    </div>
  )
}
