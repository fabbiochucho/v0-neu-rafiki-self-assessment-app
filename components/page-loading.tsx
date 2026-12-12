// Shown at once while a signed-in page is fetched, so a tap never looks like nothing happened.
// The blocks only suggest a title and content; they keep the page's height so the footer stays put.
export function PageLoading() {
  return (
    <div role="status" className="min-h-screen bg-background">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="container mx-auto px-4 py-8 space-y-6 motion-safe:animate-pulse">
        <div className="h-8 w-40 rounded-md bg-muted" />
        <div className="h-10 w-2/3 max-w-md rounded-md bg-muted" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
          <div className="h-24 rounded-xl bg-muted" />
          <div className="h-24 rounded-xl bg-muted" />
          <div className="h-24 rounded-xl bg-muted" />
          <div className="h-24 rounded-xl bg-muted" />
        </div>
        <div className="h-64 rounded-xl bg-muted" />
      </div>
    </div>
  )
}
