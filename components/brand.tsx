// The NeuRafiki mark and name, the same on every page: the orb and the serif wordmark.
// .brand-mark is what the celebration days dress (app/globals.css).
export function Brand() {
  return (
    <>
      <span aria-hidden="true" className="brand-mark companion-orb h-8 w-8 shrink-0 rounded-full" data-state="ready" />
      <span className="font-display text-2xl font-semibold text-foreground">NeuRafiki</span>
    </>
  )
}
