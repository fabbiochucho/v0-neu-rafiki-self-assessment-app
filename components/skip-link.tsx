"use client"

// First stop for keyboard and screen-reader users: jumps past the header to the page's main heading.
// ponytail: focuses the first <h1> instead of a per-page #main target, because pages don't share one
// main wrapper. Without JavaScript the button does nothing; give pages a common <main id> if that matters.
export function SkipLink() {
  return (
    <button
      type="button"
      onClick={() => {
        const heading = document.querySelector<HTMLElement>("h1")
        if (!heading) return
        heading.tabIndex = -1
        heading.focus()
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:outline focus:outline-2 focus:outline-primary"
    >
      Skip to main content
    </button>
  )
}
