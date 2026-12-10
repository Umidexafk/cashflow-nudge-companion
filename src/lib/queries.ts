import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface PageResult<T> {
  data: Array<T> | null;
  error: { message: string } | null;
}

/** Read every page under RLS instead of silently truncating at 1000 rows.
 * @param read - page query
 * @returns complete shared data
 */
export function readAllPages<T>(
  read: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<Array<T>> {
  return readPage(read, 0);
}

async function readPage<T>(
  read: (from: number, to: number) => PromiseLike<PageResult<T>>,
  from: number,
): Promise<Array<T>> {
  const { data, error } = await read(from, from + 499);
  if (error !== null) {
    throw new Error(error.message);
  }
  if (data === null) {
    return [];
  }
  if (data.length < 500) {
    return data;
  }
  const rest = await readPage(read, from + 500);
  return [...data, ...rest];
}

export const invoicesQuery = queryOptions({
  queryKey: ["invoices"],
  queryFn: () => {
    return readAllPages((from, to) =>
      supabase
        .from("invoices")
        .select("*")
        .order("due_date", { ascending: true })
        .order("id")
        .range(from, to),
    );
  },
});

export const messagesQuery = queryOptions({
  queryKey: ["messages"],
  queryFn: () => {
    return readAllPages((from, to) =>
      supabase
        .from("messages")
        .select(
          "*, invoices(invoice_number, customer_name, contact_email, ap_email, po_number, amount, currency, status)",
        )
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
  },
});

export const actionsQuery = queryOptions({
  queryKey: ["actions"],
  queryFn: () => {
    return readAllPages((from, to) =>
      supabase
        .from("agent_actions")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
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

export async function logAction(
  action: string,
  details: string,
  invoiceId: string | null = null,
): Promise<void> {
  const { error } = await supabase
    .from("agent_actions")
    .insert({ action, details, invoice_id: invoiceId, actor: "you" });
  if (error !== null) {
    throw new Error(error.message);
  }
}
