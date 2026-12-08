import { supabase } from "@/integrations/supabase/client";

/** Owner-scoped, atomic invoice control with server audit. */
export async function controlInvoice(id: string, action: "pause" | "stop" | "resume" | "confirm" | "skip"): Promise<void> {
  const { error } = await supabase.rpc("invoice_control", { p_invoice_id: id, p_action: action });
  if (error !== null) { throw new Error(error.message); }
}

/** Review a draft atomically; sent means the owner confirms they sent it. */
export async function reviewMessage(id: string, action: "approved" | "rejected" | "sent" | "edit", body: string, confirmed: boolean): Promise<void> {
  const { error } = await supabase.rpc("review_message", { p_message_id: id, p_action: action, p_body: body, p_confirmed: confirmed });
  if (error !== null) { throw new Error(error.message); }
}
