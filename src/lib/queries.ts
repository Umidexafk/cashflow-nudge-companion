import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const invoicesQuery = queryOptions({
  queryKey: ["invoices"],
  queryFn: async () => {
    const { data, error } = await supabase.from("invoices").select("*").order("due_date", { ascending: true });
    if (error !== null) {
      throw new Error(error.message);
    }
    return data;
  },
});

export const messagesQuery = queryOptions({
  queryKey: ["messages"],
  queryFn: async () => {
    const { data, error } = await supabase.from("messages").select("*, invoices(invoice_number, customer_name, contact_email, ap_email, po_number, amount, currency, status)").order("created_at", { ascending: false });
    if (error !== null) {
      throw new Error(error.message);
    }
    return data;
  },
});

export const actionsQuery = queryOptions({
  queryKey: ["actions"],
  queryFn: async () => {
    const { data, error } = await supabase.from("agent_actions").select("*").order("created_at", { ascending: false }).limit(200);
    if (error !== null) {
      throw new Error(error.message);
    }
    return data;
  },
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => {
    const { data, error } = await supabase.from("agent_settings").select("*").maybeSingle();
    if (error !== null) {
      throw new Error(error.message);
    }
    return data;
  },
});

export async function logAction(action: string, details: string, invoiceId: string | null = null): Promise<void> {
  const { error } = await supabase.from("agent_actions").insert({ action, details, invoice_id: invoiceId, actor: "you" });
  if (error !== null) { throw new Error(error.message); }
}
