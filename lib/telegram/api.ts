// Sending to Telegram (Bot API over HTTPS), server only. With TELEGRAM_BOT_TOKEN unset the channel is off:
// nothing is sent and the Account page card is hidden.
import { createServiceRoleClient } from "@/lib/supabase/service"
import { clip } from "@/lib/telegram/bot"

export const telegramConfigured = () =>
  !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_BOT_USERNAME && !!process.env.TELEGRAM_WEBHOOK_SECRET

export async function telegramApi(method: string, body: unknown): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return false
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    if (!res.ok) console.error(`telegram: ${method} failed with status ${res.status}`)
    return res.ok
  } catch {
    // The error isn't logged: its message can contain the request URL, which carries the bot token.
    console.error(`telegram: ${method} failed`)
    return false
  }
}

export const sendTelegram = (chatId: string, text: string) =>
  telegramApi("sendMessage", { chat_id: chatId, text: clip(text), link_preview_options: { is_disabled: true } })

/** A short notice to every chat this person linked. Never carries health details, and never fails the caller. */
export async function notifyTelegram(userId: string, text: string): Promise<void> {
  if (!telegramConfigured()) return
  try {
    const { data } = await createServiceRoleClient().from("telegram_links").select("chat_id").eq("user_id", userId)
    await Promise.all((data ?? []).map((c) => sendTelegram(c.chat_id as string, text)))
  } catch {
    console.error("telegram: notice failed")
  }
}
