"use client";

export function DemoBanner() {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== "true") return null;

  return (
    <div className="w-full bg-warn-soft border-b border-warn/50 text-warn-ink text-sm py-3 px-4 text-center">
      <span className="font-semibold">⚠️ Demo Mode:</span> No real data, payments, or accounts are used. This is a preview for testing purposes only.
    </div>
  );
}
