// Full or partial refunds of a successful payment through Flutterwave (NeuRafiki's only provider).
// Recorded on the transaction (scripts/030) and in the audit log. Server-only.
// A full refund ends the plan that payment bought, at once (owner decision, 5 December 2026);
// a part refund leaves it running. The terms say so.
import { createServiceRoleClient } from "@/lib/supabase/service"
import type { Staff } from "@/lib/staff"
import { logAdminAction } from "@/lib/staff/audit"
import { flutterwaveBaseUrl } from "@/lib/payments/flutterwave"
import { sendEmail } from "@/lib/email/mailer"
import type { ActionResult } from "@/lib/staff/user-actions"

interface Tx {
  id: string
  amount: number | null
  currency: string | null
  status: string | null
  flutterwave_transaction_id: string | null
  transaction_id: string | null
  refunded_at: string | null
  subscription_id: string | null
}

/** Amount in currency units; null means refund the whole payment. Rejects anything above the payment. */
export function refundAmount(tx: Pick<Tx, "amount">, requested: string): number | null | "invalid" {
  const trimmed = requested.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n) || n <= 0 || tx.amount == null || n > Number(tx.amount)) return "invalid"
  return Math.round(n * 100) / 100
}

async function callProvider(tx: Tx, amount: number | null): Promise<{ ok: true; reference: string } | { ok: false; message: string }> {
  const key = process.env.FLUTTERWAVE_SECRET_KEY
  if (!key || !tx.flutterwave_transaction_id) return { ok: false, message: "No Flutterwave key or transaction ID for this payment." }
  const res = await fetch(`${flutterwaveBaseUrl()}/transactions/${encodeURIComponent(tx.flutterwave_transaction_id)}/refund`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(amount != null ? { amount } : {}),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || body.status !== "success") return { ok: false, message: body.message ?? `Flutterwave refused the refund (${res.status}).` }
  return { ok: true, reference: String(body.data?.id ?? "flutterwave") }
}

/** What the person is told when a full refund ends their plan. Nothing about health or screenings. */
export function planEndedEmail(amount: number, currency: string, siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "") {
  return {
    subject: "Your NeuRafiki payment was refunded and Premium has ended",
    text: `We have refunded your payment of ${amount} ${currency} in full. How long the money takes to reach you depends on your bank or card.

The Premium plan that payment bought has ended, so your account is now on the free plan. Nothing in your account has been deleted.

If you did not expect this, tell us at ${siteUrl}/contact.`,
  }
}

export async function refundPayment(staff: Staff, txId: string, requested: string, confirm: string): Promise<ActionResult> {
  if (confirm !== "REFUND") return { ok: false, message: "Type REFUND to confirm." }
  const db = createServiceRoleClient()
  const { data: tx } = await db
    .from("payment_transactions")
    .select("id, amount, currency, status, flutterwave_transaction_id, transaction_id, refunded_at, subscription_id")
    .eq("id", txId)
    .maybeSingle<Tx>()
  if (!tx) return { ok: false, message: "Payment not found." }
  if (tx.status !== "successful") return { ok: false, message: "Only successful payments can be refunded." }
  if (tx.refunded_at) return { ok: false, message: "This payment has already been refunded." }
  const amount = refundAmount(tx, requested)
  if (amount === "invalid") return { ok: false, message: `Enter an amount up to ${tx.amount} ${tx.currency ?? ""}, or leave it empty for a full refund.` }

  const result = await callProvider(tx, amount)
  if (!result.ok) return result
  const refunded = amount ?? Number(tx.amount)
  const { error } = await db
    .from("payment_transactions")
    .update({ refunded_at: new Date().toISOString(), refund_amount: refunded, refund_reference: result.reference, refunded_by: staff.email })
    .eq("id", tx.id)
  if (error) console.error("Refund sent but not recorded:", tx.id, error)
  const full = refunded >= Number(tx.amount)
  let planEnded = false
  let emailed = false
  if (full && tx.subscription_id) {
    const { data: ended, error: endError } = await db
      .from("subscriptions")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", tx.subscription_id)
      .eq("status", "active")
      .select("id, user_id")
    if (endError) console.error("Refund sent but the plan was not ended:", tx.subscription_id, endError)
    planEnded = !!ended?.length
    // Losing a plan without being told would be a surprise: email the person. A failed email doesn't undo the refund.
    if (planEnded) {
      const { data: owner } = await db.from("profiles").select("email").eq("id", ended![0].user_id).maybeSingle<{ email: string | null }>()
      if (owner?.email) {
        emailed = await sendEmail({ to: owner.email, ...planEndedEmail(refunded, tx.currency ?? "") })
          .then((r) => r.sent)
          .catch(() => false)
      }
    }
  }
  await logAdminAction(staff, "billing.refund", {
    type: "payment_transaction",
    id: tx.id,
    before: { status: tx.status, amount: tx.amount, currency: tx.currency },
    after: { refund_amount: refunded, partial: !full, plan_ended: planEnded, person_emailed: emailed, provider: "flutterwave", reference: result.reference },
  })
  return {
    ok: true,
    message: `Refund of ${refunded} ${tx.currency ?? ""} requested from Flutterwave.${planEnded ? ` Premium has ended for this account. ${emailed ? "They have been emailed." : "The email telling them could not be sent: please tell them."}` : full ? "" : " Part refund: the plan keeps running."}`,
  }
}
