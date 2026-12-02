"use server"

import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { isEnabled } from "@/lib/features"
import { telegramConfigured } from "@/lib/telegram/api"
import { CODE_MINUTES, hashCode } from "@/lib/telegram/bot"

export interface TelegramLinkState {
  code?: string
  url?: string
  error?: string
}

async function signedInUserId(): Promise<string | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

/** A one-time code for the signed-in person. Only its hash is stored, and it replaces any earlier code. */
export async function createTelegramCode(): Promise<TelegramLinkState> {
  const userId = await signedInUserId()
  if (!userId) return { error: "Please sign in again." }
  if (!telegramConfigured() || !(await isEnabled("ai.ask", { userId }))) return { error: "Telegram isn't switched on yet." }
  const db = createServiceRoleClient()
  await db.from("telegram_link_codes").delete().eq("user_id", userId)
  await db.from("telegram_link_codes").delete().lt("expires_at", new Date().toISOString())
  const code = randomBytes(6).toString("hex").toUpperCase()
  const { error } = await db
    .from("telegram_link_codes")
    .insert({ code_hash: hashCode(code), user_id: userId, expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString() })
  if (error) return { error: "Couldn't create a code. Please try again." }
  return { code, url: `https://t.me/${process.env.TELEGRAM_BOT_USERNAME}?start=${code}` }
}

/** Unlinks every chat from the signed-in person's account. */
export async function unlinkTelegram(): Promise<void> {
  const userId = await signedInUserId()
  if (!userId) return
  const db = createServiceRoleClient()
  await db.from("telegram_links").delete().eq("user_id", userId)
  await db.from("telegram_link_codes").delete().eq("user_id", userId)
  revalidatePath("/account")
}
