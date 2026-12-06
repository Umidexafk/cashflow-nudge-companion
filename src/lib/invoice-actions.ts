import { supabase } from "@/integrations/supabase/client";
import { logAction } from "@/lib/queries";
import { QUEUED_MESSAGE_STATUSES, applyPayment, reopenStatus } from "@/lib/rules";

export interface PaidInvoiceInput {
  id: string;
  invoice_number: string;
  status: string;
  amount: number;
  original_amount: number | null;
  amount_received: number;
  promised_date: string | null;
}

export interface PaidResult {
  cancelledIds: Array<string>;
  previousStatus: string;
}

/**
 * Mark an invoice fully paid, cancel its queued reminders and drafts, and log it.
 * @param inv - the invoice
 * @param how - short note for the activity log, such as "by you" or "from a call"
 * @returns cancelled message ids, for Undo
 */
export async function markInvoicePaid(inv: PaidInvoiceInput, how: string): Promise<PaidResult> {
  const { data: user } = await supabase.auth.getUser();
  const { error } = await supabase.from("invoices").update({
    status: "paid",
    paid_at: new Date().toISOString(),
    paid_by: user.user?.id ?? null,
    paid_by_label: user.user?.email ?? "you",
    status_before_paid: inv.status,
    original_amount: inv.original_amount ?? inv.amount,
    amount_received: inv.amount_received + inv.amount,
  }).eq("id", inv.id);
  if (error !== null) {
    throw new Error("Couldn't mark the invoice paid.");
  }
  const { data: cancelled } = await supabase.from("messages").update({ status: "cancelled_paid" }).eq("invoice_id", inv.id).in("status", [...QUEUED_MESSAGE_STATUSES]).select("id, status");
  const cancelledIds = (cancelled ?? []).map((m) => m.id);
  await logAction("marked_paid", `Marked paid: ${inv.invoice_number} ${how}. ${cancelledIds.length} queued message${cancelledIds.length === 1 ? "" : "s"} cancelled.`, inv.id);
  return { cancelledIds, previousStatus: inv.status };
}

/**
 * Undo a mark-paid within the undo window: restore status and the cancelled drafts.
 * @param inv - the invoice as it was before marking paid
 * @param result - what markInvoicePaid returned
 */
export async function undoInvoicePaid(inv: PaidInvoiceInput, result: PaidResult): Promise<void> {
  await supabase.from("invoices").update({ status: result.previousStatus, paid_at: null, paid_by: null, paid_by_label: null, status_before_paid: null, amount_received: inv.amount_received }).eq("id", inv.id);
  if (result.cancelledIds.length > 0) {
    await supabase.from("messages").update({ status: "pending_approval" }).in("id", result.cancelledIds);
  }
  await logAction("undo_paid", `Undid "marked paid" on ${inv.invoice_number}; ${result.cancelledIds.length} draft${result.cancelledIds.length === 1 ? "" : "s"} back in approvals`, inv.id);
}

/**
 * Reopen a paid invoice. Reminders already sent stay counted, so nothing is resent.
 * @param inv - the paid invoice
 * @param statusBefore - status saved when it was marked paid
 */
export async function reopenInvoice(inv: PaidInvoiceInput, statusBefore: string | null): Promise<void> {
  const status = reopenStatus(statusBefore, inv.promised_date, new Date());
  await supabase.from("invoices").update({ status, paid_at: null, paid_by: null, paid_by_label: null, status_before_paid: null, amount_received: Math.max(0, inv.amount_received - inv.amount) }).eq("id", inv.id);
  await logAction("reopened", `Reopened ${inv.invoice_number} (status ${status}); the schedule continues from the next step without resending earlier reminders`, inv.id);
}

/**
 * Record a partial payment; the balance goes down and the chase continues for the rest.
 * @param inv - the invoice
 * @param received - amount received
 * @returns true when this payment closed the invoice
 */
export async function recordPartialPayment(inv: PaidInvoiceInput, received: number): Promise<boolean> {
  const result = applyPayment(inv.amount, received);
  if (result === null) {
    throw new Error("Enter an amount above zero.");
  }
  if (result.fullyPaid) {
    await markInvoicePaid(inv, `by you (payment of ${received} received)`);
    return true;
  }
  const { error } = await supabase.from("invoices").update({ amount: result.balance, original_amount: inv.original_amount ?? inv.amount, amount_received: inv.amount_received + received }).eq("id", inv.id);
  if (error !== null) {
    throw new Error("Couldn't save the payment.");
  }
  await logAction("partial_payment", `Partial payment of ${received} on ${inv.invoice_number}; ${result.balance} still owed, follow-ups continue`, inv.id);
  return false;
}
