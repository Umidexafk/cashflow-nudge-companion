import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { askJson } from "./ai.server";
import {
  QUEUED_MESSAGE_STATUSES,
  checkDateForReply,
  daysOverdue,
  needsUnpaidCheck,
  recipientFor,
  reminderBlocker,
  riskReason,
  statusForReply,
} from "./rules";

const draftSchema = z.strictObject({ subject: z.string(), body: z.string() });
const replySchema = z.strictObject({
  category: z.enum(["paid", "dispute", "need_more_time", "wrong_person", "other"]),
  promised_date: z.string().nullable(),
  summary: z.string(),
});

export const runAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ drafted: number; skipped: number }> => {
    const { supabase, userId } = context;
    const { data: settingsRow } = await supabase
      .from("agent_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    const settings = settingsRow ?? {
      company_name: "My company",
      tone: "friendly",
      require_approval: true,
      handoff_amount: 5000,
      owner_name: "",
    };
    const { data: invoices, error } = await supabase
      .from("invoices")
      .select("*")
      .in("status", ["open", "promised"])
      .limit(50);
    if (error !== null) {
      throw new Error(error.message);
    }
    const { data: pending } = await supabase
      .from("messages")
      .select("invoice_id")
      .in("status", [...QUEUED_MESSAGE_STATUSES]);
    const pendingIds = new Set((pending ?? []).map((p) => p.invoice_id));
    const today = new Date();
    const due = invoices
      .filter((inv) => !pendingIds.has(inv.id) && reminderBlocker(inv, today) === null)
      .slice(0, 20);
    await Promise.all(
      due.map(async (inv) => {
        const overdue = daysOverdue(inv.due_date, today);
        const owner =
          settings.owner_name === "" ? `the ${settings.company_name} team` : settings.owner_name;
        const when =
          overdue < 0
            ? `due in ${-overdue} days`
            : overdue === 0
              ? "due today"
              : `${overdue} days overdue`;
        const draft = await askJson(
          `You write payment reminder emails that read like a quick personal note from ${owner} at ${settings.company_name}, never like a system email. Tone: ${settings.tone}. Body: 2-3 short lines only. Mention the contact's first name, invoice number, PO number if given, amount and due date. Ask when payment is scheduled. Sign off with just "${owner}". No greetings like "Dear valued customer", no bullet points, no threats, no fees or legal talk. Subject: short and plain, like "Invoice ${inv.invoice_number}".`,
          `Contact: ${inv.contact_name ?? "there"} at ${inv.customer_name}\nInvoice: ${inv.invoice_number}${inv.po_number === null ? "" : ` (PO ${inv.po_number})`}\nAmount: ${inv.amount} ${inv.currency}\nDue date: ${inv.due_date} (${when})\nReminder ${inv.reminders_sent + 1} of 4`,
          "reminder",
          draftSchema,
        );
        const risk =
          riskReason(inv, settings) ??
          (needsUnpaidCheck(inv.confirmed_unpaid_at, today)
            ? "not confirmed unpaid this week"
            : null);
        const { error: draftError } = await supabase.from("messages").insert({
          user_id: userId,
          invoice_id: inv.id,
          direction: "outbound",
          channel: "email",
          subject: draft.subject,
          body: draft.body,
          status: "pending_approval",
          risk_reason: risk,
        });
        if (draftError !== null) {
          throw new Error("Invoice changed while drafting; refresh before running again.");
        }
        await supabase.from("agent_actions").insert({
          user_id: userId,
          invoice_id: inv.id,
          action: "drafted_reminder",
          details: `Reminder ${inv.reminders_sent + 1} for ${inv.invoice_number} to ${recipientFor(inv) ?? "?"} waiting for your "still unpaid?" check${risk === null ? "" : ` (${risk})`}`,
        });
      }),
    );
    const drafted = due.length;
    const skipped = invoices.length - drafted;
    return { drafted, skipped };
  });

export const classifyReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ invoiceId: z.uuid(), text: z.string().min(1).max(5000) }).parse(d))
  .handler(async ({ context, data }): Promise<{ category: string; summary: string }> => {
    const { supabase, userId } = context;
    const { data: inv, error } = await supabase
      .from("invoices")
      .select("*")
      .eq("id", data.invoiceId)
      .single();
    if (error !== null) {
      throw new Error("Invoice not found");
    }
    const result = await askJson(
      `Sort a customer's reply to a payment reminder. Categories: paid (says they paid), dispute (disagrees with the invoice or service), need_more_time (asks for time or promises a date), wrong_person (not the right contact), other. If they promise a date, return it as YYYY-MM-DD (today is ${new Date().toISOString().slice(0, 10)}), else null. Summary: one short sentence.`,
      `Invoice ${inv.invoice_number}, ${inv.amount} ${inv.currency}, due ${inv.due_date}.\nReply:\n${data.text}`,
      "reply_classification",
      replySchema,
    );
    const status = statusForReply(result.category, inv.status);
    const { error: replyError } = await supabase.from("messages").insert({
      user_id: userId,
      invoice_id: inv.id,
      direction: "inbound",
      channel: "email",
      body: data.text,
      status: "received",
      classification: result.category,
    });
    if (replyError !== null) {
      throw new Error("Could not save the reply");
    }
    const note = `${new Date().toISOString().slice(0, 10)}: ${result.summary}`;
    const { error: updateError } = await supabase
      .from("invoices")
      .update({
        status,
        promised_date: checkDateForReply(result.category, result.promised_date, new Date()),
        paid_at: status === "paid" ? new Date().toISOString() : inv.paid_at,
        notes: inv.notes === null ? note : `${inv.notes}\n${note}`,
      })
      .eq("id", inv.id)
      .eq("status", inv.status)
      .neq("status", "paid")
      .neq("status", "stopped");
    if (updateError !== null) {
      throw new Error("Could not update invoice");
    }
    await supabase.from("agent_actions").insert({
      user_id: userId,
      invoice_id: inv.id,
      action: "classified_reply",
      details: `Reply on ${inv.invoice_number} sorted as "${result.category}" → status ${status}. ${checkDateForReply(result.category, result.promised_date, new Date()) === null ? "Removed from the reminder sequence." : "Reminders paused until the check date."} ${result.summary}`,
    });
    return { category: result.category, summary: result.summary };
  });
