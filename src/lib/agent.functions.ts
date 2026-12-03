import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { askJson } from "./ai.server";
import { daysOverdue, reminderBlocker, riskReason, statusForReply } from "./rules";

const draftSchema = z.object({ subject: z.string(), body: z.string() });
const replySchema = z.object({
  category: z.enum(["paid", "dispute", "need_more_time", "wrong_person", "other"]),
  promised_date: z.string().nullable(),
  summary: z.string(),
});

export const runAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ drafted: number; skipped: number }> => {
    const { supabase, userId } = context;
    const { data: settingsRow } = await supabase.from("agent_settings").select("*").eq("user_id", userId).maybeSingle();
    const settings = settingsRow ?? {
      company_name: "My company", tone: "friendly", first_reminder_days: 1, repeat_every_days: 7,
      max_reminders: 4, require_approval: true, handoff_amount: 5000,
    };
    const { data: invoices, error } = await supabase.from("invoices").select("*").in("status", ["open", "promised"]).limit(50);
    if (error !== null) {
      throw new Error(error.message);
    }
    const { data: pending } = await supabase.from("messages").select("invoice_id").eq("status", "pending_approval");
    const pendingIds = new Set((pending ?? []).map((p) => p.invoice_id));
    const today = new Date();
    let drafted = 0;
    let skipped = 0;
    for (const inv of invoices) {
      const rulesInv = { ...inv, amount: Number(inv.amount) };
      const rules = { ...settings, handoff_amount: Number(settings.handoff_amount) };
      if (pendingIds.has(inv.id) || reminderBlocker(rulesInv, rules, today) !== null) {
        skipped += 1;
        continue;
      }
      const overdue = daysOverdue(inv.due_date, today);
      const raw = await askJson(
        `You write short payment reminder emails for ${settings.company_name}. Tone: ${settings.tone}. Never threaten, never invent fees or legal action. Plain text, under 120 words. Include the line "Pay here: {{payment_link}}". Sign off as the ${settings.company_name} accounts team.`,
        `Customer: ${inv.customer_name}\nContact: ${inv.contact_name ?? "there"}\nInvoice: ${inv.invoice_number}\nAmount: ${inv.amount} ${inv.currency}\nDue date: ${inv.due_date} (${overdue} days overdue)\nReminder number: ${inv.reminders_sent + 1} of ${settings.max_reminders}`,
        "reminder",
        { type: "object", properties: { subject: { type: "string" }, body: { type: "string" } }, required: ["subject", "body"], additionalProperties: false },
      );
      const draft = draftSchema.parse(raw);
      const risk = riskReason(rulesInv, rules);
      await supabase.from("messages").insert({
        user_id: userId, invoice_id: inv.id, direction: "outbound", channel: "email",
        subject: draft.subject, body: draft.body,
        status: risk === null ? "approved" : "pending_approval", risk_reason: risk,
      });
      await supabase.from("agent_actions").insert({
        user_id: userId, invoice_id: inv.id, action: "drafted_reminder",
        details: risk === null ? `Auto-approved reminder for ${inv.invoice_number}` : `Reminder for ${inv.invoice_number} sent to approval queue (${risk})`,
      });
      drafted += 1;
    }
    return { drafted, skipped };
  });

export const classifyReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ invoiceId: z.string().uuid(), text: z.string().min(1).max(5000) }).parse(d))
  .handler(async ({ context, data }): Promise<{ category: string; summary: string }> => {
    const { supabase, userId } = context;
    const { data: inv, error } = await supabase.from("invoices").select("*").eq("id", data.invoiceId).single();
    if (error !== null) {
      throw new Error("Invoice not found");
    }
    const raw = await askJson(
      `Sort a customer's reply to a payment reminder. Categories: paid (says they paid), dispute (disagrees with the invoice or service), need_more_time (asks for time or promises a date), wrong_person (not the right contact), other. If they promise a date, return it as YYYY-MM-DD (today is ${new Date().toISOString().slice(0, 10)}), else null. Summary: one short sentence.`,
      `Invoice ${inv.invoice_number}, ${inv.amount} ${inv.currency}, due ${inv.due_date}.\nReply:\n${data.text}`,
      "reply_classification",
      {
        type: "object",
        properties: {
          category: { type: "string", enum: ["paid", "dispute", "need_more_time", "wrong_person", "other"] },
          promised_date: { type: ["string", "null"] },
          summary: { type: "string" },
        },
        required: ["category", "promised_date", "summary"],
        additionalProperties: false,
      },
    );
    const result = replySchema.parse(raw);
    const status = statusForReply(result.category, inv.status);
    await supabase.from("messages").insert({
      user_id: userId, invoice_id: inv.id, direction: "inbound", channel: "email",
      body: data.text, status: "received", classification: result.category,
    });
    const note = `${new Date().toISOString().slice(0, 10)}: ${result.summary}`;
    await supabase.from("invoices").update({
      status,
      promised_date: result.category === "need_more_time" ? result.promised_date : inv.promised_date,
      paid_at: status === "paid" ? new Date().toISOString() : inv.paid_at,
      notes: inv.notes === null ? note : `${inv.notes}\n${note}`,
    }).eq("id", inv.id);
    await supabase.from("agent_actions").insert({
      user_id: userId, invoice_id: inv.id, action: "classified_reply",
      details: `Reply on ${inv.invoice_number} sorted as "${result.category}" → status ${status}. ${result.summary}`,
    });
    return { category: result.category, summary: result.summary };
  });
