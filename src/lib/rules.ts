export type Tone = "friendly" | "firm" | "formal";

export interface AgentRules {
  require_approval: boolean;
  handoff_amount: number;
}

export interface InvoiceForRules {
  status: string;
  due_date: string;
  amount: number;
  reminders_sent: number;
  last_reminded_at: string | null;
  promised_date: string | null;
  contact_email: string | null;
  ap_email: string | null;
}

const DAY = 86_400_000;

/** Reminder schedule in days relative to the due date: 3 days before, due day, day 7, day 14. */
export const SCHEDULE = [-3, 0, 7, 14] as const;

/** Days overdue during which the owner is told to call. */
export const CALL_WINDOW = { from: 7, to: 14 } as const;

/** Days after which the owner must re-confirm an invoice is still unpaid. */
export const UNPAID_CHECK_DAYS = 7;

/** Check date set when a customer replies without giving a date. */
export const DEFAULT_PAUSE_DAYS = 7;

export function daysOverdue(dueDate: string, today: Date): number {
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00Z`).getTime();
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.floor((t - due) / DAY);
}

/**
 * Who the reminder goes to: accounts payable first, then the contact.
 * @param inv - the invoice
 * @returns the email, or null
 */
export function recipientFor(inv: Pick<InvoiceForRules, "ap_email" | "contact_email">): string | null {
  for (const e of [inv.ap_email, inv.contact_email]) {
    if (e !== null && e.trim() !== "") {
      return e.trim();
    }
  }
  return null;
}

/**
 * Why the agent should not remind now.
 * @param inv - the invoice
 * @param today - current date
 * @returns a reason, or null when a reminder is due
 */
export function reminderBlocker(inv: InvoiceForRules, today: Date): string | null {
  if (inv.status !== "open" && inv.status !== "promised") {
    return `status is ${inv.status}`;
  }
  if (recipientFor(inv) === null) {
    return "no email to send to";
  }
  if (inv.promised_date !== null && daysOverdue(inv.promised_date, today) <= 0) {
    return "paused — customer replied, waiting for the check date";
  }
  const step = SCHEDULE[inv.reminders_sent];
  if (step === undefined) {
    return "schedule finished — time to call";
  }
  if (daysOverdue(inv.due_date, today) < step) {
    return "not time yet";
  }
  if (inv.last_reminded_at !== null && today.getTime() - new Date(inv.last_reminded_at).getTime() < DAY) {
    return "reminded recently";
  }
  return null;
}

/**
 * Whether the owner should phone this customer now.
 * @param inv - the invoice
 * @param today - current date
 * @returns true inside the call window
 */
export function callDue(inv: InvoiceForRules, today: Date): boolean {
  if (inv.status !== "open" && inv.status !== "promised") {
    return false;
  }
  if (inv.promised_date !== null && daysOverdue(inv.promised_date, today) <= 0) {
    return false;
  }
  const d = daysOverdue(inv.due_date, today);
  return d >= CALL_WINDOW.from && d <= CALL_WINDOW.to;
}

/**
 * Whether the owner must confirm the invoice is still unpaid before more messages.
 * @param confirmedAt - last confirmation time
 * @param today - current date
 * @returns true when never confirmed or confirmed over a week ago
 */
export function needsUnpaidCheck(confirmedAt: string | null, today: Date): boolean {
  if (confirmedAt === null) {
    return true;
  }
  return today.getTime() - new Date(confirmedAt).getTime() >= UNPAID_CHECK_DAYS * DAY;
}

/**
 * Date to check back after a reply pauses the sequence.
 * @param category - reply category
 * @param promised - date the customer promised, if any
 * @param today - current date
 * @returns YYYY-MM-DD check date, or null when the invoice leaves the sequence
 */
export function checkDateForReply(category: ReplyCategory, promised: string | null, today: Date): string | null {
  if (category === "paid" || category === "dispute" || category === "wrong_person") {
    return null;
  }
  if (promised !== null && daysOverdue(promised, today) < 0) {
    return promised;
  }
  return new Date(today.getTime() + DEFAULT_PAUSE_DAYS * DAY).toISOString().slice(0, 10);
}

/**
 * Why a drafted message needs human approval.
 * @param inv - the invoice
 * @param rules - the agent rules
 * @returns a reason, or null when it can go out
 */
export function riskReason(inv: InvoiceForRules, rules: AgentRules): string | null {
  if (rules.require_approval) {
    return "approval required for all messages";
  }
  if (inv.amount >= rules.handoff_amount) {
    return "large invoice";
  }
  if (inv.reminders_sent + 1 >= SCHEDULE.length) {
    return "final reminder";
  }
  return null;
}

/**
 * Short phone script for the owner.
 * @param inv - invoice details
 * @param owner - owner's name
 * @returns the script
 */
export function callScript(inv: { customer_name: string; contact_name: string | null; invoice_number: string; amount: string | number; due_date: string }, owner: string): string {
  const who = inv.contact_name ?? "there";
  const me = owner === "" ? "me" : owner;
  return `Hi ${who}, it's ${me}. Quick call about invoice ${inv.invoice_number} for ${inv.amount}, due ${inv.due_date}. Has it reached the right person? Is anything holding it up? Can we agree on a payment date today?`;
}

