"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { createTelegramCode, unlinkTelegram, type TelegramLinkState } from "@/app/account/telegram-actions"

/** Account page: link or unlink a Telegram chat. Works without JavaScript (server actions). */
export function TelegramLink({ linked, minutes }: { linked: number; minutes: number }) {
  const [state, create, creating] = useActionState<TelegramLinkState | null>(createTelegramCode, null)
  if (linked > 0) {
    return (
      <form action={unlinkTelegram} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>
          Linked to {linked} chat{linked > 1 ? "s" : ""}.
        </span>
        <Button type="submit" size="sm" variant="outline">
          Unlink Telegram
        </Button>
      </form>
    )
  }
  return (
    <div className="space-y-2 text-sm">
      {state?.code ? (
        <p role="status">
          Open{" "}
          <a href={state.url} className="underline" target="_blank" rel="noreferrer">
            the NeuRafiki bot in Telegram
          </a>{" "}
          and press Start, or send it <code className="font-mono">/link {state.code}</code>. The code works once, for{" "}
          {minutes} minutes. Reload this page afterwards to see the link.
        </p>
      ) : (
        <form action={create}>
          <Button type="submit" size="sm" variant="outline" disabled={creating}>
            Link Telegram
          </Button>
        </form>
      )}
      {state?.error && (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      )}
    </div>
  )
}
