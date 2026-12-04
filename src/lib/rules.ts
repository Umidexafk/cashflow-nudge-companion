export type Tone = "friendly" | "firm" | "formal";

export interface AgentRules {
  first_reminder_days: number;
  repeat_every_days: number;
  max_reminders: number;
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
}

const DAY = 86_400_000;

export function daysOverdue(dueDate: string, today: Date): number {
  const due = new Date(`${dueDate}T00:00:00Z`).getTime();
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.floor((t - due) / DAY);
}

/**
 * Why the agent should not remind now.
 * @param inv - the invoice
 * @param rules - the agent rules
 * @param today - current date
 * @returns a reason, or null when a reminder is due
 */
export function reminderBlocker(inv: InvoiceForRules, rules: AgentRules, today: Date): string | null {
  if (inv.status !== "open" && inv.status !== "promised") {
    return `status is ${inv.status}`;
  }
  if (inv.contact_email === null || inv.contact_email === "") {
    return "no contact email";
  }
  if (inv.reminders_sent >= rules.max_reminders) {
    return "reminder limit reached — hand over to a human";
  }
  if (inv.promised_date !== null && daysOverdue(inv.promised_date, today) < 0) {
    return "customer promised to pay later";
  }
  const overdue = daysOverdue(inv.due_date, today);
  if (overdue < rules.first_reminder_days) {
    return "not overdue long enough";
  }
  if (inv.last_reminded_at !== null) {
    const since = (today.getTime() - new Date(inv.last_reminded_at).getTime()) / DAY;
    if (since < rules.repeat_every_days) {
      return "reminded recently";
    }
  }
  return null;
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
  if (inv.reminders_sent + 1 >= rules.max_reminders) {
    return "final reminder";
  }
  return null;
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
    amount,
    currency: (opt("currency") ?? "USD").toUpperCase(),
    due_date: due.toISOString().slice(0, 10),
  };
  return { ok: true, invoice };
}
