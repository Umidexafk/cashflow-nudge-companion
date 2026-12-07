import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";

export interface PaidInvoiceInput {
  id: string;
  invoice_number: string;
  status: string;
  amount: number;
  promised_date: string | null;
}

export interface PaidResult {
  cancelledCount: number;
  expiresAt: number;
}

/**
 * Apply a payment atomically with cancellation and auditing.
 * @param inv - invoice to pay
 * @param received - amount received, or null for full payment
 * @returns cancellation count and Undo deadline
 */
export async function payInvoice(inv: PaidInvoiceInput, received: number | null): Promise<PaidResult> {
  const started = Date.now();
  const args: Database["public"]["Functions"]["invoice_payment"]["Args"] = { p_invoice_id: inv.id, p_mode: "pay", p_confirmed: true };
  if (received !== null) { args.p_received = received; }
  const { data, error } = await supabase.rpc("invoice_payment", args);
  if (error !== null) {
    throw new Error(error.message);
  }
  return { cancelledCount: data, expiresAt: started + 10_000 };
}

/**
 * Undo a payment; the database enforces the ten-second window.
 * @param inv - invoice to undo
 * @returns completion
 */
export async function undoInvoicePaid(inv: PaidInvoiceInput): Promise<void> {
  const { error } = await supabase.rpc("invoice_payment", { p_invoice_id: inv.id, p_mode: "undo" });
  if (error !== null) {
    throw new Error(error.message);
  }
}

/**
 * Reopen an invoice while keeping already-sent schedule steps.
 * @param inv - paid invoice to reopen
 * @returns completion
 */
export async function reopenInvoice(inv: PaidInvoiceInput): Promise<void> {
  const { error } = await supabase.rpc("invoice_payment", { p_invoice_id: inv.id, p_mode: "reopen" });
  if (error !== null) {
    throw new Error(error.message);
  }
}
