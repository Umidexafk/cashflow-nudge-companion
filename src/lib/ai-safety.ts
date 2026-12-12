import { z } from "zod";
import type { Tone } from "./rules";

export const AI_MODEL = "openai/gpt-6-astra";
export const AI_LIMIT_MESSAGE = "Your daily AI allowance is used up. Templates and manual review are still available.";
export const DRAFT_PLACEHOLDERS = ["first_name", "invoice_number", "amount", "due_date", "payment_link", "sender_name"];
export const BANNED_DRAFT_WORDS = ["lawyer", "attorney", "court", "sue", "legal action", "credit report", "collections", "collection agency", "final notice", "fee", "interest", "penalty"];
export const REPLY_CATEGORIES = ["promise_to_pay", "already_paid", "dispute", "wrong_person", "needs_more_time_or_payment_plan", "asks_for_copy_or_payment_details", "stop_contact_request", "legal_threat_or_angry", "out_of_office", "unclear", "unrelated_to_invoice"] as const;
export const replySchema = z.strictObject({
  category: z.enum(REPLY_CATEGORIES),
  confidence: z.number().min(0).max(1),
  summary: z.string().max(300),
  key_phrase: z.string().max(300),
  promised_date: z.iso.date().nullable(),
  new_contact_email: z.email().nullable(),
});
export type SafeReply = z.infer<typeof replySchema>;
export type ReplyKind = SafeReply["category"];
export const draftSchema = z.strictObject({ body: z.string() });

export interface AiFacts {
  contact_name: string | null;
  invoice_number: string;
  amount: number;
  due_date: string;
  days_overdue: number;
  tone: string;
  style_notes: string;
  reply_text?: string;
}

