import { createServiceRoleClient } from "@/lib/supabase/service"
import { isEnabled } from "@/lib/features"
import { AI_DAILY_LIMIT, AI_MIN_INTERVAL_SECONDS, getPlan } from "@/lib/entitlements"
import { respond } from "@/lib/ask/respond"
import { askSettings } from "@/lib/ask/settings"
import { siteUrl } from "@/lib/newsletter"
import { sendTelegram } from "@/lib/telegram/api"
import { HELP, HOW_TO_LINK, chatLanguage, formatReply, hashCode, parseCommand, secretMatches } from "@/lib/telegram/bot"

export const dynamic = "force-dynamic"
export const maxDuration = 60

type Db = ReturnType<typeof createServiceRoleClient>

/**
 * POST: one Telegram update. Only Telegram can call this: the request must carry the secret we gave
 * Telegram when the webhook was set (X-Telegram-Bot-Api-Secret-Token).
 *
 * Questions and answers only. Like /ask, answers come from approved sources and never free-form, the same
 * daily limit applies, and nothing about the conversation is stored: only the chat-to-account link.
 */
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-telegram-bot-api-secret-token"))) return new Response("Forbidden", { status: 403 })
  try {
    const update = await request.json()
    const message = update?.message
    // Private chats only: an answer in a group would show one person's question to everyone in it.
    if (message?.chat?.type === "private" && typeof message.text === "string") {
      await onMessage(String(message.chat.id), message.text.slice(0, 1000), chatLanguage(message.from?.language_code))
    }
  } catch {
    console.error("telegram: update failed")
  }
  // Always 200: otherwise Telegram retries the same update.
  return new Response("ok")
}

async function onMessage(chatId: string, text: string, language: ReturnType<typeof chatLanguage>) {
  const db = createServiceRoleClient()
  const cmd = parseCommand(text)

  if (cmd.name === "link") return sendTelegram(chatId, await link(db, chatId, cmd.arg))

  const { data: linked } = await db.from("telegram_links").select("user_id").eq("chat_id", chatId).maybeSingle()
  const userId = linked?.user_id as string | undefined
  if (!userId) return sendTelegram(chatId, HOW_TO_LINK)

  if (cmd.name === "stop") {
    await db.from("telegram_links").delete().eq("chat_id", chatId)
    return sendTelegram(chatId, "Unlinked. NeuRafiki won't send anything more to this chat.")
  }
  if (cmd.name === "help" || cmd.name === "unknown") return sendTelegram(chatId, HELP)
  if (cmd.arg.length < 3) return sendTelegram(chatId, "Send your question as a message, for example: What is a screening?")

  const { data: status } = await db.from("account_admin_status").select("suspended_at").eq("user_id", userId).maybeSingle()
  if (status?.suspended_at) return sendTelegram(chatId, "This NeuRafiki account can't use Ask at the moment.")
  const plan = await getPlan(db, userId)
  if (!(await isEnabled("ai.ask", { userId, plan }))) return sendTelegram(chatId, "Ask isn't switched on yet.")

  const { data: verdict, error } = await db.rpc("consume_ai_companion_message", {
    p_user_id: userId,
    p_daily_limit: AI_DAILY_LIMIT[plan],
    p_min_interval_seconds: AI_MIN_INTERVAL_SECONDS,
  })
  if (error) return sendTelegram(chatId, "Ask is unavailable right now.")
  if (verdict === "daily_limit") return sendTelegram(chatId, "You've reached today's limit. It resets at midnight UTC.")
  if (verdict === "too_fast") return sendTelegram(chatId, "Please wait a moment before asking again.")

  const settings = await askSettings({ userId, plan })
  // freeform: null, as on /ask: the scaled channels give approved answers only (spec 3.2).
  const reply = await respond(cmd.arg, language, { freeform: null, ...settings })
  if (reply.kind === "unavailable") return sendTelegram(chatId, "Ask is busy right now. Please try again later.")
  // Questions are sent to a clinician only from the Ask page, where the consent line is shown first.
  const handoff = reply.canEscalate ? `\n\nTo send this question to a NeuRafiki clinician, open ${siteUrl()}/ask` : ""
  return sendTelegram(chatId, formatReply(reply) + handoff)
}

/** Uses up a one-time code and links the chat to the account that created it. Returns the reply. */
async function link(db: Db, chatId: string, code: string): Promise<string> {
  if (!code) return HOW_TO_LINK
  const { data: used } = await db
    .from("telegram_link_codes")
    .delete()
    .eq("code_hash", hashCode(code))
    .gt("expires_at", new Date().toISOString())
    .select("user_id")
    .maybeSingle()
  if (!used) return "That code has expired or was already used. Open Account on NeuRafiki for a new one."
  const { error } = await db
    .from("telegram_links")
    .upsert({ chat_id: chatId, user_id: used.user_id, linked_at: new Date().toISOString() }, { onConflict: "chat_id" })
  if (error) return "Couldn't link this chat. Please try again."
  return `Linked to your NeuRafiki account.\n\n${HELP}`
}