export interface PayerInvoice {
  customer_name: string;
  status: string;
  due_date: string;
  paid_at: string | null;
}

export interface LatePayer {
  customer: string;
  invoices: number;
  avgDaysLate: number;
  openOverdue: number;
  suggestion: string;
}

/**
 * Suggestion for a customer's terms based on how late they pay.
 * @param avgDaysLate - average days paid after the due date
 * @returns the suggestion
 */
export function termsSuggestion(avgDaysLate: number): string {
  if (avgDaysLate >= 30) {
    return "Pause new work until they're paid up";
  }
  if (avgDaysLate >= 14) {
    return "Ask for a deposit before new work";
  }
  if (avgDaysLate >= 7) {
    return "Add a late fee to your terms";
  }
  return "Pays on time — no change needed";
}

/**
 * Per-customer payment lateness, worst first.
 * @param invoices - all invoices
 * @param today - current date
 * @returns customers with average days late
 */
export function latePayers(invoices: Array<PayerInvoice>, today: Date): Array<LatePayer> {
  const by = new Map<string, Array<PayerInvoice>>();
  for (const i of invoices) {
    by.set(i.customer_name, [...(by.get(i.customer_name) ?? []), i]);
  }
  const out: Array<LatePayer> = [];
  for (const [customer, list] of by) {
    const late = list.map((i) => {
      if (i.paid_at !== null) {
        return Math.max(0, daysOverdue(i.due_date, new Date(i.paid_at)));
      }
      return i.status === "paid" ? 0 : Math.max(0, daysOverdue(i.due_date, today));
    });
    const avg = Math.round(late.reduce((s, d) => s + d, 0) / late.length);
    const openOverdue = list.filter((i) => i.status !== "paid" && daysOverdue(i.due_date, today) > 0).length;
    out.push({ customer, invoices: list.length, avgDaysLate: avg, openOverdue, suggestion: termsSuggestion(avg) });
  }
  return out.toSorted((a, b) => b.avgDaysLate - a.avgDaysLate);
}

export type ReplyCategory = "paid" | "dispute" | "need_more_time" | "wrong_person" | "other";

const REPLY_STATUS = {
  paid: "paid",
  dispute: "disputed",
  need_more_time: "promised",
  wrong_person: "wrong_contact",
} as const;

/**
 * Invoice status the agent sets after sorting a reply.
 * @param category - the reply category
 * @param current - the invoice's current status
 * @returns the new status
 */
export function statusForReply(category: ReplyCategory, current: string): string {
  return category === "other" ? current : REPLY_STATUS[category];
}

export interface CsvInvoice {
  invoice_number: string;
  customer_name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  ap_email: string | null;
  po_number: string | null;
  amount: number;
  currency: string;
  due_date: string;
}

const ALIASES: Record<keyof CsvInvoice, Array<string>> = {
  invoice_number: ["invoice_number", "invoice", "invoice no", "invoice #", "number", "inv"],
  customer_name: ["customer_name", "customer", "client", "company", "name"],
  contact_name: ["contact_name", "contact"],
  contact_email: ["contact_email", "email", "e-mail"],
  contact_phone: ["contact_phone", "phone", "mobile"],
  ap_email: ["ap_email", "accounts payable email", "accounts_payable_email", "billing email", "billing_email", "ap email"],
  po_number: ["po_number", "po", "po #", "po number", "purchase order"],
  amount: ["amount", "balance", "amount_due", "total", "due"],
  currency: ["currency"],
  due_date: ["due_date", "due", "due date", "duedate"],
};

function pick(row: Record<string, string>, key: keyof CsvInvoice): string {
  const norm: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) {
    norm[k.trim().toLowerCase()] = v;
  }
  for (const alias of ALIASES[key]) {
    const v = norm[alias];
    if (v !== undefined && v.trim() !== "") {
      return v.trim();
    }
  }
  return "";
}

export type CsvRowResult = { ok: true; invoice: CsvInvoice } | { ok: false; error: string };

/**
 * Maps a CSV row to an invoice.
 * @param row - the raw CSV row keyed by header
 * @returns the invoice, or an error message
 */
export function mapCsvRow(row: Record<string, string>): CsvRowResult {
  const number = pick(row, "invoice_number");
  const customer = pick(row, "customer_name");
  const amount = Number(pick(row, "amount").replaceAll(/[^0-9.-]/gu, ""));
  const dueRaw = pick(row, "due_date");
  const due = new Date(dueRaw);
  if (number === "" || customer === "") {
    return { ok: false, error: "missing invoice number or customer" };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: `invoice ${number}: invalid amount` };
  }
  if (dueRaw === "" || Number.isNaN(due.getTime())) {
    return { ok: false, error: `invoice ${number}: invalid due date` };
  }
  const opt = (k: keyof CsvInvoice): string | null => {
    const v = pick(row, k);
    return v === "" ? null : v;
  };
  const invoice: CsvInvoice = {
    invoice_number: number,
    customer_name: customer,
    contact_name: opt("contact_name"),
    contact_email: opt("contact_email"),
    contact_phone: opt("contact_phone"),
    ap_email: opt("ap_email"),
    po_number: opt("po_number"),
    amount,
    currency: (opt("currency") ?? "USD").toUpperCase(),
    due_date: due.toISOString().slice(0, 10),
  };
  return { ok: true, invoice };
}