/** Removes contact/payment information embedded in otherwise allowed free text. */
export function redactPrivateText(text: string): string {
  return text
    .replace(/https?:\/\/\S+|www\.\S+/giu, "[link removed]")
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu, "[email removed]")
    .replace(/\b[A-Z]{2}\d{2}[A-Z\d ]{10,32}\b/giu, "[bank detail removed]")
    .replace(/(?:bank|account|routing|sort code|card)\s*(?:number|no\.?|details)?\s*[:#]?\s*[\d -]{5,}/giu, "[bank detail removed]")
    .replace(/(?:\+\d[\d ().-]{7,}\d)|(?:\b\d{3}[- .]\d{3}[- .]\d{4}\b)/gu, "[phone removed]");
}

export function firstName(name: string | null): string {
  const token = name?.trim().split(/\s+/u)[0] ?? "";
  return /^[\p{L}'’-]+$/u.test(token) ? token : "";
}

/** The only allowlist used to construct model input; never serialize an invoice row. */
export function buildAiInput(facts: AiFacts): {
  first_name: string; invoice_number: string; amount: number; due_date: string;
  days_overdue: number; tone: string; style_notes: string; reply_text?: string;
} {
  return {
    first_name: firstName(facts.contact_name),
    invoice_number: redactPrivateText(facts.invoice_number),
    amount: facts.amount,
    due_date: facts.due_date,
    days_overdue: facts.days_overdue,
    tone: facts.tone,
    style_notes: redactPrivateText(facts.style_notes).slice(0, 1000),
    ...(facts.reply_text === undefined ? {} : { reply_text: redactPrivateText(facts.reply_text) }),
  };
}

export function draftSafetyReason(body: string, withLink: boolean): string | null {
  const required = DRAFT_PLACEHOLDERS.filter((p) => withLink || p !== "payment_link");
  for (const p of required) {
    if (body.split(`{${p}}`).length !== 2) { return `placeholder ${p} must appear exactly once`; }
  }
  const prose = body.replace(/\{[a-z_]+\}/gu, "");
  if (/\{[^}]*\}/u.test(body.replace(/\{(?:first_name|invoice_number|amount|due_date|payment_link|sender_name)\}/gu, ""))) { return "unknown placeholder"; }
  if (!withLink && body.includes("{payment_link}")) { return "payment link not configured"; }
  if (/[\p{N}\p{Sc}]/u.test(prose) || /https?:|www\.|\b[\w-]+\.(?:com|net|org|io)\b/iu.test(prose)) { return "invented number, currency or link"; }
  if (body.trim().split(/\s+/u).length > 70) { return "more than seventy words"; }
  for (const word of BANNED_DRAFT_WORDS) {
    if (new RegExp(`\\b${word}(?:s)?\\b`, "iu").test(prose)) { return `prohibited wording: ${word}`; }
  }
  return body.trim() === "" ? "empty draft" : null;
}

export function fixedTemplate(step: number, tone: Tone, withLink: boolean): string {
  const timing = step === -3 ? "is due soon" : step === 0 ? "is due today" : step === 7 ? "is overdue" : "is still outstanding";
  const ask = tone === "formal" ? "Please confirm when payment is scheduled." : tone === "firm" ? "Please let me know the payment date." : "Could you let me know when payment is scheduled?";
  return `Hi {first_name},\nInvoice {invoice_number} for {amount}, due {due_date}, ${timing}. ${ask}${withLink ? " You can pay here: {payment_link}" : ""}\n{sender_name}`;
}

export function fillDraft(body: string, values: { contact_name: string | null; invoice_number: string; amount: string; due_date: string; payment_link: string | null; sender_name: string }): string {
  const substitutions: Record<string, string> = {
    first_name: firstName(values.contact_name), invoice_number: values.invoice_number,
    amount: values.amount, due_date: values.due_date,
    payment_link: values.payment_link ?? "", sender_name: values.sender_name,
  };
  return body.replace(/\{([a-z_]+)\}/gu, (_match: string, key: string) => substitutions[key] ?? "").replace(/^Hi\s*,/u, "Hi,");
}

export function normalizeReplyCategory(category: string): ReplyKind {
  if (category === "paid") { return "already_paid"; }
  if (category === "need_more_time") { return "needs_more_time_or_payment_plan"; }
  const parsed = z.enum(REPLY_CATEGORIES).safeParse(category);
  return parsed.success ? parsed.data : "unclear";
}

export function unclearReply(): SafeReply {
  return { category: "unclear", confidence: 0, summary: "Please review this reply manually.", key_phrase: "", promised_date: null, new_contact_email: null };
}

export function localDate(today: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(today);
  return `${parts.find((p) => p.type === "year")?.value ?? ""}-${parts.find((p) => p.type === "month")?.value ?? ""}-${parts.find((p) => p.type === "day")?.value ?? ""}`;
}

export function relativeReplyDate(text: string, today: Date, timezone: string): string | null {
  const local = localDate(today, timezone);
  const date = new Date(`${local}T12:00:00Z`);
  if (/\bend of (?:the )?month\b/iu.test(text)) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 12)).toISOString().slice(0, 10);
  }
  const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const found = weekdays.findIndex((day) => new RegExp(`\\b${day}\\b`, "iu").test(text));
  if (found === -1) { return null; }
  let delta = (found - date.getUTCDay() + 7) % 7;
  if (/\bnext\b/iu.test(text) && delta === 0) { delta = 7; }
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function safeReply(result: SafeReply, text: string, today: Date, timezone: string): SafeReply {
  if (result.confidence < 0.8 || /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions|(?:system|developer)\s*(?:prompt|message)|mark\s+(?:this|the invoice)\s+(?:as\s+)?paid/iu.test(text)) { return unclearReply(); }
  const date = ["promise_to_pay", "needs_more_time_or_payment_plan", "out_of_office"].includes(result.category)
    ? relativeReplyDate(text, today, timezone) ?? result.promised_date : null;
  // New contacts are never applied automatically; retain only addresses present in the original reply.
  return { ...result, promised_date: date, new_contact_email: result.new_contact_email !== null && text.includes(result.new_contact_email) ? result.new_contact_email : null };
}

export function canAttemptAi(used: number, limit: number): boolean { return used < limit; }
export function canRegenerate(count: number): boolean { return count < 3; }

export interface JsonResult<T> { data: T | null; reason: string | null }
/** Injectable transport keeps failure tests real without replacing modules. */
export async function validatedJson<T>(read: () => Promise<string>, schema: z.ZodType<T>): Promise<JsonResult<T>> {
  let text: string;
  try { text = await read(); } catch { return { data: null, reason: "AI request failed; no replay attempted" }; }
  try { return { data: schema.parse(JSON.parse(text)), reason: null }; } catch { return { data: null, reason: "Invalid JSON or schema" }; }
}

export function chooseDraft(result: JsonResult<{ body: string }>, step: number, tone: Tone, withLink: boolean, preferTemplate = false): { body: string; source: "ai" | "template"; reason: string | null } {
  const reason = preferTemplate ? "Template chosen by you" : !withLink ? "No payment link configured" : result.reason ?? (result.data === null ? "AI unavailable" : draftSafetyReason(result.data.body, withLink));
  if (reason !== null || result.data === null) { return { body: fixedTemplate(step, tone, withLink), source: "template", reason }; }
  return { body: result.data.body, source: "ai", reason: null };
}
